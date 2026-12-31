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
  const pageSize = Math.min(5000, Math.max(5, Number(searchParams.get('pageSize') || 25)));
  const search = (searchParams.get('search') || '').trim();
  const city = (searchParams.get('city') || '').trim();
  const minPoints = searchParams.get('minPoints');

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const db = createSupabaseAdminClient();
  let query = db
    .from('customers')
    .select(
      'id, customer_code, full_name, email, mobile, city, points_balance, total_points_earned, total_claims, last_redeemed_at, is_active, created_at',
      { count: 'exact' }
    )
    .order('created_at', { ascending: false });

  if (search) {
    query = query.or(
      `customer_code.ilike.%${search}%,full_name.ilike.%${search}%,mobile.ilike.%${search}%,email.ilike.%${search}%,city.ilike.%${search}%`
    );
  }
  if (city) {
    query = query.ilike('city', `%${city}%`);
  }
  if (minPoints !== null && minPoints !== '' && !Number.isNaN(Number(minPoints))) {
    query = query.gte('points_balance', Number(minPoints));
  }

  const { data, count, error } = await query.range(from, to);
  if (error) {
    console.error('[customers GET] error:', error.message);
    return NextResponse.json({ error: 'Failed to load customers.' }, { status: 500 });
  }

  return NextResponse.json({
    customers: data ?? [],
    pagination: {
      page,
      pageSize,
      total: count ?? 0,
      totalPages: Math.max(1, Math.ceil((count ?? 0) / pageSize)),
    },
  });
}
