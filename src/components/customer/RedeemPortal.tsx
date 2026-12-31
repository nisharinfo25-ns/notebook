'use client';

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Award,
  CheckCircle2,
  History,
  Loader2,
  LogOut,
  PlusCircle,
  Sparkles,
  Ticket,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { formatNumber } from '@/lib/format';

interface RedeemResult {
  transaction_id: string;
  product_name: string;
  masked_code: string;
  points_earned: number;
  previous_balance: number;
  total_balance: number;
}

interface RedeemPortalProps {
  companyName: string;
  logoUrl: string | null;
  customer: {
    customer_code: string;
    full_name: string;
    points_balance: number;
    total_claims: number;
  };
}

export function RedeemPortal({ companyName, logoUrl, customer }: RedeemPortalProps) {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [balance, setBalance] = useState(customer.points_balance);
  const [claims, setClaims] = useState(customer.total_claims);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successData, setSuccessData] = useState<RedeemResult | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  function formatInput(raw: string): string {
    const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
    const parts: string[] = [];
    for (let i = 0; i < clean.length; i += 4) {
      parts.push(clean.slice(i, i + 4));
    }
    return parts.join('-');
  }

  function handleCodeChange(val: string) {
    setCode(formatInput(val));
    if (error) setError('');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;

    const clean = code.replace(/[^A-Z0-9]/g, '');
    if (clean.length !== 12) {
      setError('Invalid scratch code. Please enter all 12 characters from your card.');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      const res = await fetch('/api/customer/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: clean }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.status === 401) {
        router.push('/claim');
        return;
      }

      if (!res.ok || !data.success) {
        setError(data.error || 'Unable to redeem scratch code. Please try again.');
        setSubmitting(false);
        return;
      }

      setBalance(data.total_balance);
      setClaims((prev) => prev + 1);
      setSuccessData({
        transaction_id: data.transaction_id,
        product_name: data.product_name,
        masked_code: data.masked_code,
        points_earned: data.points_earned,
        previous_balance: data.previous_balance,
        total_balance: data.total_balance,
      });
      setCode('');
      setSubmitting(false);
    } catch {
      setError('Network error. Your points were not affected. Please check your connection and try again.');
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch('/api/customer/logout', { method: 'POST' });
    } finally {
      router.push('/claim');
      router.refresh();
    }
  }

  const firstName = customer.full_name.trim().split(/\s+/)[0] || customer.full_name;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <BrandLogo companyName={companyName} logoUrl={logoUrl} size="sm" />
            <div className="leading-tight">
              <p className="text-sm font-bold text-slate-900">{companyName}</p>
              <p className="text-xs text-slate-500">ID: {customer.customer_code}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/history"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            >
              <History className="h-4 w-4 text-emerald-700" />
              <span className="hidden sm:inline">Points History</span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-60"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-lg px-4 py-8">
        {/* Welcome + Balance Card */}
        <div className="mb-6 rounded-2xl bg-emerald-800 p-6 text-white shadow-sm">
          <p className="text-sm font-medium text-emerald-100">
            Welcome, {customer.full_name}
          </p>
          <div className="mt-3 flex items-end justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider text-emerald-200">
                Available Reward Points
              </p>
              <p className="mt-1 text-4xl font-bold tracking-tight tabular-nums">
                {formatNumber(balance)}
              </p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/10 text-amber-300">
              <Award className="h-7 w-7" />
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-emerald-700/70 pt-3 text-xs text-emerald-100">
            <span>Successful Claims: {formatNumber(claims)}</span>
            <span className="text-amber-300 font-medium">Never Expires</span>
          </div>
        </div>

        {/* Success Confirmation View */}
        {successData ? (
          <section className="animate-pop-in rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex flex-col items-center text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-9 w-9" />
              </div>
              <h2 className="mt-4 text-2xl font-bold text-slate-900">
                Congratulations, {firstName}!
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Points credited for {successData.product_name}
              </p>
            </div>

            <div className="mt-6 space-y-2.5 rounded-xl border border-slate-100 bg-slate-50 p-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Points Earned</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 font-bold text-amber-800">
                  <Sparkles className="h-3.5 w-3.5" />+{formatNumber(successData.points_earned)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Previous Balance</span>
                <span className="font-medium text-slate-800 tabular-nums">
                  {formatNumber(successData.previous_balance)}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-slate-200 pt-2.5 text-base">
                <span className="font-semibold text-slate-900">Total Available Points</span>
                <span className="font-bold text-emerald-800 tabular-nums">
                  {formatNumber(successData.total_balance)}
                </span>
              </div>
            </div>

            <div className="mt-3 text-center text-xs text-slate-400">
              Ref: {successData.transaction_id} • Code: {successData.masked_code}
            </div>

            <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setSuccessData(null)}
                className="flex items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-900"
              >
                <PlusCircle className="h-4 w-4" />
                Claim Another Code
              </button>
              <Link
                href="/history"
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <History className="h-4 w-4" />
                View Points History
              </Link>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="mt-3 w-full rounded-xl py-2.5 text-sm font-medium text-slate-500 transition hover:bg-slate-50 hover:text-slate-800"
            >
              Done
            </button>
          </section>
        ) : (
          /* Scratch Code Entry Card */
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="mb-5 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800">
                <Ticket className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-slate-900">Enter Scratch Code</h1>
                <p className="text-xs text-slate-500">
                  Scratch the silver sticker on your notebook and enter the 12-character code.
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <label htmlFor="scratchCode" className="sr-only">
                  Scratch Code
                </label>
                <input
                  id="scratchCode"
                  name="scratchCode"
                  type="text"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="XXXX-XXXX-XXXX"
                  value={code}
                  onChange={(e) => handleCodeChange(e.target.value)}
                  disabled={submitting}
                  autoFocus
                  className="w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-4 py-4 text-center font-mono text-xl font-bold tracking-[0.18em] text-slate-900 uppercase placeholder:text-slate-300 placeholder:tracking-[0.18em] focus:border-emerald-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700/15 disabled:opacity-60"
                />
                {error && (
                  <div
                    role="alert"
                    className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700"
                  >
                    {error}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting || code.replace(/[^A-Z0-9]/g, '').length < 12}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-3.5 text-base font-semibold text-white shadow-sm transition hover:bg-emerald-900 focus:outline-none focus:ring-2 focus:ring-emerald-700 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-emerald-800/50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>Validating Code...</span>
                  </>
                ) : (
                  <span>Claim Points</span>
                )}
              </button>
            </form>

            <div className="mt-6 flex items-center justify-center gap-4 border-t border-slate-100 pt-4 text-xs text-slate-500">
              <Link href="/history" className="font-medium text-emerald-700 hover:underline">
                View Points History
              </Link>
              <span aria-hidden="true">•</span>
              <button type="button" onClick={handleLogout} className="hover:text-slate-800">
                Logout
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
