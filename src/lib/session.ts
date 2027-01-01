import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

export const CUSTOMER_SESSION_COOKIE = 'nb_cust_session';
export const PENDING_MOBILE_COOKIE = 'nb_pending_mobile';
export const PENDING_CLAIM_COOKIE = 'nb_pending_claim';
export const LAST_CLAIM_COOKIE = 'nb_last_claim';

const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days
const PENDING_MAX_AGE = 60 * 20; // 20 minutes
const LAST_CLAIM_MAX_AGE = 60 * 5; // 5 minutes

function getSecretKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!secret || secret.length < 16) {
    return new TextEncoder().encode('dev-only-session-secret-change-in-production-32b');
  }
  return new TextEncoder().encode(secret);
}

export interface CustomerSessionPayload {
  sub: string; // customer UUID
  customerCode: string;
  mobile: string;
}

export interface PendingMobilePayload {
  mobile: string;
  purpose: 'register';
}

export interface PendingClaimPayload {
  codeHash: string;
  codeMasked: string;
  pendingClaimId?: string;
  idempotencyKey: string;
}

export interface LastClaimPayload {
  transaction_id: string;
  product_name: string;
  masked_code: string;
  points_earned: number;
  previous_balance: number;
  total_balance: number;
}

export async function createCustomerSessionToken(payload: CustomerSessionPayload): Promise<string> {
  return new SignJWT({
    customerCode: payload.customerCode,
    mobile: payload.mobile,
    typ: 'customer',
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE}s`)
    .sign(getSecretKey());
}

export async function verifyCustomerSessionToken(token: string): Promise<CustomerSessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (
      payload.typ !== 'customer' ||
      !payload.sub ||
      typeof payload.customerCode !== 'string' ||
      typeof payload.mobile !== 'string'
    ) {
      return null;
    }
    return {
      sub: payload.sub,
      customerCode: payload.customerCode,
      mobile: payload.mobile,
    };
  } catch {
    return null;
  }
}

export async function createPendingMobileToken(mobile: string): Promise<string> {
  return new SignJWT({ mobile, purpose: 'register' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${PENDING_MAX_AGE}s`)
    .sign(getSecretKey());
}

export async function verifyPendingMobileToken(token: string): Promise<PendingMobilePayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (payload.purpose !== 'register' || typeof payload.mobile !== 'string') {
      return null;
    }
    return { mobile: payload.mobile, purpose: 'register' };
  } catch {
    return null;
  }
}

export async function createPendingClaimToken(claim: PendingClaimPayload): Promise<string> {
  return new SignJWT({ ...claim, purpose: 'pending_claim' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${PENDING_MAX_AGE}s`)
    .sign(getSecretKey());
}

export async function verifyPendingClaimToken(token: string): Promise<PendingClaimPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (
      payload.purpose !== 'pending_claim' ||
      typeof payload.codeHash !== 'string' ||
      typeof payload.codeMasked !== 'string' ||
      typeof payload.idempotencyKey !== 'string'
    ) {
      return null;
    }
    return {
      codeHash: payload.codeHash,
      codeMasked: payload.codeMasked,
      pendingClaimId: typeof payload.pendingClaimId === 'string' ? payload.pendingClaimId : undefined,
      idempotencyKey: payload.idempotencyKey,
    };
  } catch {
    return null;
  }
}

export async function createLastClaimToken(data: LastClaimPayload): Promise<string> {
  return new SignJWT({ ...data, purpose: 'last_claim' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${LAST_CLAIM_MAX_AGE}s`)
    .sign(getSecretKey());
}

export async function verifyLastClaimToken(token: string): Promise<LastClaimPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (payload.purpose !== 'last_claim' || typeof payload.transaction_id !== 'string') {
      return null;
    }
    return {
      transaction_id: payload.transaction_id,
      product_name: String(payload.product_name || 'Notebook'),
      masked_code: String(payload.masked_code || '****'),
      points_earned: Number(payload.points_earned || 0),
      previous_balance: Number(payload.previous_balance || 0),
      total_balance: Number(payload.total_balance || 0),
    };
  } catch {
    return null;
  }
}

export async function getCustomerSession(): Promise<CustomerSessionPayload | null> {
  const token = cookies().get(CUSTOMER_SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifyCustomerSessionToken(token);
}

export async function getPendingMobile(): Promise<string | null> {
  const token = cookies().get(PENDING_MOBILE_COOKIE)?.value;
  if (!token) return null;
  const payload = await verifyPendingMobileToken(token);
  return payload?.mobile ?? null;
}

export async function getPendingClaim(): Promise<PendingClaimPayload | null> {
  const token = cookies().get(PENDING_CLAIM_COOKIE)?.value;
  if (!token) return null;
  return verifyPendingClaimToken(token);
}

export async function getLastClaim(): Promise<LastClaimPayload | null> {
  const token = cookies().get(LAST_CLAIM_COOKIE)?.value;
  if (!token) return null;
  return verifyLastClaimToken(token);
}

const cookieBase = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
});

export function attachCustomerSessionCookie(res: NextResponse, token: string) {
  res.cookies.set(CUSTOMER_SESSION_COOKIE, token, { ...cookieBase(), maxAge: SESSION_MAX_AGE });
}

export function attachPendingMobileCookie(res: NextResponse, token: string) {
  res.cookies.set(PENDING_MOBILE_COOKIE, token, { ...cookieBase(), maxAge: PENDING_MAX_AGE });
}

export function attachPendingClaimCookie(res: NextResponse, token: string) {
  res.cookies.set(PENDING_CLAIM_COOKIE, token, { ...cookieBase(), maxAge: PENDING_MAX_AGE });
}

export function attachLastClaimCookie(res: NextResponse, token: string) {
  res.cookies.set(LAST_CLAIM_COOKIE, token, { ...cookieBase(), maxAge: LAST_CLAIM_MAX_AGE });
}

export function clearPendingClaimCookie(res: NextResponse) {
  res.cookies.set(PENDING_CLAIM_COOKIE, '', { ...cookieBase(), maxAge: 0 });
}

export function clearPendingMobileCookie(res: NextResponse) {
  res.cookies.set(PENDING_MOBILE_COOKIE, '', { ...cookieBase(), maxAge: 0 });
}

export function clearLastClaimCookie(res: NextResponse) {
  res.cookies.set(LAST_CLAIM_COOKIE, '', { ...cookieBase(), maxAge: 0 });
}

export function clearCustomerCookies(res: NextResponse) {
  res.cookies.set(CUSTOMER_SESSION_COOKIE, '', { ...cookieBase(), maxAge: 0 });
  res.cookies.set(PENDING_MOBILE_COOKIE, '', { ...cookieBase(), maxAge: 0 });
  res.cookies.set(PENDING_CLAIM_COOKIE, '', { ...cookieBase(), maxAge: 0 });
  res.cookies.set(LAST_CLAIM_COOKIE, '', { ...cookieBase(), maxAge: 0 });
}
