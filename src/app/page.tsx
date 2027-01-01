import { redirect } from 'next/navigation';
import { getAdminContext } from '@/lib/admin-auth';
import { getAuthenticatedCustomer } from '@/lib/customer-auth';
import { getCompanySettings } from '@/lib/company';
import { CommonLoginForm } from '@/components/auth/CommonLoginForm';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [admin, customer] = await Promise.all([
    getAdminContext(),
    getAuthenticatedCustomer(),
  ]);

  if (admin) {
    redirect('/admin/dashboard');
  }
  if (customer) {
    redirect('/customer/dashboard');
  }

  const settings = await getCompanySettings();

  return (
    <CommonLoginForm
      companyName={settings.company_name}
      tagline={settings.tagline}
      logoUrl={settings.logo_url}
    />
  );
}
