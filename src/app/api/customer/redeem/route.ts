import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { getCustomerSession } from '@/lib/session';
import { normalizeScratchCode, redeemCodeSchema } from '@/lib/validation';
import { hashScratchCode } from '@/lib/crypto';
import { checkInvalidRedemptionLimit, recordRedemptionAttempt } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/format';
import { writeAuditLog } from '@/lib/audit';

export const runtime = 'nodejs';

interface RpcRedeemResult {
  success: boolean;
  error_code?: string;
  message?: string;
  transaction_id?: string;
  product_name?: string;
  masked_code?: string;
  points_earned?: number;
  previous_balance?: number;
  total_balance?: number;
  redeemed_at?: string;
}

export async function POST(req: Request) {
  try {
    const session = await getCustomerSession();
    if (!session) {
      return NextResponse.json(
        { error: 'Session expired. Please enter your mobile number again.' },
        { status: 401 }
      );
    }

    const ip = getClientIp(req);

    // Rate-limit repeated invalid attempts only (never limit legitimate claims)
    const rateCheck = await checkInvalidRedemptionLimit(session.sub, ip);
    if (!rateCheck.allowed) {
      await recordRedemptionAttempt(session.sub, ip, 'RATE_LIMITED');
      return NextResponse.json(
        {
          error: 'Too many invalid scratch code attempts. Please wait 10 minutes before trying again.',
          error_code: 'RATE_LIMITED',
        },
        { status: 429, headers: { 'Retry-After': String(rateCheck.retryAfterSeconds) } }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = redeemCodeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid scratch code. Please check and try again.', error_code: 'INVALID_CODE' },
        { status: 400 }
      );
    }

    const normalized = normalizeScratchCode(parsed.data.code);
    if (normalized.length !== 12) {
      await recordRedemptionAttempt(session.sub, ip, 'INVALID');
      return NextResponse.json(
        { error: 'Invalid scratch code. Please check and try again.', error_code: 'INVALID_CODE' },
        { status: 400 }
      );
    }

    // Never log plaintext scratch code!
    const codeHash = hashScratchCode(normalized);
    const db = createSupabaseAdminClient();

    const { data, error } = await db.rpc(
      'redeem_scratch_code' as never,
      {
        p_customer_id: session.sub,
        p_code_hash: codeHash,
      } as never
    );

    if (error) {
      console.error('[redeem] RPC error:', error.message);
      return NextResponse.json(
        {
          error: 'Network or database error. Your code was not used. Please try again.',
          error_code: 'SERVER_ERROR',
        },
        { status: 500 }
      );
    }

    const result = data as unknown as RpcRedeemResult;

    if (!result?.success) {
      if (result?.error_code === 'ALREADY_REDEEMED') {
        await recordRedemptionAttempt(session.sub, ip, 'ALREADY_REDEEMED');
        return NextResponse.json(
          {
            error: 'This scratch code has already been redeemed.',
            error_code: 'ALREADY_REDEEMED',
          },
          { status: 409 }
        );
      }

      if (result?.error_code === 'INVALID_CODE') {
        await recordRedemptionAttempt(session.sub, ip, 'INVALID');
        return NextResponse.json(
          {
            error: 'Invalid scratch code. Please check and try again.',
            error_code: 'INVALID_CODE',
          },
          { status: 404 }
        );
      }

      return NextResponse.json(
        {
          error: result?.message || 'Unable to redeem this code. Please try again.',
          error_code: result?.error_code || 'FAILED',
        },
        { status: 400 }
      );
    }

    await recordRedemptionAttempt(session.sub, ip, 'SUCCESS');
    await writeAuditLog({
      actorType: 'CUSTOMER',
      actorId: session.sub,
      action: 'CODE_REDEEMED',
      entityType: 'points_transaction',
      entityId: result.transaction_id,
      metadata: {
        masked_code: result.masked_code,
        points_earned: result.points_earned,
      },
      ipAddress: ip,
    });

    return NextResponse.json({
      success: true,
      transaction_id: result.transaction_id,
      product_name: result.product_name,
      masked_code: result.masked_code,
      points_earned: result.points_earned,
      previous_balance: result.previous_balance,
      total_balance: result.total_balance,
      redeemed_at: result.redeemed_at,
    });
  } catch (err) {
    console.error('[redeem] unexpected error:', err instanceof Error ? err.message : 'unknown');
    return NextResponse.json(
      {
        error: 'A temporary error occurred. Please check your connection and try again.',
        error_code: 'SERVER_ERROR',
      },
      { status: 500 }
    );
  }
}
