import { redirect } from 'next/navigation';
import Link from 'next/link';
import {
  Award,
  History,
  Mail,
  MapPin,
  Phone,
  PlusCircle,
  Settings,
  Ticket,
  User,
} from 'lucide-react';
import { getAuthenticatedCustomer } from '@/lib/customer-auth';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { getCompanySettings } from '@/lib/company';
import { BrandLogo } from '@/components/BrandLogo';
import { formatISTDateTime, formatNumber } from '@/lib/format';
import { LogoutButton } from '@/components/customer/LogoutButton';

export const dynamic = 'force-dynamic';

export default async function CustomerDashboardPage() {
  const customer = await getAuthenticatedCustomer();
  if (!customer) {
    redirect('/');
  }

  const db = createSupabaseAdminClient();
  const [{ data: recentTx }, settings] = await Promise.all([
    db
      .from('points_transactions')
      .select('id, transaction_code, masked_code, points_credited, balance_after, created_at, products(product_name)')
      .eq('customer_id', customer.id)
      .order('created_at', { ascending: false })
      .limit(10),
    getCompanySettings(),
  ]);

  const txs = (recentTx ?? []) as Array<{
    id: string;
    transaction_code: string;
    masked_code: string;
    points_credited: number;
    balance_after: number;
    created_at: string;
    products: { product_name: string } | null;
  }>;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <BrandLogo companyName={settings.company_name} logoUrl={settings.logo_url} size="sm" />
            <div className="leading-tight">
              <p className="text-sm font-bold text-slate-900">{settings.company_name}</p>
              <p className="text-xs text-slate-500">Customer ID: {customer.customer_code}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/customer/settings"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Settings className="h-4 w-4 text-emerald-700" />
              <span className="hidden sm:inline">Profile &amp; Password</span>
            </Link>
            <LogoutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-5 px-4 py-6">
        {/* Points + Profile Overview */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <section className="rounded-2xl bg-emerald-800 p-6 text-white shadow-sm">
            <p className="text-xs font-medium uppercase tracking-wider text-emerald-200">
              Total Available Points
            </p>
            <div className="mt-2 flex items-end justify-between">
              <p className="text-4xl font-bold tracking-tight tabular-nums">
                {formatNumber(customer.points_balance)}
              </p>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-amber-300">
                <Award className="h-6 w-6" />
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-emerald-700/70 pt-3 text-xs text-emerald-100">
              <span>Cards Claimed: {formatNumber(customer.total_claims)}</span>
              <span className="font-medium text-amber-300">No Expiry</span>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:col-span-2">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-mono text-xs font-semibold text-emerald-800">
                  {customer.customer_code}
                </p>
                <h1 className="mt-0.5 text-xl font-bold text-slate-900">{customer.full_name}</h1>
              </div>
              <Link
                href="/customer/settings"
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Edit Profile
              </Link>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 text-xs text-slate-600 sm:grid-cols-3">
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-emerald-700 flex-shrink-0" />
                <span className="font-mono font-medium text-slate-800">{customer.mobile}</span>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-emerald-700 flex-shrink-0" />
                <span className="truncate font-medium text-slate-800">{customer.email}</span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-emerald-700 flex-shrink-0" />
                <span className="font-medium text-slate-800">{customer.city}</span>
              </div>
            </div>
          </section>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Link
            href="/claim"
            className="flex items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-900"
          >
            <PlusCircle className="h-4 w-4" />
            Claim Another Code
          </Link>
          <Link
            href="/customer/history"
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <History className="h-4 w-4 text-emerald-700" />
            Complete Points History
          </Link>
          <Link
            href="/customer/settings"
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <User className="h-4 w-4 text-emerald-700" />
            Profile &amp; Password
          </Link>
        </div>

        {/* Recent Points Transactions */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <h2 className="text-sm font-bold text-slate-900">Recent Points History</h2>
            <Link href="/customer/history" className="text-xs font-medium text-emerald-800 hover:underline">
              View All
            </Link>
          </div>
          {txs.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <Ticket className="mx-auto h-9 w-9 text-slate-300" />
              <p className="mt-2 text-sm text-slate-600">No scratch cards claimed yet.</p>
              <Link
                href="/claim"
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
              >
                Claim First Code
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Reference</th>
                    <th className="px-5 py-3">Product</th>
                    <th className="px-5 py-3">Code</th>
                    <th className="px-5 py-3 text-right">Earned</th>
                    <th className="px-5 py-3 text-right">Balance</th>
                    <th className="px-5 py-3">Date &amp; Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {txs.map((tx) => (
                    <tr key={tx.id}>
                      <td className="px-5 py-3 font-mono text-xs text-slate-700">{tx.transaction_code}</td>
                      <td className="px-5 py-3 text-xs font-medium text-slate-900">
                        {tx.products?.product_name || 'Notebook'}
                      </td>
                      <td className="px-5 py-3 font-mono text-xs text-slate-600">{tx.masked_code}</td>
                      <td className="px-5 py-3 text-right text-xs font-bold text-emerald-700 tabular-nums">
                        +{formatNumber(tx.points_credited)}
                      </td>
                      <td className="px-5 py-3 text-right text-xs font-semibold text-slate-900 tabular-nums">
                        {formatNumber(tx.balance_after)}
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-500 whitespace-nowrap">
                        {formatISTDateTime(tx.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
