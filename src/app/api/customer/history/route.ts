import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { getCustomerSession } from '@/lib/session';
import { maskCustomerCode, maskMobileNumber } from '@/lib/format';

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
    const preset = searchParams.get('preset') || 'all';
    const dateFrom = searchParams.get('dateFrom') || '';
    const dateTo = searchParams.get('dateTo') || '';
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const db = createSupabaseAdminClient();

    let txQuery = db
      .from('points_transactions')
      .select(
        'id, transaction_code, masked_code, points_credited, balance_before, balance_after, created_at, products(product_name)',
        { count: 'exact' }
      )
      .eq('customer_id', session.sub)
      .order('created_at', { ascending: false });

    const now = new Date();
    if (preset === 'today') {
      const start = new Date(now);
      start.setHours(0, 0, 0, 0);
      txQuery = txQuery.gte('created_at', start.toISOString());
    } else if (preset === 'week') {
      const start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      txQuery = txQuery.gte('created_at', start.toISOString());
    } else if (preset === 'month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      txQuery = txQuery.gte('created_at', start.toISOString());
    } else {
      if (dateFrom) txQuery = txQuery.gte('created_at', `${dateFrom}T00:00:00.000Z`);
      if (dateTo) txQuery = txQuery.lte('created_at', `${dateTo}T23:59:59.999Z`);
    }

    const [{ data: customer }, { data: transactions, count, error }] = await Promise.all([
      db
        .from('customers')
        .select('customer_code, mobile, points_balance, total_points_earned, total_claims')
        .eq('id', session.sub)
        .maybeSingle(),
      txQuery.range(from, to),
    ]);

    if (error) {
      return NextResponse.json({ error: 'Unable to load history.' }, { status: 500 });
    }

    const c = customer as {
      customer_code: string;
      mobile: string;
      points_balance: number;
      total_points_earned: number;
      total_claims: number;
    } | null;

    // Privacy: return masked identifiers only — never full name, email, city, or full mobile!
    return NextResponse.json({
      customer: c
        ? {
            masked_customer_id: maskCustomerCode(c.customer_code),
            masked_mobile: maskMobileNumber(c.mobile),
            points_balance: c.points_balance,
            total_points_earned: c.total_points_earned,
            total_claims: c.total_claims,
          }
        : null,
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
