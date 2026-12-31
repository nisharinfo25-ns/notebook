import 'server-only';
import { createSupabaseAdminClient } from './supabase/server';

interface AuditEntry {
  actorType: 'ADMIN' | 'CUSTOMER' | 'SYSTEM';
  actorId?: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}

export async function writeAuditLog(entry: AuditEntry) {
  try {
    const db = createSupabaseAdminClient();
    await db.from('audit_logs').insert({
      actor_type: entry.actorType,
      actor_id: entry.actorId ?? null,
      action: entry.action,
      entity_type: entry.entityType ?? null,
      entity_id: entry.entityId ?? null,
      metadata: entry.metadata ?? {},
      ip_address: entry.ipAddress ?? null,
    } as never);
  } catch (err) {
    // Audit logging must not break primary transaction flow
    console.error('[audit_log] failed:', err instanceof Error ? err.message : 'unknown');
  }
}
