import { redirect } from 'next/navigation';
import { getCustomerSession, getPendingMobile } from '@/lib/session';
import { getCompanySettings } from '@/lib/company';
import { RegisterForm } from '@/components/customer/RegisterForm';

export const dynamic = 'force-dynamic';

export default async function RegisterPage() {
  const session = await getCustomerSession();
  if (session) {
    redirect('/redeem');
  }

  const pendingMobile = await getPendingMobile();
  if (!pendingMobile) {
    redirect('/claim');
  }

  const settings = await getCompanySettings();

  return (
    <RegisterForm
      companyName={settings.company_name}
      logoUrl={settings.logo_url}
      mobile={pendingMobile}
    />
  );
}
