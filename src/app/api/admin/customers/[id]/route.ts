import { NextResponse } from 'next/server';
import { requireAdminApi } from '@/lib/admin-auth';
import { createSupabaseAdminClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  const db = createSupabaseAdminClient();

  const [{ data: customer, error }, { data: transactions }] = await Promise.all([
    db
      .from('customers')
      .select(
        'id, customer_code, full_name, email, mobile, city, points_balance, total_points_earned, total_claims, last_redeemed_at, is_active, created_at'
      )
      .eq('id', params.id)
      .maybeSingle(),
    db
      .from('points_transactions')
      .select(
        'id, transaction_code, masked_code, points_credited, balance_before, balance_after, created_at, products(product_name), scratch_batches(batch_code)'
      )
      .eq('customer_id', params.id)
      .order('created_at', { ascending: false })
      .limit(200),
  ]);

  if (error || !customer) {
    return NextResponse.json({ error: 'Customer not found.' }, { status: 404 });
  }

  return NextResponse.json({
    customer,
    transactions: transactions ?? [],
  });
}
