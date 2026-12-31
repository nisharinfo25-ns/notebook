import { redirect } from 'next/navigation';
import { getAdminContext } from '@/lib/admin-auth';
import { getCompanySettings } from '@/lib/company';
import { AdminShell } from '@/components/admin/AdminShell';

export const dynamic = 'force-dynamic';

export default async function ProtectedAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await getAdminContext();
  if (!admin) {
    redirect('/admin/login');
  }

  const settings = await getCompanySettings();

  return (
    <AdminShell
      companyName={settings.company_name}
      logoUrl={settings.logo_url}
      adminName={admin.fullName}
      adminEmail={admin.email}
    >
      {children}
    </AdminShell>
  );
}
