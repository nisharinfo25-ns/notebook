import { NextResponse } from 'next/server';
import { requireAdminApi } from '@/lib/admin-auth';
import { createSupabaseAdminClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(req.url);
  const page = Math.max(1, Number(searchParams.get('page') || 1));
  const pageSize = Math.min(5000, Math.max(10, Number(searchParams.get('pageSize') || 25)));
  const search = (searchParams.get('search') || '').trim();
  const dateFrom = searchParams.get('dateFrom') || '';
  const dateTo = searchParams.get('dateTo') || '';
  const productId = searchParams.get('productId') || '';

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const db = createSupabaseAdminClient();
  let query = db
    .from('points_transactions')
    .select(
      'id, transaction_code, masked_code, points_credited, balance_before, balance_after, created_at, customers(customer_code, full_name, mobile), products(product_name), scratch_batches(batch_code)',
      { count: 'exact' }
    )
    .order('created_at', { ascending: false });

  if (search) {
    query = query.or(`transaction_code.ilike.%${search}%,masked_code.ilike.%${search}%`);
  }
  if (productId) {
    query = query.eq('product_id', productId);
  }
  if (dateFrom) {
    query = query.gte('created_at', `${dateFrom}T00:00:00.000Z`);
  }
  if (dateTo) {
    query = query.lte('created_at', `${dateTo}T23:59:59.999Z`);
  }

  const { data, count, error } = await query.range(from, to);
  if (error) {
    return NextResponse.json({ error: 'Failed to load transactions.' }, { status: 500 });
  }

  return NextResponse.json({
    transactions: data ?? [],
    pagination: {
      page,
      pageSize,
      total: count ?? 0,
      totalPages: Math.max(1, Math.ceil((count ?? 0) / pageSize)),
    },
  });
}
