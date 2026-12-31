'use client';

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Loader2, Phone } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';

interface ClaimFormProps {
  companyName: string;
  welcomeMessage: string;
  logoUrl: string | null;
}

export function ClaimForm({ companyName, welcomeMessage, logoUrl }: ClaimFormProps) {
  const router = useRouter();
  const [mobile, setMobile] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function handleMobileChange(value: string) {
    // Allow digits only, max 10 digits
    const digits = value.replace(/\D/g, '').slice(0, 10);
    setMobile(digits);
    if (error) setError('');
  }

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
      const res = await fetch('/api/customer/check-mobile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data.error || 'Unable to verify mobile number. Please try again.');
        setSubmitting(false);
        return;
      }

      router.push(data.redirectTo || '/redeem');
      router.refresh();
    } catch {
      setError('Network error. Please check your internet connection and try again.');
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-white px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <BrandLogo companyName={companyName} logoUrl={logoUrl} size="lg" />
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
            {companyName}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            {welcomeMessage}
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label
              htmlFor="mobile"
              className="mb-1.5 block text-sm font-medium text-slate-800"
            >
              Mobile Number
            </label>
            <div className="relative flex items-center rounded-xl border border-slate-300 bg-white transition focus-within:border-emerald-700 focus-within:ring-2 focus-within:ring-emerald-700/15">
              <div className="flex items-center gap-1.5 border-r border-slate-200 px-3.5 py-3.5 text-sm font-semibold text-slate-700 select-none">
                <Phone className="h-4 w-4 text-emerald-700" />
                <span>+91</span>
              </div>
              <input
                id="mobile"
                name="mobile"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                maxLength={10}
                placeholder="Enter 10-digit number"
                value={mobile}
                onChange={(e) => handleMobileChange(e.target.value)}
                disabled={submitting}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'mobile-error' : undefined}
                className="w-full rounded-r-xl bg-transparent px-3.5 py-3.5 text-base font-medium tracking-wider text-slate-900 placeholder:text-slate-400 placeholder:font-normal placeholder:tracking-normal focus:outline-none disabled:opacity-60"
                autoFocus
              />
            </div>
            {error && (
              <p id="mobile-error" role="alert" className="mt-2 text-sm text-red-600">
                {error}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || mobile.length !== 10}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-3.5 text-base font-semibold text-white shadow-sm transition hover:bg-emerald-900 focus:outline-none focus:ring-2 focus:ring-emerald-700 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-emerald-800/50"
          >
            {submitting ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>Please wait...</span>
              </>
            ) : (
              <>
                <span>Continue</span>
                <ArrowRight className="h-5 w-5" />
              </>
            )}
          </button>
        </form>

        <div className="mt-8 h-px w-full bg-slate-100" />
        <p className="mt-4 text-center text-xs text-slate-400">
          Your reward points never expire.
        </p>
      </div>
    </main>
  );
}
