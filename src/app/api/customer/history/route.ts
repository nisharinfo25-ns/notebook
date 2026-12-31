import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { getCustomerSession } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const session = await getCustomerSession();
    if (!session) {
      return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const pageSize = Math.min(50, Math.max(5, Number(searchParams.get('pageSize') || 20)));
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const db = createSupabaseAdminClient();

    const [{ data: customer }, { data: transactions, count, error }] = await Promise.all([
      db
        .from('customers')
        .select('full_name, customer_code, points_balance, total_points_earned, total_claims')
        .eq('id', session.sub)
        .maybeSingle(),
      db
        .from('points_transactions')
        .select(
          'id, transaction_code, masked_code, points_credited, balance_before, balance_after, created_at, products(product_name)',
          { count: 'exact' }
        )
        .eq('customer_id', session.sub)
        .order('created_at', { ascending: false })
        .range(from, to),
    ]);

    if (error) {
      console.error('[history] DB error:', error.message);
      return NextResponse.json({ error: 'Unable to load history.' }, { status: 500 });
    }

    return NextResponse.json({
      customer,
      transactions: transactions ?? [],
      pagination: {
        page,
        pageSize,
        total: count ?? 0,
        totalPages: Math.max(1, Math.ceil((count ?? 0) / pageSize)),
      },
    });
  } catch {
    return NextResponse.json({ error: 'Unable to load history.' }, { status: 500 });
  }
}
