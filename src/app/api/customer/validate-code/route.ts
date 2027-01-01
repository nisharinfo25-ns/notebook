import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { normalizeScratchCode, redeemCodeSchema } from '@/lib/validation';
import { hashScratchCode } from '@/lib/crypto';
import {
  attachPendingClaimCookie,
  createPendingClaimToken,
} from '@/lib/session';
import { checkMemoryRateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/format';

export const runtime = 'nodejs';

/**
 * Step 1 of QR Flow: Validates scratch code WITHOUT marking it redeemed.
 * Stores the pending claim in a short-lived HTTP-only signed cookie (and pending_claims table if available).
 */
export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const limit = checkMemoryRateLimit(`validate-code:${ip}`, 25, 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: 'Too many attempts. Please wait a minute and try again.' },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = redeemCodeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid scratch code. Please check and try again.' },
        { status: 400 }
      );
    }

    const normalized = normalizeScratchCode(parsed.data.code);
    if (normalized.length !== 12) {
      return NextResponse.json(
        { error: 'Invalid scratch code. Please check and try again.' },
        { status: 400 }
      );
    }

    // Never log plaintext scratch code!
    const codeHash = hashScratchCode(normalized);
    const db = createSupabaseAdminClient();

    const { data: codeRow, error } = await db
      .from('scratch_codes')
      .select('id, code_masked, product_id, points_snapshot, status')
      .eq('code_hash', codeHash)
      .maybeSingle();

    if (error) {
      console.error('[validate-code] DB error:', error.message);
      return NextResponse.json(
        { error: 'Unable to validate your code right now. Please try again.' },
        { status: 500 }
      );
    }

    const row = codeRow as {
      id: string;
      code_masked: string;
      product_id: string;
      points_snapshot: number;
      status: 'AVAILABLE' | 'REDEEMED';
    } | null;

    if (!row) {
      return NextResponse.json(
        { error: 'Invalid scratch code. Please check and try again.', error_code: 'INVALID_CODE' },
        { status: 404 }
      );
    }

    if (row.status === 'REDEEMED') {
      return NextResponse.json(
        {
          error: 'This scratch code has already been redeemed.',
          error_code: 'ALREADY_REDEEMED',
        },
        { status: 409 }
      );
    }

    const idempotencyKey = crypto.randomUUID();
    let pendingClaimId: string | undefined;

    // Best-effort DB persistence of pending_claims (works once 002_v2_upgrade.sql is applied)
    try {
      const tokenHash = crypto.createHash('sha256').update(idempotencyKey).digest('hex');
      const { data: pendingRow } = await db
        .from('pending_claims')
        .insert({
          token_hash: tokenHash,
          scratch_code_id: row.id,
          code_hash: codeHash,
          code_masked: row.code_masked,
          product_id: row.product_id,
          points_snapshot: row.points_snapshot,
          ip_address: ip,
        } as never)
        .select('id')
        .maybeSingle();
      if (pendingRow) {
        pendingClaimId = (pendingRow as { id: string }).id;
      }
    } catch {
      // Fall back to signed HTTP-only cookie alone if table not yet migrated
    }

    const token = await createPendingClaimToken({
      codeHash,
      codeMasked: row.code_masked,
      pendingClaimId,
      idempotencyKey,
    });

    const res = NextResponse.json({
      valid: true,
      masked_code: row.code_masked,
      message: 'Valid scratch code! Please enter your mobile number to claim your reward.',
    });
    attachPendingClaimCookie(res, token);
    return res;
  } catch (err) {
    console.error('[validate-code] unexpected:', err instanceof Error ? err.message : 'unknown');
    return NextResponse.json(
      { error: 'Service temporarily unavailable. Please try again.' },
      { status: 500 }
    );
  }
}
