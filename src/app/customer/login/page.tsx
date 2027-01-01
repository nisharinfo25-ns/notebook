import { getCompanySettings } from '@/lib/company';
import { CustomerLoginForm } from '@/components/customer/CustomerLoginForm';

export const dynamic = 'force-dynamic';

export default async function CustomerLoginPage() {
  const settings = await getCompanySettings();
  return <CustomerLoginForm companyName={settings.company_name} logoUrl={settings.logo_url} />;
}
