'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { formatISTDateTime, formatNumber } from '@/lib/format';

interface CustomerDetail {
  id: string;
  customer_code: string;
  full_name: string;
  email: string;
  mobile: string;
  city: string;
  points_balance: number;
  total_points_earned: number;
  total_claims: number;
  last_redeemed_at: string | null;
  created_at: string;
}

interface TxRow {
  id: string;
  transaction_code: string;
  masked_code: string;
  points_credited: number;
  balance_after: number;
  created_at: string;
  products: { product_name: string } | null;
  scratch_batches: { batch_code: string } | null;
}

export default function CustomerDetailPage({ params }: { params: { id: string } }) {
  const [loading, setLoading] = useState(true);
  const [customer, setCustomer] = useState<CustomerDetail | null>(null);
  const [transactions, setTransactions] = useState<TxRow[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`/api/admin/customers/${params.id}`, { cache: 'no-store' });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || 'Customer not found.');
          return;
        }
        setCustomer(data.customer);
        setTransactions(data.transactions || []);
      } finally {
        setLoading(false);
      }
    })();
  }, [params.id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-700" />
      </div>
    );
  }

  if (error || !customer) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        {error || 'Customer not found.'}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Link
        href="/admin/customers"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Customers
      </Link>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <p className="font-mono text-xs font-semibold text-emerald-800">{customer.customer_code}</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">{customer.full_name}</h1>
          <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div>
              <p className="text-slate-400">Mobile</p>
              <p className="mt-0.5 font-mono font-semibold text-slate-800">{customer.mobile}</p>
            </div>
            <div>
              <p className="text-slate-400">Email</p>
              <p className="mt-0.5 font-medium text-slate-800 truncate">{customer.email}</p>
            </div>
            <div>
              <p className="text-slate-400">City</p>
              <p className="mt-0.5 font-medium text-slate-800">{customer.city}</p>
            </div>
            <div>
              <p className="text-slate-400">Registered</p>
              <p className="mt-0.5 font-medium text-slate-800">{formatISTDateTime(customer.created_at)}</p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-emerald-800 p-5 text-white">
          <p className="text-xs uppercase tracking-wider text-emerald-200">Points Balance</p>
          <p className="mt-1 text-4xl font-bold tabular-nums">{formatNumber(customer.points_balance)}</p>
          <div className="mt-4 flex justify-between border-t border-emerald-700 pt-3 text-xs text-emerald-100">
            <span>Claims: {formatNumber(customer.total_claims)}</span>
            <span>Last: {formatISTDateTime(customer.last_redeemed_at)}</span>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-3.5">
          <h2 className="text-sm font-bold text-slate-900">Complete Points History</h2>
        </div>
        {transactions.length === 0 ? (
          <p className="px-5 py-10 text-center text-xs text-slate-400">No redemptions yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Transaction ID</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Batch</th>
                  <th className="px-4 py-3">Masked Code</th>
                  <th className="px-4 py-3 text-right">Points</th>
                  <th className="px-4 py-3 text-right">Balance After</th>
                  <th className="px-4 py-3">Date &amp; Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="px-4 py-3 font-mono text-xs">{tx.transaction_code}</td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-800">{tx.products?.product_name || '—'}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{tx.scratch_batches?.batch_code || '—'}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{tx.masked_code}</td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-700">+{tx.points_credited}</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">{formatNumber(tx.balance_after)}</td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{formatISTDateTime(tx.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
