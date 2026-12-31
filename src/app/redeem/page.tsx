import { redirect } from 'next/navigation';
import { getCustomerSession } from '@/lib/session';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { getCompanySettings } from '@/lib/company';
import { RedeemPortal } from '@/components/customer/RedeemPortal';

export const dynamic = 'force-dynamic';

export default async function RedeemPage() {
  const session = await getCustomerSession();
  if (!session) {
    redirect('/claim');
  }

  const db = createSupabaseAdminClient();
  const [{ data: customer }, settings] = await Promise.all([
    db
      .from('customers')
      .select('customer_code, full_name, points_balance, total_claims, is_active')
      .eq('id', session.sub)
      .maybeSingle(),
    getCompanySettings(),
  ]);

  const cust = customer as {
    customer_code: string;
    full_name: string;
    points_balance: number;
    total_claims: number;
    is_active: boolean;
  } | null;

  if (!cust || !cust.is_active) {
    redirect('/claim');
  }

  return (
    <RedeemPortal
      companyName={settings.company_name}
      logoUrl={settings.logo_url}
      customer={cust}
    />
  );
}
