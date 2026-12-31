'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Award,
  ChevronLeft,
  ChevronRight,
  Loader2,
  LogOut,
  Ticket,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { formatISTDateTime, formatNumber } from '@/lib/format';

interface TransactionRow {
  id: string;
  transaction_code: string;
  masked_code: string;
  points_credited: number;
  balance_before: number;
  balance_after: number;
  created_at: string;
  products: { product_name: string } | null;
}

interface HistoryClientProps {
  companyName: string;
  logoUrl: string | null;
}

export function HistoryClient({ companyName, logoUrl }: HistoryClientProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [customer, setCustomer] = useState<{
    full_name: string;
    customer_code: string;
    points_balance: number;
    total_points_earned: number;
    total_claims: number;
  } | null>(null);
  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const loadHistory = useCallback(
    async (pageNum: number) => {
      setLoading(true);
      setError('');
      try {
        const res = await fetch(`/api/customer/history?page=${pageNum}&pageSize=15`, {
          cache: 'no-store',
        });
        if (res.status === 401) {
          router.push('/claim');
          return;
        }
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || 'Unable to load points history.');
          return;
        }
        setCustomer(data.customer);
        setTransactions(data.transactions || []);
        setTotalPages(data.pagination?.totalPages || 1);
      } catch {
        setError('Network error while loading your history.');
      } finally {
        setLoading(false);
      }
    },
    [router]
  );

  useEffect(() => {
    loadHistory(page);
  }, [page, loadHistory]);

  async function handleLogout() {
    await fetch('/api/customer/logout', { method: 'POST' });
    router.push('/claim');
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <BrandLogo companyName={companyName} logoUrl={logoUrl} size="sm" />
            <div>
              <p className="text-sm font-bold text-slate-900">Points History</p>
              <p className="text-xs text-slate-500">{companyName}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/redeem"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Claim Code
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-red-50 hover:text-red-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6">
        {loading && !customer ? (
          <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-20">
            <Loader2 className="h-6 w-6 animate-spin text-emerald-700" />
            <span className="ml-2 text-sm text-slate-600">Loading your points history...</span>
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">
            {error}
          </div>
        ) : (
          <>
            {/* Summary cards */}
            <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl bg-emerald-800 p-5 text-white">
                <p className="text-xs uppercase tracking-wider text-emerald-200">
                  Total Available Points
                </p>
                <p className="mt-1.5 text-3xl font-bold tabular-nums">
                  {formatNumber(customer?.points_balance)}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <p className="text-xs uppercase tracking-wider text-slate-500">
                  Total Points Earned
                </p>
                <p className="mt-1.5 flex items-center gap-1.5 text-3xl font-bold text-slate-900 tabular-nums">
                  <Award className="h-6 w-6 text-amber-500" />
                  {formatNumber(customer?.total_points_earned)}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <p className="text-xs uppercase tracking-wider text-slate-500">
                  Successful Claims
                </p>
                <p className="mt-1.5 flex items-center gap-1.5 text-3xl font-bold text-slate-900 tabular-nums">
                  <Ticket className="h-6 w-6 text-emerald-700" />
                  {formatNumber(customer?.total_claims)}
                </p>
              </div>
            </div>

            {/* Transaction table */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 px-5 py-4">
                <h2 className="text-sm font-bold text-slate-900">Transaction History</h2>
                <p className="text-xs text-slate-500">All timestamps shown in IST (Asia/Kolkata)</p>
              </div>

              {loading ? (
                <div className="flex items-center justify-center py-14">
                  <Loader2 className="h-5 w-5 animate-spin text-emerald-700" />
                </div>
              ) : transactions.length === 0 ? (
                <div className="px-6 py-14 text-center">
                  <Ticket className="mx-auto h-10 w-10 text-slate-300" />
                  <p className="mt-3 text-sm font-medium text-slate-700">No redemptions yet</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Scratch a notebook card and claim your first reward points.
                  </p>
                  <Link
                    href="/redeem"
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
                  >
                    Claim Scratch Code
                  </Link>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-3">Transaction ID</th>
                        <th className="px-5 py-3">Product</th>
                        <th className="px-5 py-3">Scratch Code</th>
                        <th className="px-5 py-3 text-right">Points</th>
                        <th className="px-5 py-3 text-right">Balance After</th>
                        <th className="px-5 py-3">Date &amp; Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {transactions.map((tx) => (
                        <tr key={tx.id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-3.5 font-mono text-xs font-medium text-slate-700">
                            {tx.transaction_code}
                          </td>
                          <td className="px-5 py-3.5 font-medium text-slate-900">
                            {tx.products?.product_name || 'Notebook'}
                          </td>
                          <td className="px-5 py-3.5 font-mono text-xs text-slate-600">
                            {tx.masked_code}
                          </td>
                          <td className="px-5 py-3.5 text-right font-bold text-emerald-700 tabular-nums">
                            +{formatNumber(tx.points_credited)}
                          </td>
                          <td className="px-5 py-3.5 text-right font-semibold text-slate-900 tabular-nums">
                            {formatNumber(tx.balance_after)}
                          </td>
                          <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                            {formatISTDateTime(tx.created_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-600">
                  <span>
                    Page {page} of {totalPages}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 hover:bg-slate-50 disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" /> Prev
                    </button>
                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 hover:bg-slate-50 disabled:opacity-40"
                    >
                      Next <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
