import 'server-only';
import { createSupabaseAdminClient } from './supabase/server';

export interface AtomicRedeemResult {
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

/**
 * Calls redeem_scratch_code_atomic (from 002_v2_upgrade.sql) and falls back cleanly
 * to redeem_scratch_code (from 001_initial_schema.sql) if v2 migration hasn't been applied yet.
 */
export async function executeAtomicRedemption(params: {
  customerId: string;
  codeHash: string;
  idempotencyKey?: string;
  pendingClaimId?: string;
}): Promise<{ data: AtomicRedeemResult | null; errorMessage?: string }> {
  const db = createSupabaseAdminClient();

  const v2 = await db.rpc(
    'redeem_scratch_code_atomic' as never,
    {
      p_customer_id: params.customerId,
      p_code_hash: params.codeHash,
      p_idempotency_key: params.idempotencyKey ?? null,
      p_pending_claim_id: params.pendingClaimId ?? null,
    } as never
  );

  if (!v2.error) {
    return { data: v2.data as unknown as AtomicRedeemResult };
  }

  // Only fall back when the v2 RPC doesn't exist yet in Supabase schema cache
  const isMissingFn =
    v2.error.code === 'PGRST202' ||
    v2.error.message.toLowerCase().includes('could not find the function');

  if (!isMissingFn) {
    console.error('[executeAtomicRedemption] v2 RPC error:', v2.error.message);
    return { data: null, errorMessage: v2.error.message };
  }

  const v1 = await db.rpc(
    'redeem_scratch_code' as never,
    {
      p_customer_id: params.customerId,
      p_code_hash: params.codeHash,
    } as never
  );

  if (v1.error) {
    console.error('[executeAtomicRedemption] v1 RPC error:', v1.error.message);
    return { data: null, errorMessage: v1.error.message };
  }

  return { data: v1.data as unknown as AtomicRedeemResult };
}
