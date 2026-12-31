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
  const pageSize = Math.min(100, Math.max(10, Number(searchParams.get('pageSize') || 25)));
  const status = searchParams.get('status') || '';
  const batchId = searchParams.get('batchId') || '';
  const productId = searchParams.get('productId') || '';
  const dateFrom = searchParams.get('dateFrom') || '';
  const dateTo = searchParams.get('dateTo') || '';
  const search = (searchParams.get('search') || '').trim();

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const db = createSupabaseAdminClient();
  let query = db
    .from('scratch_codes')
    .select(
      'id, serial_number, code_masked, points_snapshot, status, redeemed_at, print_count, created_at, scratch_batches(batch_code, batch_name), products(product_name), customers(customer_code, full_name)',
      { count: 'exact' }
    )
    .order('serial_number', { ascending: false });

  if (status === 'AVAILABLE' || status === 'REDEEMED') {
    query = query.eq('status', status);
  }
  if (batchId) {
    query = query.eq('batch_id', batchId);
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
  if (search) {
    if (/^\d+$/.test(search)) {
      query = query.eq('serial_number', Number(search));
    } else {
      query = query.ilike('code_masked', `%${search}%`);
    }
  }

  const { data, count, error } = await query.range(from, to);

  if (error) {
    console.error('[scratch-codes GET] error:', error.message);
    return NextResponse.json({ error: 'Failed to load scratch codes.' }, { status: 500 });
  }

  return NextResponse.json({
    codes: data ?? [],
    pagination: {
      page,
      pageSize,
      total: count ?? 0,
      totalPages: Math.max(1, Math.ceil((count ?? 0) / pageSize)),
    },
  });
}
