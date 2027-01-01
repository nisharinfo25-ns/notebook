import { NextResponse } from 'next/server';
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase/server';
import { customerRegisterWithPasswordSchema } from '@/lib/validation';
import {
  clearPendingClaimCookie,
  clearPendingMobileCookie,
  getPendingClaim,
  getPendingMobile,
} from '@/lib/session';
import { executeAtomicRedemption } from '@/lib/redeem-helper';
import { checkMemoryRateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/format';
import { writeAuditLog } from '@/lib/audit';

export const runtime = 'nodejs';

/**
 * Step 4 of QR Flow:
 * - Creates a new customer account in Supabase Auth (email + password) and public.customers.
 * - Never stores plaintext passwords in customers table.
 * - Prevents duplicate email addresses and mobile numbers.
 * - Does NOT consume the pending scratch code if registration fails.
 * - After successful registration, signs the user in and atomically credits the pending scratch code.
 */
export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const limit = checkMemoryRateLimit(`register-claim:${ip}`, 12, 60 * 1000);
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
    const parsed = customerRegisterWithPasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Please check all required fields.' },
        { status: 400 }
      );
    }

    const { full_name, email, city, password } = parsed.data;
    const adminDb = createSupabaseAdminClient();

    // 1. Check duplicate mobile or email BEFORE creating auth user (scratch code stays untouched)
    const [{ data: existingMobile }, { data: existingEmail }] = await Promise.all([
      adminDb.from('customers').select('id').eq('mobile', mobile).maybeSingle(),
      adminDb.from('customers').select('id').ilike('email', email).maybeSingle(),
    ]);

    if (existingMobile) {
      return NextResponse.json(
        { error: 'This mobile number is already registered. Please change mobile number or log in.' },
        { status: 409 }
      );
    }

    if (existingEmail) {
      return NextResponse.json(
        { error: 'This email address is already registered. Please log in or use another email.' },
        { status: 409 }
      );
    }

    // 2. Create Supabase Auth user (email_confirm: true since no email verification is required)
    const { data: authData, error: authError } = await adminDb.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name, role: 'customer' },
    });

    if (authError || !authData?.user) {
      const msg = authError?.message?.toLowerCase().includes('already')
        ? 'This email address is already registered. Please log in or use another email.'
        : 'Unable to create your account. Please try again.';
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    const authUserId = authData.user.id;

    // 3. Create customer profile linked to authUserId (no password stored in table!)
    const { data: createdCust, error: custError } = await adminDb
      .from('customers')
      .insert({
        auth_user_id: authUserId,
        full_name,
        email,
        mobile,
        city,
        consent_accepted: true,
        consent_accepted_at: new Date().toISOString(),
      } as never)
      .select('id, customer_code')
      .single();

    if (custError || !createdCust) {
      // Rollback auth user so scratch code is never consumed and no orphan auth user remains
      await adminDb.auth.admin.deleteUser(authUserId).catch(() => {});
      console.error('[register-claim] customer insert error:', custError?.message);
      return NextResponse.json(
        { error: 'Could not save customer profile. Please check your details and try again.' },
        { status: 500 }
      );
    }

    const cust = createdCust as { id: string; customer_code: string };

    await writeAuditLog({
      actorType: 'CUSTOMER',
      actorId: cust.id,
      action: 'CUSTOMER_REGISTERED',
      entityType: 'customer',
      entityId: cust.customer_code,
      metadata: { city },
      ipAddress: ip,
    });

    // 4. Sign in via Supabase SSR client so customer gets authenticated HTTP-only session cookies
    const supabase = createSupabaseServerClient();
    await supabase.auth.signInWithPassword({ email, password });

    // 5. Redeem pending scratch code atomically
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
        });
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

      const res = NextResponse.json({
        success: true,
        redeemed: true,
        points_earned: redeemResult.points_earned || 0,
        product_name: redeemResult.product_name || 'Notebook',
        masked_code: redeemResult.masked_code || pendingClaim.codeMasked,
      });
      clearPendingMobileCookie(res);
      clearPendingClaimCookie(res);
      return res;
    }

    const res = NextResponse.json({ success: true, redeemed: false });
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
