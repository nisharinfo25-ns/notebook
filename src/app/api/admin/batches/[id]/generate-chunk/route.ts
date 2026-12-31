import { NextResponse } from 'next/server';
import { requireAdminApi } from '@/lib/admin-auth';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { generateScratchCodeRecord } from '@/lib/crypto';
import { writeAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/format';

export const runtime = 'nodejs';
export const maxDuration = 60;

/**
 * Generates a single retry-safe chunk of cryptographically secure unique scratch codes.
 * Re-reads actual DB count before/after so retries never over-generate.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  const batchId = params.id;
  const body = await req.json().catch(() => ({}));
  const requestedChunk = Math.min(1000, Math.max(10, Number(body?.chunkSize || 500)));

  const db = createSupabaseAdminClient();

  const { data: batch, error: batchError } = await db
    .from('scratch_batches')
    .select('id, batch_code, product_id, points_per_card, total_quantity, status')
    .eq('id', batchId)
    .maybeSingle();

  if (batchError || !batch) {
    return NextResponse.json({ error: 'Batch not found.' }, { status: 404 });
  }

  const b = batch as {
    id: string;
    batch_code: string;
    product_id: string;
    points_per_card: number;
    total_quantity: number;
    status: string;
  };

  // True source of truth: actual row count in scratch_codes
  const { count: existingCount, error: countError } = await db
    .from('scratch_codes')
    .select('id', { count: 'exact', head: true })
    .eq('batch_id', batchId);

  if (countError) {
    return NextResponse.json({ error: 'Unable to check batch progress.' }, { status: 500 });
  }

  const alreadyGenerated = existingCount ?? 0;
  const remaining = Math.max(0, b.total_quantity - alreadyGenerated);

  if (remaining === 0) {
    await Promise.all([
      db
        .from('scratch_batches')
        .update({ generated_count: alreadyGenerated, status: 'COMPLETED' } as never)
        .eq('id', batchId),
      db
        .from('generation_jobs')
        .update({
          generated_quantity: alreadyGenerated,
          status: 'COMPLETED',
          completed_at: new Date().toISOString(),
        } as never)
        .eq('batch_id', batchId),
    ]);

    return NextResponse.json({
      batch_id: batchId,
      generated_this_chunk: 0,
      generated_total: alreadyGenerated,
      target_quantity: b.total_quantity,
      remaining: 0,
      completed: true,
    });
  }

  const toCreate = Math.min(remaining, requestedChunk);

  // Mark job as RUNNING
  await Promise.all([
    db.from('scratch_batches').update({ status: 'PROCESSING' } as never).eq('id', batchId),
    db
      .from('generation_jobs')
      .update({
        status: 'RUNNING',
        started_at: new Date().toISOString(),
        last_error: null,
      } as never)
      .eq('batch_id', batchId),
  ]);

  let insertedTotal = 0;
  let attempts = 0;
  const maxAttempts = 5;

  while (insertedTotal < toCreate && attempts < maxAttempts) {
    attempts += 1;
    const needed = toCreate - insertedTotal;
    const rows = Array.from({ length: needed }, () => {
      const rec = generateScratchCodeRecord();
      return {
        batch_id: b.id,
        product_id: b.product_id,
        code_hash: rec.code_hash,
        code_encrypted: rec.code_encrypted,
        code_masked: rec.masked,
        points_snapshot: b.points_per_card,
        status: 'AVAILABLE',
      };
    });

    // Deduplicate against unique code_hash constraint safely
    const { error: insertError } = await db
      .from('scratch_codes')
      .upsert(rows as never, { onConflict: 'code_hash', ignoreDuplicates: true });

    if (insertError) {
      await db
        .from('generation_jobs')
        .update({ last_error: insertError.message } as never)
        .eq('batch_id', batchId);
      console.error('[generate-chunk] insert error:', insertError.message);
      return NextResponse.json(
        { error: 'Database error while generating codes. Safe to resume.' },
        { status: 500 }
      );
    }

    // Re-check actual count
    const { count: currentCount } = await db
      .from('scratch_codes')
      .select('id', { count: 'exact', head: true })
      .eq('batch_id', batchId);

    insertedTotal = (currentCount ?? alreadyGenerated) - alreadyGenerated;
    if ((currentCount ?? 0) >= b.total_quantity) break;
  }

  const finalCount = alreadyGenerated + Math.max(0, insertedTotal);
  const completed = finalCount >= b.total_quantity;

  await Promise.all([
    db
      .from('scratch_batches')
      .update({
        generated_count: finalCount,
        status: completed ? 'COMPLETED' : 'PROCESSING',
      } as never)
      .eq('id', batchId),
    db
      .from('generation_jobs')
      .update({
        generated_quantity: finalCount,
        status: completed ? 'COMPLETED' : 'RUNNING',
        ...(completed ? { completed_at: new Date().toISOString() } : {}),
      } as never)
      .eq('batch_id', batchId),
  ]);

  if (completed) {
    await writeAuditLog({
      actorType: 'ADMIN',
      actorId: auth.admin.userId,
      action: 'BATCH_GENERATION_COMPLETED',
      entityType: 'scratch_batch',
      entityId: b.batch_code,
      metadata: { generated_total: finalCount },
      ipAddress: getClientIp(req),
    });
  }

  return NextResponse.json({
    batch_id: batchId,
    generated_this_chunk: Math.max(0, insertedTotal),
    generated_total: finalCount,
    target_quantity: b.total_quantity,
    remaining: Math.max(0, b.total_quantity - finalCount),
    completed,
  });
}
