import { NextResponse } from 'next/server';
import { requireAdminApi } from '@/lib/admin-auth';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { companySettingsSchema } from '@/lib/validation';
import { writeAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/format';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  const db = createSupabaseAdminClient();
  const { data, error } = await db
    .from('company_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: 'Failed to load settings.' }, { status: 500 });
  }
  return NextResponse.json({ settings: data });
}

export async function PATCH(req: Request) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  const body = await req.json().catch(() => null);
  const parsed = companySettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid settings.' },
      { status: 400 }
    );
  }

  const db = createSupabaseAdminClient();
  const { data, error } = await db
    .from('company_settings')
    .upsert(
      {
        id: 1,
        company_name: parsed.data.company_name,
        tagline: parsed.data.tagline || '',
        welcome_message: parsed.data.welcome_message,
        logo_url: parsed.data.logo_url || null,
        support_email: parsed.data.support_email || null,
        support_phone: parsed.data.support_phone || null,
        primary_color: parsed.data.primary_color,
        production_domain: parsed.data.production_domain || null,
        updated_by: auth.admin.userId,
      } as never,
      { onConflict: 'id' }
    )
    .select('*')
    .single();

  if (error) {
    return NextResponse.json({ error: 'Failed to save settings.' }, { status: 500 });
  }

  await writeAuditLog({
    actorType: 'ADMIN',
    actorId: auth.admin.userId,
    action: 'SETTINGS_UPDATED',
    entityType: 'company_settings',
    entityId: '1',
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ settings: data });
}
