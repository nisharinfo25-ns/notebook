'use client';

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Phone,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';

interface ScratchClaimFlowProps {
  companyName: string;
  welcomeMessage: string;
  logoUrl: string | null;
  initialPendingMasked?: string | null;
  activeMaskedMobile?: string | null;
}

export function ScratchClaimFlow({
  companyName,
  welcomeMessage,
  logoUrl,
  initialPendingMasked,
  activeMaskedMobile,
}: ScratchClaimFlowProps) {
  const router = useRouter();
  const [step, setStep] = useState<'CODE' | 'MOBILE'>(initialPendingMasked ? 'MOBILE' : 'CODE');
  const [code, setCode] = useState('');
  const [pendingMasked, setPendingMasked] = useState<string>(initialPendingMasked || '');
  const [mobile, setMobile] = useState('');
  const [useDifferentMobile, setUseDifferentMobile] = useState(!activeMaskedMobile);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function formatScratchInput(raw: string): string {
    const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
    const parts: string[] = [];
    for (let i = 0; i < clean.length; i += 4) parts.push(clean.slice(i, i + 4));
    return parts.join('-');
  }

  async function handleValidateCode(e: FormEvent) {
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
      const res = await fetch('/api/customer/validate-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: clean }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.valid) {
        setError(data.error || 'Invalid scratch code. Please check and try again.');
        setSubmitting(false);
        return;
      }
      setPendingMasked(data.masked_code || '');
      setStep('MOBILE');
      setSubmitting(false);
    } catch {
      setError('Network error. Please check your connection and try again.');
      setSubmitting(false);
    }
  }

  async function handleSubmitMobile(e: FormEvent) {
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
        setError(data.error || 'Unable to process your request. Please try again.');
        setSubmitting(false);
        return;
      }
      router.push(data.redirectTo || '/customer/dashboard');
      router.refresh();
    } catch {
      setError('Network error. Please check your connection and try again.');
      setSubmitting(false);
    }
  }

  async function handleConfirmActiveSession() {
    if (submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/customer/confirm-claim', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Unable to claim this code. Please try again.');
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

  async function handleChangeCode() {
    await fetch('/api/customer/clear-pending', { method: 'POST' }).catch(() => {});
    setPendingMasked('');
    setCode('');
    setError('');
    setStep('CODE');
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-white px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-7 flex flex-col items-center text-center">
          <BrandLogo companyName={companyName} logoUrl={logoUrl} size="lg" />
          <p className="mt-3 text-sm font-semibold text-emerald-800">{companyName}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Claim Your Reward
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            {step === 'CODE'
              ? welcomeMessage
              : 'Your scratch code is valid! Enter your mobile number to receive your points.'}
          </p>
        </div>

        {step === 'CODE' ? (
          <form onSubmit={handleValidateCode} noValidate className="space-y-4">
            <div>
              <label htmlFor="scratchCode" className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-slate-800">
                <Ticket className="h-4 w-4 text-emerald-700" />
                Enter Scratch Code
              </label>
              <input
                id="scratchCode"
                type="text"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                placeholder="XXXX-XXXX-XXXX"
                value={code}
                onChange={(e) => {
                  setCode(formatScratchInput(e.target.value));
                  if (error) setError('');
                }}
                disabled={submitting}
                autoFocus
                className="w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-4 py-4 text-center font-mono text-xl font-bold tracking-[0.16em] text-slate-900 uppercase placeholder:text-slate-300 focus:border-emerald-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700/15 disabled:opacity-60"
              />
              {error && (
                <p role="alert" className="mt-2.5 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
                  {error}
                </p>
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
                  <span>Checking Code...</span>
                </>
              ) : (
                <>
                  <span>Continue</span>
                  <ArrowRight className="h-5 w-5" />
                </>
              )}
            </button>

            <div className="pt-2 text-center">
              <Link
                href="/customer/login"
                className="text-sm font-medium text-emerald-800 hover:underline"
              >
                Existing Customer Login
              </Link>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            {/* Valid code badge */}
            <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-700 flex-shrink-0" />
                <div className="text-xs">
                  <p className="font-semibold text-emerald-900">Code Validated</p>
                  <p className="font-mono text-emerald-700">{pendingMasked || 'XXXX-****-XXXX'}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleChangeCode}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Change Code
              </button>
            </div>

            {/* Shared-device safety confirmation when already logged in */}
            {activeMaskedMobile && !useDifferentMobile ? (
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <ShieldCheck className="h-4 w-4 text-emerald-700" />
                  Confirm your mobile number
                </div>
                <p className="text-center font-mono text-lg font-bold text-slate-900">
                  {activeMaskedMobile}
                </p>
                {error && (
                  <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {error}
                  </p>
                )}
                <button
                  type="button"
                  onClick={handleConfirmActiveSession}
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-60"
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Claim Points to This Number
                </button>
                <button
                  type="button"
                  onClick={() => setUseDifferentMobile(true)}
                  className="w-full rounded-xl py-2 text-xs font-medium text-slate-600 hover:bg-slate-200/70"
                >
                  Use a Different Mobile Number
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitMobile} noValidate className="space-y-4">
                <div>
                  <label htmlFor="mobile" className="mb-1.5 block text-sm font-medium text-slate-800">
                    Enter Mobile Number
                  </label>
                  <div className="flex items-center rounded-xl border border-slate-300 bg-white focus-within:border-emerald-700 focus-within:ring-2 focus-within:ring-emerald-700/15">
                    <div className="flex items-center gap-1.5 border-r border-slate-200 px-3.5 py-3.5 text-sm font-semibold text-slate-700 select-none">
                      <Phone className="h-4 w-4 text-emerald-700" />
                      <span>+91</span>
                    </div>
                    <input
                      id="mobile"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      maxLength={10}
                      placeholder="10-digit mobile number"
                      value={mobile}
                      onChange={(e) => {
                        setMobile(e.target.value.replace(/\D/g, '').slice(0, 10));
                        if (error) setError('');
                      }}
                      disabled={submitting}
                      autoFocus
                      className="w-full rounded-r-xl bg-transparent px-3.5 py-3.5 text-base font-medium tracking-wider text-slate-900 placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:outline-none disabled:opacity-60"
                    />
                  </div>
                  {error && (
                    <p role="alert" className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                      {error}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting || mobile.length !== 10}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-3.5 text-base font-semibold text-white shadow-sm transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:bg-emerald-800/50"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" />
                      <span>Processing...</span>
                    </>
                  ) : (
                    <>
                      <span>Continue</span>
                      <ArrowRight className="h-5 w-5" />
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        )}

        <div className="mt-8 h-px w-full bg-slate-100" />
        <p className="mt-4 text-center text-xs text-slate-400">
          Your reward points never expire.
        </p>
      </div>
    </main>
  );
}
