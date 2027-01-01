import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getAuthenticatedCustomer } from '@/lib/customer-auth';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { profileUpdateSchema } from '@/lib/validation';

export const runtime = 'nodejs';

export async function PATCH(req: Request) {
  const customer = await getAuthenticatedCustomer();
  if (!customer) {
    return NextResponse.json({ error: 'Unauthorized. Please log in.' }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = profileUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid profile data.' },
      { status: 400 }
    );
  }

  const adminDb = createSupabaseAdminClient();
  const { data, error } = await adminDb
    .from('customers')
    .update({
      full_name: parsed.data.full_name,
      city: parsed.data.city,
    } as never)
    .eq('id', customer.id)
    .select('customer_code, full_name, email, mobile, city')
    .single();

  if (error) {
    return NextResponse.json({ error: 'Failed to update profile.' }, { status: 500 });
  }

  return NextResponse.json({ customer: data });
}

export async function POST(req: Request) {
  // Change password for authenticated customer
  const customer = await getAuthenticatedCustomer();
  if (!customer) {
    return NextResponse.json({ error: 'Unauthorized. Please log in.' }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const newPassword = typeof body?.new_password === 'string' ? body.new_password : '';
  const confirmPassword = typeof body?.confirm_password === 'string' ? body.confirm_password : '';

  if (newPassword.length < 8) {
    return NextResponse.json(
      { error: 'New password must be at least 8 characters.' },
      { status: 400 }
    );
  }
  if (newPassword !== confirmPassword) {
    return NextResponse.json({ error: 'Passwords do not match.' }, { status: 400 });
  }

  const supabase = createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ password: newPassword });

  if (error) {
    return NextResponse.json({ error: error.message || 'Failed to update password.' }, { status: 400 });
  }

  return NextResponse.json({ success: true });
}
