import { NextResponse } from 'next/server';
import {
  attachLastClaimCookie,
  clearPendingClaimCookie,
  createLastClaimToken,
  getCustomerSession,
  getPendingClaim,
} from '@/lib/session';
import { executeAtomicRedemption } from '@/lib/redeem-helper';
import { writeAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/format';

export const runtime = 'nodejs';

/**
 * Shared-device safety: allows an already-logged-in customer to explicitly confirm
 * claiming a pending scratch code into their account (after seeing their masked mobile).
 */
export async function POST(req: Request) {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  }

  const pendingClaim = await getPendingClaim();
  if (!pendingClaim) {
    return NextResponse.json(
      { error: 'No pending scratch code found. Please enter your code again.' },
      { status: 400 }
    );
  }

  const { data: redeemResult, errorMessage } = await executeAtomicRedemption({
    customerId: session.sub,
    codeHash: pendingClaim.codeHash,
    idempotencyKey: pendingClaim.idempotencyKey,
    pendingClaimId: pendingClaim.pendingClaimId,
  });

  if (errorMessage || !redeemResult) {
    return NextResponse.json(
      { error: 'Unable to complete redemption. Please try again.' },
      { status: 500 }
    );
  }

  if (!redeemResult.success) {
    const res = NextResponse.json(
      { error: redeemResult.message || 'This scratch code could not be redeemed.' },
      { status: redeemResult.error_code === 'ALREADY_REDEEMED' ? 409 : 400 }
    );
    clearPendingClaimCookie(res);
    return res;
  }

  await writeAuditLog({
    actorType: 'CUSTOMER',
    actorId: session.sub,
    action: 'CODE_REDEEMED',
    entityType: 'points_transaction',
    entityId: redeemResult.transaction_id,
    metadata: {
      masked_code: redeemResult.masked_code,
      points_earned: redeemResult.points_earned,
    },
    ipAddress: getClientIp(req),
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
    redirectTo: '/customer/dashboard',
  });
  attachLastClaimCookie(res, lastClaimToken);
  clearPendingClaimCookie(res);
  return res;
}
