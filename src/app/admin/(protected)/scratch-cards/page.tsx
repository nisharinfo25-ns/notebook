'use client';

import { useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight, Eye, Loader2, Search, Ticket, X } from 'lucide-react';
import { formatISTDate, formatISTDateTime, formatNumber } from '@/lib/format';

interface ScratchCardRow {
  id: string;
  serial_number: number;
  code_masked: string;
  points_snapshot: number;
  status: 'AVAILABLE' | 'REDEEMED';
  redeemed_at: string | null;
  created_at: string;
  scratch_batches: { batch_code: string; batch_name: string } | null;
  products: { product_name: string } | null;
  customers: { customer_code: string; full_name: string } | null;
}

export default function ScratchCardsPage() {
  const [codes, setCodes] = useState<ScratchCardRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [revealingId, setRevealingId] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<{
    serial_number: number;
    code: string;
    points: number;
    status: string;
    product_name: string;
    batch_code: string;
  } | null>(null);
  const [error, setError] = useState('');

  const loadCodes = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: '25' });
      if (status) qs.set('status', status);
      if (search.trim()) qs.set('search', search.trim());
      if (dateFrom) qs.set('dateFrom', dateFrom);
      if (dateTo) qs.set('dateTo', dateTo);
      const res = await fetch(`/api/admin/scratch-codes?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      setCodes(data.codes || []);
      setTotalPages(data.pagination?.totalPages || 1);
      setTotal(data.pagination?.total || 0);
    } finally {
      setLoading(false);
    }
  }, [page, status, search, dateFrom, dateTo]);

  useEffect(() => {
    const t = setTimeout(loadCodes, 250);
    return () => clearTimeout(t);
  }, [loadCodes]);

  async function handleReveal(id: string) {
    setRevealingId(id);
    setError('');
    try {
      const res = await fetch(`/api/admin/scratch-cards/${id}/reveal`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not reveal code.');
        return;
      }
      setRevealed(data);
    } finally {
      setRevealingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Scratch Card Management</h1>
        <p className="text-xs text-slate-500">
          Total matching cards: {formatNumber(total)}. Authorized reveals are recorded in audit logs.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-[200px] flex-1 max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Serial # or masked code..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs"
          />
        </div>
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
        >
          <option value="">All Statuses</option>
          <option value="AVAILABLE">AVAILABLE</option>
          <option value="REDEEMED">REDEEMED</option>
        </select>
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
        ) : codes.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <Ticket className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 text-sm text-slate-600">No scratch cards found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Serial #</th>
                  <th className="px-4 py-3">Batch</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Masked Code</th>
                  <th className="px-4 py-3 text-right">Points</th>
                  <th className="px-4 py-3">Generated</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Redeemed By</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {codes.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-slate-700">#{c.serial_number}</td>
                    <td className="px-4 py-3 font-mono text-slate-600">
                      {c.scratch_batches?.batch_code || '—'}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {c.products?.product_name || '—'}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900">{c.code_masked}</td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-800">{c.points_snapshot}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                      {formatISTDate(c.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          c.status === 'AVAILABLE'
                            ? 'bg-emerald-50 text-emerald-800'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {c.customers ? (
                        <span>
                          {c.customers.customer_code} • {formatISTDateTime(c.redeemed_at)}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={revealingId === c.id}
                        onClick={() => handleReveal(c.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
                      >
                        {revealingId === c.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                        Reveal
                      </button>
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

      {revealed && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                Authorized Reveal
              </span>
              <button
                type="button"
                onClick={() => setRevealed(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              {revealed.product_name} • #{revealed.serial_number}
            </p>
            <p className="my-4 rounded-xl border border-dashed border-emerald-300 bg-emerald-50 py-4 font-mono text-2xl font-bold tracking-[0.15em] text-slate-900">
              {revealed.code}
            </p>
            <p className="text-xs text-slate-600">
              Status: <strong>{revealed.status}</strong> • Points: <strong>{revealed.points}</strong>
            </p>
            <p className="mt-2 text-[11px] text-slate-400">This reveal has been logged in audit logs.</p>
          </div>
        </div>
      )}
    </div>
  );
}
