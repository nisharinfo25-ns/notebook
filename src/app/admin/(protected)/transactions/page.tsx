'use client';

import { useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight, FileSpreadsheet, Loader2, Search } from 'lucide-react';
import { formatISTDateTime, formatNumber } from '@/lib/format';

interface TxRow {
  id: string;
  transaction_code: string;
  masked_code: string;
  points_credited: number;
  balance_before: number;
  balance_after: number;
  created_at: string;
  customers: { customer_code: string; full_name: string; mobile: string } | null;
  products: { product_name: string } | null;
  scratch_batches: { batch_code: string } | null;
}

export default function AdminTransactionsPage() {
  const [rows, setRows] = useState<TxRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const loadTx = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: '25' });
      if (search.trim()) qs.set('search', search.trim());
      if (dateFrom) qs.set('dateFrom', dateFrom);
      if (dateTo) qs.set('dateTo', dateTo);
      const res = await fetch(`/api/admin/transactions?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      setRows(data.transactions || []);
      setTotalPages(data.pagination?.totalPages || 1);
      setTotal(data.pagination?.total || 0);
    } finally {
      setLoading(false);
    }
  }, [page, search, dateFrom, dateTo]);

  useEffect(() => {
    const t = setTimeout(loadTx, 250);
    return () => clearTimeout(t);
  }, [loadTx]);

  async function handleExport() {
    const res = await fetch('/api/admin/transactions?page=1&pageSize=5000', { cache: 'no-store' });
    const data = await res.json();
    const list: TxRow[] = data.transactions || [];
    const XLSX = await import('xlsx');
    const ws = XLSX.utils.json_to_sheet(
      list.map((t) => ({
        'Transaction ID': t.transaction_code,
        'Customer ID': t.customers?.customer_code || '',
        'Customer Name': t.customers?.full_name || '',
        Product: t.products?.product_name || '',
        Batch: t.scratch_batches?.batch_code || '',
        'Masked Code': t.masked_code,
        'Points Credited': t.points_credited,
        'Balance After': t.balance_after,
        'Date & Time (IST)': formatISTDateTime(t.created_at),
      }))
    );
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Transactions');
    XLSX.writeFile(wb, `points-transactions-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Points Transactions</h1>
          <p className="text-xs text-slate-500">Total records: {formatNumber(total)}</p>
        </div>
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <FileSpreadsheet className="h-4 w-4 text-emerald-700" /> Export Excel
        </button>
      </div>

      <div className="flex flex-wrap gap-2.5">
        <div className="relative min-w-[200px] flex-1 max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search TXN ID or masked code..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs focus:border-emerald-700 focus:outline-none"
          />
        </div>
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => {
            setDateFrom(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => {
            setDateTo(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
        />
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-5 w-5 animate-spin text-emerald-700" />
          </div>
        ) : rows.length === 0 ? (
          <p className="px-6 py-16 text-center text-sm text-slate-500">No transactions found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[840px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">TXN ID</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Masked Code</th>
                  <th className="px-4 py-3 text-right">Points</th>
                  <th className="px-4 py-3 text-right">Balance After</th>
                  <th className="px-4 py-3">Date &amp; Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700">{tx.transaction_code}</td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-semibold text-slate-900">{tx.customers?.full_name || '—'}</p>
                      <p className="text-slate-500">{tx.customers?.customer_code || ''}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">{tx.products?.product_name || '—'}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{tx.masked_code}</td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-700">+{tx.points_credited}</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900 tabular-nums">
                      {formatNumber(tx.balance_after)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {formatISTDateTime(tx.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:opacity-40"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
