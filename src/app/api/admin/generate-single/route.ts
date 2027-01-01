import { NextResponse } from 'next/server';
import { requireAdminApi } from '@/lib/admin-auth';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { generateScratchCodeRecord } from '@/lib/crypto';
import { writeAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/format';

export const runtime = 'nodejs';

/**
 * Default Single Scratch Card Generation endpoint.
 * Creates 1 unique scratch card (or up to 10 quick cards) and returns the formatted code
 * immediately for preview, PNG/PDF download, and printing.
 */
export async function POST(req: Request) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  const body = await req.json().catch(() => null);
  const productId = typeof body?.product_id === 'string' ? body.product_id : '';
  const batchRef = typeof body?.batch_ref === 'string' ? body.batch_ref.trim() : '';

  if (!productId) {
    return NextResponse.json({ error: 'Please select a product.' }, { status: 400 });
  }

  const db = createSupabaseAdminClient();
  const { data: product, error: prodErr } = await db
    .from('products')
    .select('id, product_name, brand_name, reward_points, is_active')
    .eq('id', productId)
    .maybeSingle();

  if (prodErr || !product) {
    return NextResponse.json({ error: 'Selected product not found.' }, { status: 404 });
  }

  const prod = product as {
    id: string;
    product_name: string;
    brand_name: string;
    reward_points: number;
    is_active: boolean;
  };

  const points =
    body?.points_per_card && Number(body.points_per_card) > 0
      ? Math.floor(Number(body.points_per_card))
      : prod.reward_points;

  const batchName = batchRef || `Single Card - ${prod.product_name}`;

  const { data: batch, error: batchErr } = await db
    .from('scratch_batches')
    .insert({
      batch_name: batchName.slice(0, 150),
      product_id: prod.id,
      points_per_card: points,
      total_quantity: 1,
      generated_count: 1,
      redeemed_count: 0,
      manufacturing_ref: batchRef || null,
      status: 'COMPLETED',
      created_by: auth.admin.userId,
    } as never)
    .select('id, batch_code')
    .single();

  if (batchErr || !batch) {
    console.error('[generate-single] batch error:', batchErr?.message);
    return NextResponse.json({ error: 'Failed to create batch record.' }, { status: 500 });
  }

  const batchRow = batch as { id: string; batch_code: string };
  const rec = generateScratchCodeRecord();

  const { data: codeRow, error: codeErr } = await db
    .from('scratch_codes')
    .insert({
      batch_id: batchRow.id,
      product_id: prod.id,
      code_hash: rec.code_hash,
      code_encrypted: rec.code_encrypted,
      code_masked: rec.masked,
      points_snapshot: points,
      status: 'AVAILABLE',
    } as never)
    .select('id, serial_number, code_masked, points_snapshot, status, created_at')
    .single();

  if (codeErr || !codeRow) {
    console.error('[generate-single] code error:', codeErr?.message);
    return NextResponse.json({ error: 'Failed to save scratch code.' }, { status: 500 });
  }

  const created = codeRow as {
    id: string;
    serial_number: number;
    code_masked: string;
    points_snapshot: number;
    status: string;
    created_at: string;
  };

  await writeAuditLog({
    actorType: 'ADMIN',
    actorId: auth.admin.userId,
    action: 'SINGLE_CARD_GENERATED',
    entityType: 'scratch_code',
    entityId: String(created.serial_number),
    metadata: { batch_code: batchRow.batch_code, product_name: prod.product_name, points },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({
    card: {
      id: created.id,
      serial_number: created.serial_number,
      batch_code: batchRow.batch_code,
      product_name: prod.product_name,
      brand_name: prod.brand_name,
      code: rec.formatted,
      masked_code: created.code_masked,
      points: created.points_snapshot,
      status: created.status,
      created_at: created.created_at,
    },
  });
}
