import { redirect } from 'next/navigation';
import Link from 'next/link';
import { Award, CheckCircle2, History, PlusCircle, Sparkles, Ticket } from 'lucide-react';
import { getCustomerSession, getLastClaim } from '@/lib/session';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { getCompanySettings } from '@/lib/company';
import { BrandLogo } from '@/components/BrandLogo';
import { formatISTDateTime, formatNumber, maskCustomerCode, maskMobileNumber } from '@/lib/format';
import { LogoutButton } from '@/components/customer/LogoutButton';

export const dynamic = 'force-dynamic';

export default async function CustomerDashboardPage() {
  const session = await getCustomerSession();
  if (!session) {
    redirect('/customer/login');
  }

  const db = createSupabaseAdminClient();
  const [{ data: customer }, { data: recentTx }, lastClaim, settings] = await Promise.all([
    db
      .from('customers')
      .select('customer_code, mobile, points_balance, total_points_earned, total_claims, is_active')
      .eq('id', session.sub)
      .maybeSingle(),
    db
      .from('points_transactions')
      .select('id, transaction_code, masked_code, points_credited, balance_after, created_at, products(product_name)')
      .eq('customer_id', session.sub)
      .order('created_at', { ascending: false })
      .limit(5),
    getLastClaim(),
    getCompanySettings(),
  ]);

  const c = customer as {
    customer_code: string;
    mobile: string;
    points_balance: number;
    total_points_earned: number;
    total_claims: number;
    is_active: boolean;
  } | null;

  if (!c || !c.is_active) {
    redirect('/customer/login');
  }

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
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <BrandLogo companyName={settings.company_name} logoUrl={settings.logo_url} size="sm" />
            <div className="leading-tight">
              <p className="text-sm font-bold text-slate-900">{settings.company_name}</p>
              <p className="text-xs text-slate-500">
                {maskCustomerCode(c.customer_code)} • {maskMobileNumber(c.mobile)}
              </p>
            </div>
          </div>
          <LogoutButton />
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-5 px-4 py-6">
        {/* Congratulations Banner when returning from a claim */}
        {lastClaim && (
          <section className="animate-pop-in rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-col items-center text-center sm:flex-row sm:text-left sm:gap-4">
              <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <div className="mt-3 sm:mt-0">
                <h2 className="text-xl font-bold text-slate-900">Congratulations!</h2>
                <p className="text-xs text-slate-600">{settings.success_message}</p>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center text-xs sm:text-sm">
              <div>
                <p className="text-slate-500">Points Earned</p>
                <p className="mt-0.5 inline-flex items-center gap-1 font-bold text-amber-700">
                  <Sparkles className="h-3.5 w-3.5" />+{formatNumber(lastClaim.points_earned)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Previous</p>
                <p className="mt-0.5 font-semibold text-slate-800 tabular-nums">
                  {formatNumber(lastClaim.previous_balance)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Total Balance</p>
                <p className="mt-0.5 font-bold text-emerald-800 tabular-nums">
                  {formatNumber(lastClaim.total_balance)}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Main Points Card */}
        <section className="rounded-2xl bg-emerald-800 p-6 text-white shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wider text-emerald-200">
            Total Available Reward Points
          </p>
          <div className="mt-2 flex items-end justify-between">
            <p className="text-4xl font-bold tracking-tight tabular-nums">
              {formatNumber(c.points_balance)}
            </p>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/10 text-amber-300">
              <Award className="h-7 w-7" />
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-700/70 pt-3 text-xs text-emerald-100">
            <span>Scratch Cards Claimed: {formatNumber(c.total_claims)}</span>
            <span className="font-medium text-amber-300">Points Never Expire</span>
          </div>
        </section>

        {/* Action Buttons */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Link
            href="/claim"
            className="flex items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-900"
          >
            <PlusCircle className="h-4 w-4" />
            Claim Another Code
          </Link>
          <Link
            href="/customer/history"
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <History className="h-4 w-4 text-emerald-700" />
            View Full History
          </Link>
        </div>

        {/* Recent Transactions */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <h3 className="text-sm font-bold text-slate-900">Recent Points Transactions</h3>
            <Link href="/customer/history" className="text-xs font-medium text-emerald-800 hover:underline">
              See All
            </Link>
          </div>
          {txs.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <Ticket className="mx-auto h-9 w-9 text-slate-300" />
              <p className="mt-2 text-sm text-slate-600">No claims yet.</p>
              <p className="text-xs text-slate-400">Scratch a notebook sticker and claim your first reward!</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {txs.map((tx) => (
                <div key={tx.id} className="flex items-center justify-between px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {tx.products?.product_name || 'Notebook'}
                    </p>
                    <p className="text-xs text-slate-500">
                      <span className="font-mono">{tx.masked_code}</span> • {formatISTDateTime(tx.created_at)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-emerald-700 tabular-nums">
                      +{formatNumber(tx.points_credited)}
                    </p>
                    <p className="text-[11px] text-slate-400 tabular-nums">
                      Bal: {formatNumber(tx.balance_after)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
