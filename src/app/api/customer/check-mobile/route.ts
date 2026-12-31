import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { mobileInputSchema, normalizeIndianMobile } from '@/lib/validation';
import {
  attachCustomerSessionCookie,
  attachPendingMobileCookie,
  clearPendingMobileCookie,
  createCustomerSessionToken,
  createPendingMobileToken,
} from '@/lib/session';
import { checkMemoryRateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/format';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const limit = checkMemoryRateLimit(`check-mobile:${ip}`, 30, 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: 'Too many requests. Please wait a moment and try again.' },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = mobileInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Please enter a valid mobile number.' },
        { status: 400 }
      );
    }

    const normalizedMobile = normalizeIndianMobile(parsed.data.mobile);
    if (!normalizedMobile) {
      return NextResponse.json(
        { error: 'Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.' },
        { status: 400 }
      );
    }

    const db = createSupabaseAdminClient();
    const { data: customer, error } = await db
      .from('customers')
      .select('id, customer_code, mobile, is_active')
      .eq('mobile', normalizedMobile)
      .maybeSingle();

    if (error) {
      console.error('[check-mobile] DB error:', error.message);
      return NextResponse.json(
        { error: 'Unable to process your request right now. Please try again.' },
        { status: 500 }
      );
    }

    const cust = customer as { id: string; customer_code: string; mobile: string; is_active: boolean } | null;

    if (cust) {
      if (!cust.is_active) {
        return NextResponse.json(
          { error: 'This customer account is currently inactive. Please contact support.' },
          { status: 403 }
        );
      }

      const token = await createCustomerSessionToken({
        sub: cust.id,
        customerCode: cust.customer_code,
        mobile: cust.mobile,
      });

      const res = NextResponse.json({
        exists: true,
        redirectTo: '/redeem',
      });
      attachCustomerSessionCookie(res, token);
      clearPendingMobileCookie(res);
      return res;
    }

    // New customer — store normalized mobile in signed HTTP-only cookie and redirect to /register
    const pendingToken = await createPendingMobileToken(normalizedMobile);
    const res = NextResponse.json({
      exists: false,
      redirectTo: '/register',
    });
    attachPendingMobileCookie(res, pendingToken);
    return res;
  } catch (err) {
    console.error('[check-mobile] unexpected error:', err instanceof Error ? err.message : 'unknown');
    return NextResponse.json(
      { error: 'Service temporarily unavailable. Please try again.' },
      { status: 500 }
    );
  }
}
