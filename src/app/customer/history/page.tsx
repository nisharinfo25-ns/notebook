import { redirect } from 'next/navigation';
import { getAuthenticatedCustomer } from '@/lib/customer-auth';
import { getCompanySettings } from '@/lib/company';
import { CustomerHistoryClient } from '@/components/customer/CustomerHistoryClient';

export const dynamic = 'force-dynamic';

export default async function CustomerHistoryPage() {
  const customer = await getAuthenticatedCustomer();
  if (!customer) redirect('/');
  const settings = await getCompanySettings();
  return <CustomerHistoryClient companyName={settings.company_name} logoUrl={settings.logo_url} />;
}
