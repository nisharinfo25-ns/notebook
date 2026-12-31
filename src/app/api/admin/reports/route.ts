import { NextResponse } from 'next/server';
import { requireAdminApi } from '@/lib/admin-auth';
import { createSupabaseAdminClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(req.url);
  const type = searchParams.get('type') || 'summary';
  const db = createSupabaseAdminClient();

  if (type === 'print_logs') {
    const { data, error } = await db
      .from('print_logs')
      .select('*, scratch_batches(batch_code, batch_name)')
      .order('printed_at', { ascending: false })
      .limit(100);
    if (error) return NextResponse.json({ error: 'Failed to load print logs.' }, { status: 500 });
    return NextResponse.json({ logs: data ?? [] });
  }

  if (type === 'audit_logs') {
    const { data, error } = await db
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) return NextResponse.json({ error: 'Failed to load audit logs.' }, { status: 500 });
    return NextResponse.json({ logs: data ?? [] });
  }

  const [{ data: batches }, { data: products }] = await Promise.all([
    db
      .from('scratch_batches')
      .select('batch_code, batch_name, points_per_card, total_quantity, generated_count, redeemed_count, status, created_at, products(product_name)')
      .order('created_at', { ascending: false })
      .limit(200),
    db
      .from('products')
      .select('product_code, product_name, brand_name, pages, notebook_size, ruling_type, mrp, reward_points, is_active')
      .order('product_name', { ascending: true }),
  ]);

  return NextResponse.json({
    batches: batches ?? [],
    products: products ?? [],
  });
}

export async function POST(req: Request) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  const body = await req.json().catch(() => ({}));
  const format = ['QR_PNG', 'QR_SVG', 'QR_PDF'].includes(body?.format) ? body.format : 'QR_PNG';

  const db = createSupabaseAdminClient();
  await db.from('print_logs').insert({
    batch_id: null,
    export_format: format,
    quantity: 1,
    options: { url: body?.url || '' },
    is_reprint: true,
    printed_by: auth.admin.userId,
  } as never);

  return NextResponse.json({ success: true });
}
