import { redirect } from 'next/navigation';
import { getPendingClaim, getPendingMobile } from '@/lib/session';
import { getCompanySettings } from '@/lib/company';
import { CustomerRegisterForm } from '@/components/customer/CustomerRegisterForm';

export const dynamic = 'force-dynamic';

export default async function CustomerRegisterPage() {
  const [mobile, pendingClaim, settings] = await Promise.all([
    getPendingMobile(),
    getPendingClaim(),
    getCompanySettings(),
  ]);

  if (!mobile) {
    redirect(pendingClaim ? '/claim' : '/customer/login');
  }

  return (
    <CustomerRegisterForm
      companyName={settings.company_name}
      logoUrl={settings.logo_url}
      mobile={mobile}
      pendingMaskedCode={pendingClaim?.codeMasked || null}
    />
  );
}
