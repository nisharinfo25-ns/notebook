import { getCompanySettings } from '@/lib/company';
import { getPendingClaim } from '@/lib/session';
import { ScratchClaimFlow } from '@/components/customer/ScratchClaimFlow';

export const dynamic = 'force-dynamic';

export default async function ClaimPage() {
  const [settings, pendingClaim] = await Promise.all([
    getCompanySettings(),
    getPendingClaim(),
  ]);

  return (
    <ScratchClaimFlow
      companyName={settings.company_name}
      welcomeMessage={settings.welcome_message}
      logoUrl={settings.logo_url}
      initialPendingMasked={pendingClaim?.codeMasked || null}
    />
  );
}
