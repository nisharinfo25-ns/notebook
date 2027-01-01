import { NextResponse } from 'next/server';
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase/server';
import { checkMemoryRateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/format';
import { writeAuditLog } from '@/lib/audit';

export const runtime = 'nodejs';

/**
 * Common Login Endpoint for both Administrators and Customers.
 * Automatically identifies user role server-side after Supabase Auth verification:
 *   Admin    -> /admin/dashboard
 *   Customer -> /customer/dashboard
 */
export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const limit = checkMemoryRateLimit(`common-login:${ip}`, 15, 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: 'Too many login attempts. Please wait a minute and try again.' },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
      );
    }

    const body = await req.json().catch(() => null);
    const identifier = typeof body?.identifier === 'string' ? body.identifier.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!identifier || !password) {
      return NextResponse.json(
        { error: 'Please enter your Email / Admin ID and password.' },
        { status: 400 }
      );
    }

    const adminDb = createSupabaseAdminClient();
    let email = identifier.toLowerCase();

    // If user entered an Admin ID / Customer Code instead of email, resolve safely server-side
    if (!identifier.includes('@')) {
      const upper = identifier.toUpperCase();
      const { data: custMatch } = await adminDb
        .from('customers')
        .select('email')
        .eq('customer_code', upper)
        .maybeSingle();

      if (custMatch && (custMatch as { email?: string }).email) {
        email = (custMatch as { email: string }).email.toLowerCase();
      } else {
        // Invalid non-email identifier
        return NextResponse.json(
          { error: 'Invalid credentials. Please check your email and password.' },
          { status: 401 }
        );
      }
    }

    const supabase = createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });

    if (error || !data.user) {
      return NextResponse.json(
        { error: 'Invalid email or password.' },
        { status: 401 }
      );
    }

    // 1. Check Admin role first
    const { data: adminRole } = await adminDb
      .from('admin_roles')
      .select('user_id, email, full_name, role, is_active')
      .eq('user_id', data.user.id)
      .eq('is_active', true)
      .maybeSingle();

    if (adminRole) {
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
        role: 'admin',
        redirectTo: '/admin/dashboard',
      });
    }

    // 2. Check Customer profile linked to auth.users
    const { data: customer } = await adminDb
      .from('customers')
      .select('id, customer_code, is_active')
      .eq('auth_user_id', data.user.id)
      .maybeSingle();

    if (customer) {
      const cust = customer as { id: string; customer_code: string; is_active: boolean };
      if (!cust.is_active) {
        await supabase.auth.signOut();
        return NextResponse.json(
          { error: 'Your account is currently inactive. Please contact support.' },
          { status: 403 }
        );
      }

      await writeAuditLog({
        actorType: 'CUSTOMER',
        actorId: cust.id,
        action: 'CUSTOMER_LOGIN',
        entityType: 'customer',
        entityId: cust.customer_code,
        ipAddress: ip,
      });

      return NextResponse.json({
        success: true,
        role: 'customer',
        redirectTo: '/customer/dashboard',
      });
    }

    // Authenticated user has no active admin or customer role
    await supabase.auth.signOut();
    return NextResponse.json(
      { error: 'Account not linked to an active profile. Please contact support.' },
      { status: 403 }
    );
  } catch (err) {
    console.error('[common-login] error:', err instanceof Error ? err.message : 'unknown');
    return NextResponse.json(
      { error: 'Unable to sign in right now. Please try again.' },
      { status: 500 }
    );
  }
}
