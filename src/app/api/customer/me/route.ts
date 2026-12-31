import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { getCustomerSession } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const session = await getCustomerSession();
    if (!session) {
      return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });
    }

    const db = createSupabaseAdminClient();
    const { data: customer, error } = await db
      .from('customers')
      .select('id, customer_code, full_name, points_balance, total_points_earned, total_claims, last_redeemed_at')
      .eq('id', session.sub)
      .eq('is_active', true)
      .maybeSingle();

    if (error || !customer) {
      return NextResponse.json({ error: 'Customer not found.' }, { status: 401 });
    }

    return NextResponse.json({ customer });
  } catch {
    return NextResponse.json({ error: 'Unable to load profile.' }, { status: 500 });
  }
}
