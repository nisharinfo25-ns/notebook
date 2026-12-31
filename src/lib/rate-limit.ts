import 'server-only';
import { createSupabaseAdminClient } from './supabase/server';

interface RateBucket {
  count: number;
  resetAt: number;
}

const memoryBuckets = new Map<string, RateBucket>();

/**
 * Lightweight in-memory sliding window limiter (for mobile checks, login, etc.).
 * Note: For invalid scratch code guessing, we ALSO check Postgres `redemption_attempts`
 * so limits work reliably across serverless instances.
 */
export function checkMemoryRateLimit(key: string, maxRequests: number, windowMs: number): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  const bucket = memoryBuckets.get(key);

  if (!bucket || now > bucket.resetAt) {
    memoryBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (bucket.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }

  bucket.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

/**
 * Database-backed rate limit for invalid scratch code attempts.
 * Does NOT limit legitimate successful redemptions!
 */
export async function checkInvalidRedemptionLimit(
  customerId: string,
  ipAddress: string
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  try {
    const db = createSupabaseAdminClient();
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();

    const [{ count: custInvalid }, { count: ipInvalid }] = await Promise.all([
      db
        .from('redemption_attempts')
        .select('id', { count: 'exact', head: true })
        .eq('customer_id', customerId)
        .eq('outcome', 'INVALID')
        .gte('created_at', tenMinutesAgo),
      db
        .from('redemption_attempts')
        .select('id', { count: 'exact', head: true })
        .eq('ip_address', ipAddress)
        .eq('outcome', 'INVALID')
        .gte('created_at', tenMinutesAgo),
    ]);

    if ((custInvalid ?? 0) >= 12 || (ipInvalid ?? 0) >= 25) {
      return { allowed: false, retryAfterSeconds: 600 };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  } catch {
    return { allowed: true, retryAfterSeconds: 0 };
  }
}

export async function recordRedemptionAttempt(
  customerId: string,
  ipAddress: string,
  outcome: 'SUCCESS' | 'INVALID' | 'ALREADY_REDEEMED' | 'RATE_LIMITED'
) {
  try {
    const db = createSupabaseAdminClient();
    await db.from('redemption_attempts').insert({
      customer_id: customerId,
      ip_address: ipAddress,
      outcome,
    } as never);
  } catch {
    // non-fatal
  }
}
