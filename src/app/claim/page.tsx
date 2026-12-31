import { redirect } from 'next/navigation';
import { getCustomerSession } from '@/lib/session';
import { getCompanySettings } from '@/lib/company';
import { ClaimForm } from '@/components/customer/ClaimForm';

export const dynamic = 'force-dynamic';

export default async function ClaimPage() {
  // If a valid customer session already exists, go straight to scratch code entry
  const session = await getCustomerSession();
  if (session) {
    redirect('/redeem');
  }

  const settings = await getCompanySettings();

  return (
    <ClaimForm
      companyName={settings.company_name}
      welcomeMessage={settings.welcome_message}
      logoUrl={settings.logo_url}
    />
  );
}
