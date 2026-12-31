'use client';

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Loader2, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { formatIndianMobileDisplay } from '@/lib/validation';

interface RegisterFormProps {
  companyName: string;
  logoUrl: string | null;
  mobile: string;
}

export function RegisterForm({ companyName, logoUrl, mobile }: RegisterFormProps) {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;

    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (city.trim().length < 2) {
      setError('Please enter your city.');
      return;
    }
    if (!consent) {
      setError('Please accept the privacy notice to continue.');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      const res = await fetch('/api/customer/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: fullName.trim(),
          email: email.trim().toLowerCase(),
          city: city.trim(),
          consent_accepted: consent,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (res.status === 401) {
          router.push('/claim');
          return;
        }
        setError(data.error || 'Could not complete registration. Please try again.');
        setSubmitting(false);
        return;
      }

      router.push(data.redirectTo || '/redeem');
      router.refresh();
    } catch {
      setError('Network error. Please check your connection and try again.');
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-8">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <BrandLogo companyName={companyName} logoUrl={logoUrl} size="sm" />
          <div>
            <h1 className="text-lg font-bold text-slate-900">Complete Registration</h1>
            <p className="text-xs text-slate-500">{companyName} Rewards</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor="mobile" className="mb-1 block text-sm font-medium text-slate-700">
              Mobile Number
            </label>
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
              <span className="text-sm font-semibold tracking-wide text-slate-800">
                {formatIndianMobileDisplay(mobile)}
              </span>
              <Link
                href="/claim"
                onClick={async (e) => {
                  e.preventDefault();
                  await fetch('/api/customer/logout', { method: 'POST' });
                  router.push('/claim');
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Change
              </Link>
            </div>
          </div>

          <div>
            <label htmlFor="fullName" className="mb-1 block text-sm font-medium text-slate-700">
              Full Name <span className="text-red-500">*</span>
            </label>
            <input
              id="fullName"
              type="text"
              autoComplete="name"
              placeholder="Enter your full name"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                if (error) setError('');
              }}
              disabled={submitting}
              required
              className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15 disabled:opacity-60"
            />
          </div>

          <div>
            <label htmlFor="email" className="mb-1 block text-sm font-medium text-slate-700">
              Email Address <span className="text-red-500">*</span>
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError('');
              }}
              disabled={submitting}
              required
              className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15 disabled:opacity-60"
            />
          </div>

          <div>
            <label htmlFor="city" className="mb-1 block text-sm font-medium text-slate-700">
              City <span className="text-red-500">*</span>
            </label>
            <input
              id="city"
              type="text"
              autoComplete="address-level2"
              placeholder="Enter your city"
              value={city}
              onChange={(e) => {
                setCity(e.target.value);
                if (error) setError('');
              }}
              disabled={submitting}
              required
              className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15 disabled:opacity-60"
            />
          </div>

          <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3.5">
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => {
                  setConsent(e.target.checked);
                  if (error) setError('');
                }}
                disabled={submitting}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-700"
              />
              <span className="text-xs leading-relaxed text-slate-700">
                I agree to share my name, email, mobile number, and city solely for managing my loyalty reward points. My details will never be shared publicly.
              </span>
            </label>
          </div>

          {error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-3.5 text-base font-semibold text-white shadow-sm transition hover:bg-emerald-900 focus:outline-none focus:ring-2 focus:ring-emerald-700 focus:ring-offset-2 disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>Creating Account...</span>
              </>
            ) : (
              <>
                <span>Register &amp; Continue</span>
                <ArrowRight className="h-5 w-5" />
              </>
            )}
          </button>
        </form>

        <div className="mt-5 flex items-center justify-center gap-1.5 text-xs text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
          <span>Safe &amp; secure customer loyalty enrollment</span>
        </div>
      </div>
    </main>
  );
}
