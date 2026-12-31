import { NextResponse } from 'next/server';
import { requireAdminApi } from '@/lib/admin-auth';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { createBatchSchema } from '@/lib/validation';
import { writeAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/format';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(req.url);
  const page = Math.max(1, Number(searchParams.get('page') || 1));
  const pageSize = Math.min(100, Math.max(5, Number(searchParams.get('pageSize') || 20)));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const db = createSupabaseAdminClient();
  const { data, count, error } = await db
    .from('scratch_batches')
    .select(
      '*, products(product_name, product_code, brand_name), generation_jobs(id, status, target_quantity, generated_quantity, chunk_size, last_error)',
      { count: 'exact' }
    )
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error) {
    console.error('[batches GET] error:', error.message);
    return NextResponse.json({ error: 'Failed to load batches.' }, { status: 500 });
  }

  return NextResponse.json({
    batches: data ?? [],
    pagination: {
      page,
      pageSize,
      total: count ?? 0,
      totalPages: Math.max(1, Math.ceil((count ?? 0) / pageSize)),
    },
  });
}

/**
 * Creates a new scratch batch and its resumable generation job.
 * Actual code generation runs via POST /api/admin/batches/[id]/generate-chunk
 * so large batches (10k–100k+) never hit Vercel function timeouts.
 */
export async function POST(req: Request) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  const body = await req.json().catch(() => null);
  const parsed = createBatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid batch parameters.' },
      { status: 400 }
    );
  }

  const db = createSupabaseAdminClient();

  // Confirm product exists
  const { data: product } = await db
    .from('products')
    .select('id, product_name')
    .eq('id', parsed.data.product_id)
    .maybeSingle();

  if (!product) {
    return NextResponse.json({ error: 'Selected product was not found.' }, { status: 404 });
  }

  const { data: batch, error: batchError } = await db
    .from('scratch_batches')
    .insert({
      batch_name: parsed.data.batch_name,
      product_id: parsed.data.product_id,
      points_per_card: parsed.data.points_per_card,
      total_quantity: parsed.data.quantity,
      generated_count: 0,
      redeemed_count: 0,
      manufacturing_ref: parsed.data.manufacturing_ref || null,
      status: 'PENDING',
      created_by: auth.admin.userId,
    } as never)
    .select('*')
    .single();

  if (batchError || !batch) {
    console.error('[batches POST] error:', batchError?.message);
    return NextResponse.json({ error: 'Failed to create batch.' }, { status: 500 });
  }

  const batchRow = batch as { id: string; batch_code: string };

  const { data: job, error: jobError } = await db
    .from('generation_jobs')
    .insert({
      batch_id: batchRow.id,
      target_quantity: parsed.data.quantity,
      generated_quantity: 0,
      chunk_size: Math.min(1000, Math.max(50, parsed.data.chunk_size || 500)),
      status: 'PENDING',
      created_by: auth.admin.userId,
    } as never)
    .select('*')
    .single();

  if (jobError) {
    console.error('[generation_jobs POST] error:', jobError.message);
  }

  await writeAuditLog({
    actorType: 'ADMIN',
    actorId: auth.admin.userId,
    action: 'BATCH_CREATED',
    entityType: 'scratch_batch',
    entityId: batchRow.batch_code,
    metadata: {
      quantity: parsed.data.quantity,
      points_per_card: parsed.data.points_per_card,
      batch_name: parsed.data.batch_name,
    },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ batch, job }, { status: 201 });
}
