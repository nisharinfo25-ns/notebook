import { NextResponse } from 'next/server';
import { requireAdminApi } from '@/lib/admin-auth';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { productSchema } from '@/lib/validation';
import { writeAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/format';

export const runtime = 'nodejs';

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  const body = await req.json().catch(() => null);
  const parsed = productSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid product update.' },
      { status: 400 }
    );
  }

  const updateData: Record<string, unknown> = { ...parsed.data };
  if ('image_url' in updateData && updateData.image_url === '') {
    updateData.image_url = null;
  }

  const db = createSupabaseAdminClient();
  const { data, error } = await db
    .from('products')
    .update(updateData as never)
    .eq('id', params.id)
    .select('*')
    .single();

  if (error || !data) {
    return NextResponse.json({ error: 'Failed to update product.' }, { status: 500 });
  }

  await writeAuditLog({
    actorType: 'ADMIN',
    actorId: auth.admin.userId,
    action: 'PRODUCT_UPDATED',
    entityType: 'product',
    entityId: (data as { product_code?: string }).product_code,
    metadata: updateData,
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ product: data });
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  const db = createSupabaseAdminClient();
  const { error } = await db.from('products').delete().eq('id', params.id);

  if (error) {
    if (error.code === '23503') {
      return NextResponse.json(
        { error: 'Cannot delete a product that already has scratch card batches. Mark it inactive instead.' },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: 'Failed to delete product.' }, { status: 500 });
  }

  await writeAuditLog({
    actorType: 'ADMIN',
    actorId: auth.admin.userId,
    action: 'PRODUCT_DELETED',
    entityType: 'product',
    entityId: params.id,
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ success: true });
}
