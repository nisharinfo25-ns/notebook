import 'server-only';
import { createSupabaseAdminClient, createSupabaseServerClient } from './supabase/server';

export interface AuthenticatedCustomer {
  id: string;
  auth_user_id: string;
  customer_code: string;
  full_name: string;
  email: string;
  mobile: string;
  city: string;
  points_balance: number;
  total_points_earned: number;
  total_claims: number;
  last_redeemed_at: string | null;
  created_at: string;
  is_active: boolean;
}

/**
 * Verifies Supabase Auth email+password session and returns the linked customer profile.
 * Mobile-number-only cookies NEVER grant access here.
 */
export async function getAuthenticatedCustomer(): Promise<AuthenticatedCustomer | null> {
  try {
    const supabase = createSupabaseServerClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) return null;

    const adminDb = createSupabaseAdminClient();
    const { data, error: custError } = await adminDb
      .from('customers')
      .select(
        'id, auth_user_id, customer_code, full_name, email, mobile, city, points_balance, total_points_earned, total_claims, last_redeemed_at, created_at, is_active'
      )
      .eq('auth_user_id', user.id)
      .eq('is_active', true)
      .maybeSingle();

    if (custError || !data) return null;
    return data as AuthenticatedCustomer;
  } catch {
    return null;
  }
}
