import { redirect } from 'next/navigation';
import { getCustomerSession } from '@/lib/session';
import { getCompanySettings } from '@/lib/company';
import { HistoryClient } from '@/components/customer/HistoryClient';

export const dynamic = 'force-dynamic';

export default async function HistoryPage() {
  const session = await getCustomerSession();
  if (!session) {
    redirect('/claim');
  }

  const settings = await getCompanySettings();
  return <HistoryClient companyName={settings.company_name} logoUrl={settings.logo_url} />;
}
