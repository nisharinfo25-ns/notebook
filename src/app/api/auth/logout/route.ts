import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { clearCustomerCookies } from '@/lib/session';

export const runtime = 'nodejs';

export async function POST() {
  try {
    const supabase = createSupabaseServerClient();
    await supabase.auth.signOut();
  } catch {
    // ignore
  }
  const res = NextResponse.json({ success: true });
  clearCustomerCookies(res);
  return res;
}
