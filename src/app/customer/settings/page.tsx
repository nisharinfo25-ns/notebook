import { redirect } from 'next/navigation';
import { getAuthenticatedCustomer } from '@/lib/customer-auth';
import { getCompanySettings } from '@/lib/company';
import { CustomerSettingsClient } from '@/components/customer/CustomerSettingsClient';

export const dynamic = 'force-dynamic';

export default async function CustomerSettingsPage() {
  const customer = await getAuthenticatedCustomer();
  if (!customer) redirect('/');
  const settings = await getCompanySettings();
  return (
    <CustomerSettingsClient
      companyName={settings.company_name}
      logoUrl={settings.logo_url}
      customer={{
        customer_code: customer.customer_code,
        full_name: customer.full_name,
        email: customer.email,
        mobile: customer.mobile,
        city: customer.city,
      }}
    />
  );
}
