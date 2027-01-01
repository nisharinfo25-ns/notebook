import { getCompanySettings } from '@/lib/company';
import { getCustomerSession, getPendingClaim } from '@/lib/session';
import { maskMobileNumber } from '@/lib/format';
import { ScratchClaimFlow } from '@/components/customer/ScratchClaimFlow';

export const dynamic = 'force-dynamic';

export default async function ClaimPage() {
  const [settings, pendingClaim, session] = await Promise.all([
    getCompanySettings(),
    getPendingClaim(),
    getCustomerSession(),
  ]);

  return (
    <ScratchClaimFlow
      companyName={settings.company_name}
      welcomeMessage={settings.welcome_message}
      logoUrl={settings.logo_url}
      initialPendingMasked={pendingClaim?.codeMasked || null}
      activeMaskedMobile={session ? maskMobileNumber(session.mobile) : null}
    />
  );
}
