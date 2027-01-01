import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { customerRegisterWithPasswordSchema } from '@/lib/validation';
import {
  attachCustomerSessionCookie,
  clearPendingMobileCookie,
  createCustomerSessionToken,
  getPendingMobile,
} from '@/lib/session';
import { checkMemoryRateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/format';
import { writeAuditLog } from '@/lib/audit';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const limit = checkMemoryRateLimit(`register:${ip}`, 15, 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: 'Too many registration attempts. Please try again shortly.' },
        { status: 429 }
      );
    }

    const mobile = await getPendingMobile();
    if (!mobile) {
      return NextResponse.json(
        { error: 'Your session has expired. Please enter your mobile number again.' },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = customerRegisterWithPasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Please check all required fields.' },
        { status: 400 }
      );
    }

    const db = createSupabaseAdminClient();

    // If customer already exists (e.g. concurrent submission), log them into existing record
    const { data: existing } = await db
      .from('customers')
      .select('id, customer_code, mobile')
      .eq('mobile', mobile)
      .maybeSingle();

    if (existing) {
      const ex = existing as { id: string; customer_code: string; mobile: string };
      const token = await createCustomerSessionToken({
        sub: ex.id,
        customerCode: ex.customer_code,
        mobile: ex.mobile,
      });
      const res = NextResponse.json({ success: true, redirectTo: '/redeem' });
      attachCustomerSessionCookie(res, token);
      clearPendingMobileCookie(res);
      return res;
    }

    const { data: created, error } = await db
      .from('customers')
      .insert({
        full_name: parsed.data.full_name,
        email: parsed.data.email,
        mobile,
        city: parsed.data.city,
        consent_accepted: true,
        consent_accepted_at: new Date().toISOString(),
      } as never)
      .select('id, customer_code, mobile, full_name')
      .single();

    if (error || !created) {
      // Handle unique race condition on mobile gracefully
      if (error?.code === '23505') {
        const { data: raceCust } = await db
          .from('customers')
          .select('id, customer_code, mobile')
          .eq('mobile', mobile)
          .maybeSingle();
        if (raceCust) {
          const rc = raceCust as { id: string; customer_code: string; mobile: string };
          const token = await createCustomerSessionToken({
            sub: rc.id,
            customerCode: rc.customer_code,
            mobile: rc.mobile,
          });
          const res = NextResponse.json({ success: true, redirectTo: '/redeem' });
          attachCustomerSessionCookie(res, token);
          clearPendingMobileCookie(res);
          return res;
        }
      }
      console.error('[register] DB error:', error?.message);
      return NextResponse.json(
        { error: 'Unable to complete registration. Please try again.' },
        { status: 500 }
      );
    }

    const cust = created as { id: string; customer_code: string; mobile: string; full_name: string };

    await writeAuditLog({
      actorType: 'CUSTOMER',
      actorId: cust.id,
      action: 'CUSTOMER_REGISTERED',
      entityType: 'customer',
      entityId: cust.customer_code,
      metadata: { city: parsed.data.city },
      ipAddress: ip,
    });

    const token = await createCustomerSessionToken({
      sub: cust.id,
      customerCode: cust.customer_code,
      mobile: cust.mobile,
    });

    const res = NextResponse.json({
      success: true,
      customer_code: cust.customer_code,
      redirectTo: '/redeem',
    });
    attachCustomerSessionCookie(res, token);
    clearPendingMobileCookie(res);
    return res;
  } catch (err) {
    console.error('[register] unexpected error:', err instanceof Error ? err.message : 'unknown');
    return NextResponse.json(
      { error: 'Service temporarily unavailable. Please try again.' },
      { status: 500 }
    );
  }
}
