import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

export const CUSTOMER_SESSION_COOKIE = 'nb_cust_session';
export const PENDING_MOBILE_COOKIE = 'nb_pending_mobile';

const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days
const PENDING_MAX_AGE = 60 * 15; // 15 minutes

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
    if (payload.typ !== 'customer' || !payload.sub || typeof payload.customerCode !== 'string' || typeof payload.mobile !== 'string') {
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

export async function getCustomerSession(): Promise<CustomerSessionPayload | null> {
  const cookieStore = cookies();
  const token = cookieStore.get(CUSTOMER_SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifyCustomerSessionToken(token);
}

export async function getPendingMobile(): Promise<string | null> {
  const cookieStore = cookies();
  const token = cookieStore.get(PENDING_MOBILE_COOKIE)?.value;
  if (!token) return null;
  const payload = await verifyPendingMobileToken(token);
  return payload?.mobile ?? null;
}

export function attachCustomerSessionCookie(res: NextResponse, token: string) {
  res.cookies.set(CUSTOMER_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE,
  });
}

export function attachPendingMobileCookie(res: NextResponse, token: string) {
  res.cookies.set(PENDING_MOBILE_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: PENDING_MAX_AGE,
  });
}

export function clearCustomerCookies(res: NextResponse) {
  res.cookies.set(CUSTOMER_SESSION_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  res.cookies.set(PENDING_MOBILE_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}

export function clearPendingMobileCookie(res: NextResponse) {
  res.cookies.set(PENDING_MOBILE_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}
