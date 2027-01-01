'use client';

import { useState, FormEvent } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  LayoutDashboard,
  Loader2,
  PlusCircle,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { formatIndianMobileDisplay } from '@/lib/validation';
import { formatNumber } from '@/lib/format';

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
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successInfo, setSuccessInfo] = useState<{
    redeemed: boolean;
    points_earned?: number;
    product_name?: string;
    warning?: string;
  } | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;

    if (fullName.trim().length < 2) return setError('Please enter your full name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return setError('Please enter a valid email address.');
    }
    if (city.trim().length < 2) return setError('Please enter your city.');
    if (password.length < 8) return setError('Password must be at least 8 characters.');
    if (password !== confirmPassword) return setError('Passwords do not match.');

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
          password,
          confirm_password: confirmPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not complete registration. Please try again.');
        setSubmitting(false);
        return;
      }

      setSuccessInfo({
        redeemed: Boolean(data.redeemed),
        points_earned: data.points_earned,
        product_name: data.product_name,
        warning: data.warning,
      });
      setSubmitting(false);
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
            <h1 className="text-lg font-bold text-slate-900">Create Customer Account</h1>
            <p className="text-xs text-slate-500">{companyName}</p>
          </div>
        </div>

        {successInfo ? (
          <div className="animate-pop-in space-y-5 text-center py-2">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">Account Created!</h2>
              {successInfo.redeemed ? (
                <p className="mt-1 text-xs text-slate-600">
                  Your reward points for {successInfo.product_name || 'Notebook'} have been credited.
                </p>
              ) : (
                <p className="mt-1 text-xs text-amber-700">
                  {successInfo.warning || 'Your account is ready.'}
                </p>
              )}
            </div>

            {successInfo.redeemed && (
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-4 py-2 text-lg font-bold text-amber-800">
                <Sparkles className="h-5 w-5" />+{formatNumber(successInfo.points_earned)} Points
              </div>
            )}

            <div className="space-y-2.5 pt-2">
              <Link
                href="/customer/dashboard"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-900"
              >
                <LayoutDashboard className="h-4 w-4" />
                Go to My Dashboard
              </Link>
              <Link
                href="/claim"
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <PlusCircle className="h-4 w-4" />
                Claim Another Code
              </Link>
            </div>
          </div>
        ) : (
          <>
            {pendingMaskedCode && (
              <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                <CheckCircle2 className="h-4 w-4 text-emerald-700 flex-shrink-0" />
                <span>
                  Pending scratch card: <strong className="font-mono">{pendingMaskedCode}</strong>
                </span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Mobile Number</label>
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                  <span className="text-sm font-semibold text-slate-800">
                    {formatIndianMobileDisplay(mobile)}
                  </span>
                  <Link
                    href="/claim"
                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" /> Change Mobile Number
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

              <div>
                <label htmlFor="password" className="mb-1 block text-xs font-medium text-slate-700">
                  Create Password <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    placeholder="Minimum 8 characters"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError('');
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-10 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="confirmPassword" className="mb-1 block text-xs font-medium text-slate-700">
                  Confirm Password <span className="text-red-500">*</span>
                </label>
                <input
                  id="confirmPassword"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (error) setError('');
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-700 focus:outline-none"
                />
              </div>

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
                    <span>Creating Account...</span>
                  </>
                ) : (
                  <>
                    <span>Register &amp; Claim</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            <div className="mt-5 flex items-center justify-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
              <span>Your account is secured with encrypted authentication</span>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
