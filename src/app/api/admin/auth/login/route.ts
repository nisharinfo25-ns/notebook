import { NextResponse } from 'next/server';
import { createSupabaseServerClient, createSupabaseAdminClient } from '@/lib/supabase/server';
import { writeAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/format';
import { checkMemoryRateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const limit = checkMemoryRateLimit(`admin-login:${ip}`, 12, 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: 'Too many login attempts. Please wait a minute.' },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => null);
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!email || !password) {
      return NextResponse.json(
        { error: 'Please enter both email and password.' },
        { status: 400 }
      );
    }

    const supabase = createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });

    if (error || !data.user) {
      return NextResponse.json(
        { error: 'Invalid email or password.' },
        { status: 401 }
      );
    }

    // Verify user is in admin_roles
    const adminDb = createSupabaseAdminClient();
    const { data: roleRow } = await adminDb
      .from('admin_roles')
      .select('user_id, email, full_name, role, is_active')
      .eq('user_id', data.user.id)
      .eq('is_active', true)
      .maybeSingle();

    if (!roleRow) {
      await supabase.auth.signOut();
      return NextResponse.json(
        { error: 'Access denied. This account does not have admin privileges.' },
        { status: 403 }
      );
    }

    await writeAuditLog({
      actorType: 'ADMIN',
      actorId: data.user.id,
      action: 'ADMIN_LOGIN',
      entityType: 'admin',
      entityId: email,
      ipAddress: ip,
    });

    return NextResponse.json({
      success: true,
      admin: roleRow,
      redirectTo: '/admin/dashboard',
    });
  } catch (err) {
    console.error('[admin-login] error:', err instanceof Error ? err.message : 'unknown');
    return NextResponse.json(
      { error: 'Unable to sign in right now. Please try again.' },
      { status: 500 }
    );
  }
}
