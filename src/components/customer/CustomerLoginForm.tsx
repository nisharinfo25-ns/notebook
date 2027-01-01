'use client';

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Loader2, Phone } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';

export function CustomerLoginForm({
  companyName,
  logoUrl,
}: {
  companyName: string;
  logoUrl: string | null;
}) {
  const router = useRouter();
  const [mobile, setMobile] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;

    if (mobile.length !== 10 || !/^[6-9]\d{9}$/.test(mobile)) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/customer/submit-mobile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Unable to sign in. Please try again.');
        setSubmitting(false);
        return;
      }
      router.push(data.redirectTo || '/customer/dashboard');
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <BrandLogo companyName={companyName} logoUrl={logoUrl} size="md" />
          <h1 className="mt-3 text-xl font-bold text-slate-900">Customer Login</h1>
          <p className="mt-1 text-xs text-slate-500">
            Enter your registered mobile number to view your reward points.
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor="mobile" className="mb-1.5 block text-sm font-medium text-slate-800">
              Mobile Number
            </label>
            <div className="flex items-center rounded-xl border border-slate-300 bg-white focus-within:border-emerald-700 focus-within:ring-2 focus-within:ring-emerald-700/15">
              <div className="flex items-center gap-1.5 border-r border-slate-200 px-3.5 py-3 text-sm font-semibold text-slate-700 select-none">
                <Phone className="h-4 w-4 text-emerald-700" />
                <span>+91</span>
              </div>
              <input
                id="mobile"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                placeholder="10-digit mobile number"
                value={mobile}
                onChange={(e) => {
                  setMobile(e.target.value.replace(/\D/g, '').slice(0, 10));
                  if (error) setError('');
                }}
                disabled={submitting}
                autoFocus
                className="w-full rounded-r-xl bg-transparent px-3.5 py-3 text-base font-medium tracking-wider text-slate-900 focus:outline-none"
              />
            </div>
            {error && <p className="mt-2 text-xs font-medium text-red-600">{error}</p>}
          </div>

          <button
            type="submit"
            disabled={submitting || mobile.length !== 10}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            <span>Continue</span>
            {!submitting && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        <div className="mt-5 text-center">
          <Link
            href="/claim"
            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Scratch Code Entry
          </Link>
        </div>
      </div>
    </main>
  );
}
