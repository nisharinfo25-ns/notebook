import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { mobileInputSchema, normalizeIndianMobile } from '@/lib/validation';
import {
  attachPendingMobileCookie,
  clearPendingClaimCookie,
  createPendingMobileToken,
  getPendingClaim,
} from '@/lib/session';
import { executeAtomicRedemption } from '@/lib/redeem-helper';
import { checkMemoryRateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/format';
import { writeAuditLog } from '@/lib/audit';

export const runtime = 'nodejs';

/**
 * QR Flow Step 2 & 3:
 * - Checks normalized Indian mobile number.
 * - Existing customer: atomically credits points to their account and returns ONLY
 *   earned points + success message. NEVER grants dashboard access or leaks balance/details.
 * - New customer: stores pending mobile cookie and redirects to /customer/register
 *   while preserving the pending scratch code claim.
 */
export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const limit = checkMemoryRateLimit(`submit-mobile:${ip}`, 30, 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: 'Too many requests. Please wait a moment and try again.' },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
      );
    }

    const pendingClaim = await getPendingClaim();
    if (!pendingClaim) {
      return NextResponse.json(
        { error: 'Please enter and validate your scratch code first.' },
        { status: 400 }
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
      .select('id, is_active')
      .eq('mobile', normalizedMobile)
      .maybeSingle();

    if (error) {
      console.error('[submit-mobile] DB error:', error.message);
      return NextResponse.json(
        { error: 'Unable to process your request right now. Please try again.' },
        { status: 500 }
      );
    }

    const cust = customer as { id: string; is_active: boolean } | null;

    if (!cust) {
      // New customer — preserve pending claim cookie and redirect to registration
      const pendingMobileToken = await createPendingMobileToken(normalizedMobile);
      const res = NextResponse.json({
        exists: false,
        redirectTo: '/customer/register',
      });
      attachPendingMobileCookie(res, pendingMobileToken);
      return res;
    }

    if (!cust.is_active) {
      return NextResponse.json(
        { error: 'This customer account is currently inactive. Please contact support.' },
        { status: 403 }
      );
    }

    // Existing customer: atomically credit points without granting dashboard session
    const { data: redeemResult, errorMessage } = await executeAtomicRedemption({
      customerId: cust.id,
      codeHash: pendingClaim.codeHash,
      idempotencyKey: pendingClaim.idempotencyKey,
      pendingClaimId: pendingClaim.pendingClaimId,
    });

    if (errorMessage || !redeemResult) {
      return NextResponse.json(
        { error: 'Network or database error while redeeming. Please try again.' },
        { status: 500 }
      );
    }

    if (!redeemResult.success) {
      const res = NextResponse.json(
        {
          error: redeemResult.message || 'This scratch code could not be redeemed.',
          error_code: redeemResult.error_code,
        },
        { status: redeemResult.error_code === 'ALREADY_REDEEMED' ? 409 : 400 }
      );
      if (
        redeemResult.error_code === 'ALREADY_REDEEMED' ||
        redeemResult.error_code === 'INVALID_CODE'
      ) {
        clearPendingClaimCookie(res);
      }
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

    // Return ONLY earned points and success message (no balance, no personal details!)
    const res = NextResponse.json({
      exists: true,
      redeemed: true,
      points_earned: redeemResult.points_earned || 0,
      product_name: redeemResult.product_name || 'Notebook',
      masked_code: redeemResult.masked_code || pendingClaim.codeMasked,
    });
    clearPendingClaimCookie(res);
    return res;
  } catch (err) {
    console.error('[submit-mobile] unexpected:', err instanceof Error ? err.message : 'unknown');
    return NextResponse.json(
      { error: 'Service temporarily unavailable. Please try again.' },
      { status: 500 }
    );
  }
}
