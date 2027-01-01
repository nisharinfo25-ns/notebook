import { redirect } from 'next/navigation';
import { getCustomerSession } from '@/lib/session';
import { getCompanySettings } from '@/lib/company';
import { CustomerHistoryClient } from '@/components/customer/CustomerHistoryClient';

export const dynamic = 'force-dynamic';

export default async function CustomerHistoryPage() {
  const session = await getCustomerSession();
  if (!session) redirect('/customer/login');
  const settings = await getCompanySettings();
  return <CustomerHistoryClient companyName={settings.company_name} logoUrl={settings.logo_url} />;
}
