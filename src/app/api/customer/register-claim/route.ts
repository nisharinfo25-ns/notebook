import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { customerRegisterSchema } from '@/lib/validation';
import {
  attachCustomerSessionCookie,
  attachLastClaimCookie,
  clearPendingClaimCookie,
  clearPendingMobileCookie,
  createCustomerSessionToken,
  createLastClaimToken,
  getPendingClaim,
  getPendingMobile,
} from '@/lib/session';
import { executeAtomicRedemption } from '@/lib/redeem-helper';
import { checkMemoryRateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/format';
import { writeAuditLog } from '@/lib/audit';

export const runtime = 'nodejs';

/**
 * Step 4 of QR Flow: Register new customer AND atomically redeem any pending scratch code.
 */
export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const limit = checkMemoryRateLimit(`register-claim:${ip}`, 15, 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: 'Too many registration attempts. Please try again shortly.' },
        { status: 429 }
      );
    }

    const mobile = await getPendingMobile();
    if (!mobile) {
      return NextResponse.json(
        { error: 'Your session expired. Please enter your mobile number again.' },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = customerRegisterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Please check all required fields.' },
        { status: 400 }
      );
    }

    const db = createSupabaseAdminClient();

    // Prevent duplicate registration on race condition
    let cust: { id: string; customer_code: string; mobile: string } | null = null;
    const { data: existing } = await db
      .from('customers')
      .select('id, customer_code, mobile')
      .eq('mobile', mobile)
      .maybeSingle();

    if (existing) {
      cust = existing as { id: string; customer_code: string; mobile: string };
    } else {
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
        .select('id, customer_code, mobile')
        .single();

      if (error || !created) {
        if (error?.code === '23505') {
          const { data: raceCust } = await db
            .from('customers')
            .select('id, customer_code, mobile')
            .eq('mobile', mobile)
            .maybeSingle();
          if (raceCust) {
            cust = raceCust as { id: string; customer_code: string; mobile: string };
          }
        }
        if (!cust) {
          console.error('[register-claim] DB error:', error?.message);
          return NextResponse.json(
            { error: 'Unable to complete registration. Please try again.' },
            { status: 500 }
          );
        }
      } else {
        cust = created as { id: string; customer_code: string; mobile: string };
        await writeAuditLog({
          actorType: 'CUSTOMER',
          actorId: cust.id,
          action: 'CUSTOMER_REGISTERED',
          entityType: 'customer',
          entityId: cust.customer_code,
          metadata: { city: parsed.data.city },
          ipAddress: ip,
        });
      }
    }

    const sessionToken = await createCustomerSessionToken({
      sub: cust.id,
      customerCode: cust.customer_code,
      mobile: cust.mobile,
    });

    const pendingClaim = await getPendingClaim();
    if (pendingClaim) {
      const { data: redeemResult, errorMessage } = await executeAtomicRedemption({
        customerId: cust.id,
        codeHash: pendingClaim.codeHash,
        idempotencyKey: pendingClaim.idempotencyKey,
        pendingClaimId: pendingClaim.pendingClaimId,
      });

      if (errorMessage || !redeemResult || !redeemResult.success) {
        const res = NextResponse.json({
          success: true,
          redeemed: false,
          warning:
            redeemResult?.message ||
            'Account created, but the scratch code could not be redeemed.',
          redirectTo: '/customer/dashboard',
        });
        attachCustomerSessionCookie(res, sessionToken);
        clearPendingMobileCookie(res);
        clearPendingClaimCookie(res);
        return res;
      }

      await writeAuditLog({
        actorType: 'CUSTOMER',
        actorId: cust.id,
        action: 'CODE_REDEEMED',
        entityType: 'points_transaction',
        entityId: redeemResult.transaction_id,
        metadata: {
          masked_code: redeemResult.masked_code,
          points_earned: redeemResult.points_earned,
        },
        ipAddress: ip,
      });

      const lastClaimToken = await createLastClaimToken({
        transaction_id: redeemResult.transaction_id || '',
        product_name: redeemResult.product_name || 'Notebook',
        masked_code: redeemResult.masked_code || pendingClaim.codeMasked,
        points_earned: redeemResult.points_earned || 0,
        previous_balance: redeemResult.previous_balance || 0,
        total_balance: redeemResult.total_balance || 0,
      });

      const res = NextResponse.json({
        success: true,
        redeemed: true,
        redirectTo: '/customer/dashboard',
      });
      attachCustomerSessionCookie(res, sessionToken);
      attachLastClaimCookie(res, lastClaimToken);
      clearPendingMobileCookie(res);
      clearPendingClaimCookie(res);
      return res;
    }

    const res = NextResponse.json({
      success: true,
      redeemed: false,
      redirectTo: '/customer/dashboard',
    });
    attachCustomerSessionCookie(res, sessionToken);
    clearPendingMobileCookie(res);
    return res;
  } catch (err) {
    console.error('[register-claim] unexpected:', err instanceof Error ? err.message : 'unknown');
    return NextResponse.json(
      { error: 'Service temporarily unavailable. Please try again.' },
      { status: 500 }
    );
  }
}
