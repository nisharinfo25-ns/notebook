import 'server-only';

export function getEnv() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const encryptionKey = process.env.SCRATCH_CODE_ENCRYPTION_KEY || '';
  const sessionSecret = process.env.SESSION_SECRET || '';

  return {
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceRoleKey,
    siteUrl: siteUrl.replace(/\/$/, ''),
    encryptionKey,
    sessionSecret,
  };
}

export function getSessionSecret(): Uint8Array {
  const secret = process.env.SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!secret || secret.length < 16) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('SESSION_SECRET (min 16 chars) is required in production.');
    }
    return new TextEncoder().encode('dev-only-session-secret-change-in-production-32b');
  }
  return new TextEncoder().encode(secret);
}
