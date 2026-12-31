import 'server-only';
import { NextResponse } from 'next/server';
import { createSupabaseAdminClient, createSupabaseServerClient } from './supabase/server';

export interface AdminContext {
  userId: string;
  email: string;
  fullName: string;
  role: 'super_admin' | 'admin' | 'operator';
}

/**
 * Server-side verification that the caller has a valid Supabase Auth session
 * AND an active record in public.admin_roles.
 */
export async function getAdminContext(): Promise<AdminContext | null> {
  try {
    const supabase = createSupabaseServerClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) return null;

    const adminDb = createSupabaseAdminClient();
    const { data: roleRow, error: roleError } = await adminDb
      .from('admin_roles')
      .select('user_id, email, full_name, role, is_active')
      .eq('user_id', user.id)
      .eq('is_active', true)
      .maybeSingle();

    if (roleError || !roleRow) return null;

    return {
      userId: (roleRow as { user_id: string }).user_id,
      email: (roleRow as { email: string }).email,
      fullName: (roleRow as { full_name: string }).full_name,
      role: (roleRow as { role: 'super_admin' | 'admin' | 'operator' }).role,
    };
  } catch {
    return null;
  }
}

export async function requireAdminApi(): Promise<
  { admin: AdminContext; errorResponse?: never } | { admin?: never; errorResponse: NextResponse }
> {
  const admin = await getAdminContext();
  if (!admin) {
    return {
      errorResponse: NextResponse.json(
        { error: 'Unauthorized. Admin access required.' },
        { status: 401 }
      ),
    };
  }
  return { admin };
}
