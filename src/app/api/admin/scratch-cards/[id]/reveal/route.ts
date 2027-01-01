import { NextResponse } from 'next/server';
import { requireAdminApi } from '@/lib/admin-auth';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { decryptScratchCode } from '@/lib/crypto';
import { writeAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/format';

export const runtime = 'nodejs';

/**
 * Authorized admin-only reveal of a single scratch card code.
 * Every reveal is recorded in audit_logs.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  const db = createSupabaseAdminClient();
  const { data, error } = await db
    .from('scratch_codes')
    .select('id, serial_number, code_encrypted, code_masked, points_snapshot, status, scratch_batches(batch_code), products(product_name)')
    .eq('id', params.id)
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json({ error: 'Scratch card not found.' }, { status: 404 });
  }

  const row = data as {
    id: string;
    serial_number: number;
    code_encrypted: string;
    code_masked: string;
    points_snapshot: number;
    status: string;
    scratch_batches: { batch_code: string } | null;
    products: { product_name: string } | null;
  };

  let revealedCode: string;
  try {
    revealedCode = decryptScratchCode(row.code_encrypted);
  } catch {
    return NextResponse.json({ error: 'Unable to decrypt code with current encryption key.' }, { status: 500 });
  }

  await writeAuditLog({
    actorType: 'ADMIN',
    actorId: auth.admin.userId,
    action: 'SCRATCH_CODE_REVEALED',
    entityType: 'scratch_code',
    entityId: String(row.serial_number),
    metadata: { masked_code: row.code_masked, batch_code: row.scratch_batches?.batch_code },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({
    serial_number: row.serial_number,
    code: revealedCode,
    masked_code: row.code_masked,
    points: row.points_snapshot,
    status: row.status,
    product_name: row.products?.product_name || 'Notebook',
    batch_code: row.scratch_batches?.batch_code || '',
  });
}
