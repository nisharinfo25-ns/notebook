import { NextResponse } from 'next/server';
import { requireAdminApi } from '@/lib/admin-auth';
import { createSupabaseAdminClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { searchParams } = new URL(req.url);
    const days = Math.min(365, Math.max(7, Number(searchParams.get('days') || 30)));

    const db = createSupabaseAdminClient();

    const [{ data: stats, error: statsError }, { data: recentCustomers }, { data: recentRedemptions }] =
      await Promise.all([
        db.rpc('get_admin_dashboard_stats' as never, { p_days: days } as never),
        db
          .from('customers')
          .select('id, customer_code, full_name, mobile, city, points_balance, created_at')
          .order('created_at', { ascending: false })
          .limit(6),
        db
          .from('points_transactions')
          .select(
            'id, transaction_code, masked_code, points_credited, balance_after, created_at, customers(customer_code, full_name), products(product_name)'
          )
          .order('created_at', { ascending: false })
          .limit(8),
      ]);

    if (statsError) {
      console.error('[dashboard] RPC error:', statsError.message);
      return NextResponse.json({ error: 'Failed to load dashboard stats.' }, { status: 500 });
    }

    return NextResponse.json({
      stats,
      recent_customers: recentCustomers ?? [],
      recent_redemptions: recentRedemptions ?? [],
    });
  } catch (err) {
    console.error('[dashboard] unexpected error:', err instanceof Error ? err.message : 'unknown');
    return NextResponse.json({ error: 'Failed to load dashboard.' }, { status: 500 });
  }
}
