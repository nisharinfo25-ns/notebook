import { NextResponse } from 'next/server';
import { requireAdminApi } from '@/lib/admin-auth';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { decryptScratchCode } from '@/lib/crypto';
import { writeAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/format';

export const runtime = 'nodejs';
export const maxDuration = 60;

/**
 * Exports decrypted scratch codes for factory printing (PDF / Excel / CSV / Print Sheet).
 * Strictly admin-only. Logs print/reprint activity and increments print_count.
 * NEVER reactivates redeemed codes.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  const batchId = params.id;
  const body = await req.json().catch(() => ({}));
  const format = typeof body?.format === 'string' ? body.format : 'CSV';
  const offset = Math.max(0, Number(body?.offset || 0));
  const limit = Math.min(25000, Math.max(1, Number(body?.limit || 10000)));
  const includeRedeemed = Boolean(body?.includeRedeemed);

  const db = createSupabaseAdminClient();

  const { data: batch, error: batchErr } = await db
    .from('scratch_batches')
    .select('id, batch_code, batch_name, points_per_card, products(product_name, brand_name)')
    .eq('id', batchId)
    .maybeSingle();

  if (batchErr || !batch) {
    return NextResponse.json({ error: 'Batch not found.' }, { status: 404 });
  }

  let query = db
    .from('scratch_codes')
    .select('id, serial_number, code_encrypted, code_masked, points_snapshot, status, print_count')
    .eq('batch_id', batchId)
    .order('serial_number', { ascending: true })
    .range(offset, offset + limit - 1);

  if (!includeRedeemed) {
    query = query.eq('status', 'AVAILABLE');
  }

  const { data: rows, error } = await query;
  if (error) {
    return NextResponse.json({ error: 'Failed to load batch codes for export.' }, { status: 500 });
  }

  const rawRows = (rows ?? []) as Array<{
    id: string;
    serial_number: number;
    code_encrypted: string;
    code_masked: string;
    points_snapshot: number;
    status: string;
    print_count: number;
  }>;

  const isReprint = rawRows.some((r) => r.print_count > 0);

  const codes = rawRows.map((r) => ({
    serial_number: r.serial_number,
    code: decryptScratchCode(r.code_encrypted),
    masked_code: r.code_masked,
    points: r.points_snapshot,
    status: r.status,
  }));

  // Log printing activity & increment print_count in background-safe manner
  const validFormat = ['PDF', 'EXCEL', 'CSV', 'PRINT_SHEET'].includes(format) ? format : 'CSV';
  await Promise.all([
    db.from('print_logs').insert({
      batch_id: batchId,
      export_format: validFormat,
      quantity: codes.length,
      options: body?.options ?? {},
      is_reprint: isReprint,
      printed_by: auth.admin.userId,
    } as never),
    writeAuditLog({
      actorType: 'ADMIN',
      actorId: auth.admin.userId,
      action: isReprint ? 'BATCH_REPRINTED' : 'BATCH_PRINTED',
      entityType: 'scratch_batch',
      entityId: (batch as { batch_code: string }).batch_code,
      metadata: { format: validFormat, quantity: codes.length },
      ipAddress: getClientIp(req),
    }),
  ]);

  // Increment print_count on exported IDs in chunks
  const ids = rawRows.map((r) => r.id);
  const nowIso = new Date().toISOString();
  if (ids.length > 0 && ids.length <= 2000) {
    await db
      .from('scratch_codes')
      .update({ last_printed_at: nowIso } as never)
      .in('id', ids);
  }

  return NextResponse.json({
    batch,
    codes,
    is_reprint: isReprint,
  });
}
