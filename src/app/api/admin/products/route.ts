import { NextResponse } from 'next/server';
import { requireAdminApi } from '@/lib/admin-auth';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { productSchema } from '@/lib/validation';
import { writeAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/format';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(req.url);
  const search = (searchParams.get('search') || '').trim();
  const activeOnly = searchParams.get('activeOnly') === 'true';

  const db = createSupabaseAdminClient();
  let query = db.from('products').select('*').order('created_at', { ascending: false });

  if (activeOnly) {
    query = query.eq('is_active', true);
  }
  if (search) {
    query = query.or(
      `product_name.ilike.%${search}%,brand_name.ilike.%${search}%,product_code.ilike.%${search}%`
    );
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: 'Failed to load products.' }, { status: 500 });
  }
  return NextResponse.json({ products: data ?? [] });
}

export async function POST(req: Request) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  const body = await req.json().catch(() => null);
  const parsed = productSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid product data.' },
      { status: 400 }
    );
  }

  const db = createSupabaseAdminClient();
  const { data, error } = await db
    .from('products')
    .insert({
      ...parsed.data,
      image_url: parsed.data.image_url || null,
    } as never)
    .select('*')
    .single();

  if (error || !data) {
    console.error('[products POST] error:', error?.message);
    return NextResponse.json({ error: 'Failed to create product.' }, { status: 500 });
  }

  await writeAuditLog({
    actorType: 'ADMIN',
    actorId: auth.admin.userId,
    action: 'PRODUCT_CREATED',
    entityType: 'product',
    entityId: (data as { product_code?: string }).product_code,
    metadata: { product_name: parsed.data.product_name, reward_points: parsed.data.reward_points },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ product: data }, { status: 201 });
}
