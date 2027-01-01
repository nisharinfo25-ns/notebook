import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase/server';
import { checkMemoryRateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/format';

export const runtime = 'nodejs';

/**
 * Handles Forgot Password AND Existing Customer Account Activation.
 * Never reveals whether an email exists.
 * Never allows setting a password via mobile number alone — always sends a secure
 * Supabase Auth recovery email to the registered email address.
 */
export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const limit = checkMemoryRateLimit(`forgot-pw:${ip}`, 8, 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: 'Too many requests. Please wait a minute and try again.' },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => null);
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
    }

    const adminDb = createSupabaseAdminClient();
    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin).replace(/\/$/, '');
    const redirectTo = `${siteUrl}/auth/reset-password`;

    // Check if this is a legacy customer record without an auth_user_id
    const { data: legacyCust } = await adminDb
      .from('customers')
      .select('id, email, auth_user_id, is_active')
      .ilike('email', email)
      .maybeSingle();

    const lc = legacyCust as {
      id: string;
      email: string;
      auth_user_id: string | null;
      is_active: boolean;
    } | null;

    if (lc && !lc.auth_user_id && lc.is_active) {
      // Provision Supabase Auth user with an unguessable random password so
      // resetPasswordForEmail can send a secure activation link to their email.
      const tempPassword = crypto.randomBytes(32).toString('hex');
      const { data: createdUser, error: createErr } = await adminDb.auth.admin.createUser({
        email: lc.email,
        password: tempPassword,
        email_confirm: true,
      });

      if (!createErr && createdUser?.user) {
        await adminDb
          .from('customers')
          .update({ auth_user_id: createdUser.user.id } as never)
          .eq('id', lc.id);
      }
    }

    const supabase = createSupabaseServerClient();
    await supabase.auth.resetPasswordForEmail(email, { redirectTo });

    return NextResponse.json({
      success: true,
      message:
        'If an account exists for this email address, a password setup / reset link has been sent to your inbox.',
    });
  } catch (err) {
    console.error('[forgot-password] error:', err instanceof Error ? err.message : 'unknown');
    return NextResponse.json(
      { error: 'Unable to process request right now. Please try again.' },
      { status: 500 }
    );
  }
}
