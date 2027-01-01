'use client';

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { formatIndianMobileDisplay } from '@/lib/validation';

interface CustomerRegisterFormProps {
  companyName: string;
  logoUrl: string | null;
  mobile: string;
  pendingMaskedCode: string | null;
}

export function CustomerRegisterForm({
  companyName,
  logoUrl,
  mobile,
  pendingMaskedCode,
}: CustomerRegisterFormProps) {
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

    if (fullName.trim().length < 2) return setError('Please enter your full name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('Please enter a valid email address.');
    if (city.trim().length < 2) return setError('Please enter your city.');
    if (!consent) return setError('Please accept the privacy notice to continue.');

    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/customer/register-claim', {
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
          router.push(pendingMaskedCode ? '/claim' : '/customer/login');
          return;
        }
        setError(data.error || 'Could not complete registration. Please try again.');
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
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-8">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-5 flex items-center gap-3">
          <BrandLogo companyName={companyName} logoUrl={logoUrl} size="sm" />
          <div>
            <h1 className="text-lg font-bold text-slate-900">Create Loyalty Account</h1>
            <p className="text-xs text-slate-500">{companyName}</p>
          </div>
        </div>

        {pendingMaskedCode && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-700 flex-shrink-0" />
            <span>
              Pending scratch card: <strong className="font-mono">{pendingMaskedCode}</strong>
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Mobile Number</label>
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <span className="text-sm font-semibold text-slate-800">
                {formatIndianMobileDisplay(mobile)}
              </span>
              <Link
                href={pendingMaskedCode ? '/claim' : '/customer/login'}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Change
              </Link>
            </div>
          </div>

          <div>
            <label htmlFor="fullName" className="mb-1 block text-xs font-medium text-slate-700">
              Full Name <span className="text-red-500">*</span>
            </label>
            <input
              id="fullName"
              required
              placeholder="Enter your full name"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                if (error) setError('');
              }}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="email" className="mb-1 block text-xs font-medium text-slate-700">
              Email Address <span className="text-red-500">*</span>
            </label>
            <input
              id="email"
              type="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError('');
              }}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="city" className="mb-1 block text-xs font-medium text-slate-700">
              City <span className="text-red-500">*</span>
            </label>
            <input
              id="city"
              required
              placeholder="Enter your city"
              value={city}
              onChange={(e) => {
                setCity(e.target.value);
                if (error) setError('');
              }}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-emerald-100 bg-emerald-50/60 p-3">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-700"
            />
            <span className="text-xs leading-relaxed text-slate-700">
              I agree to share these details solely for my loyalty rewards account. My personal details are never displayed publicly.
            </span>
          </label>

          {error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Processing...</span>
              </>
            ) : (
              <>
                <span>{pendingMaskedCode ? 'Register & Claim' : 'Register & Continue'}</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-5 flex items-center justify-center gap-1.5 text-xs text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
          <span>Secure reward enrollment</span>
        </div>
      </div>
    </main>
  );
}
