'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, FileSpreadsheet, Loader2, Search, Users } from 'lucide-react';
import { formatISTDate, formatISTDateTime, formatNumber } from '@/lib/format';

interface CustomerRow {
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

export default function AdminCustomersPage() {
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [city, setCity] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [exporting, setExporting] = useState(false);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: '25' });
      if (search.trim()) qs.set('search', search.trim());
      if (city.trim()) qs.set('city', city.trim());
      const res = await fetch(`/api/admin/customers?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      setCustomers(data.customers || []);
      setTotalPages(data.pagination?.totalPages || 1);
      setTotal(data.pagination?.total || 0);
    } finally {
      setLoading(false);
    }
  }, [page, search, city]);

  useEffect(() => {
    const t = setTimeout(loadCustomers, 250);
    return () => clearTimeout(t);
  }, [loadCustomers]);

  async function handleExportExcel() {
    setExporting(true);
    try {
      const qs = new URLSearchParams({ page: '1', pageSize: '5000' });
      if (search.trim()) qs.set('search', search.trim());
      if (city.trim()) qs.set('city', city.trim());
      const res = await fetch(`/api/admin/customers?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      const rows: CustomerRow[] = data.customers || [];
      const XLSX = await import('xlsx');
      const sheet = XLSX.utils.json_to_sheet(
        rows.map((c) => ({
          'Customer ID': c.customer_code,
          'Full Name': c.full_name,
          Mobile: c.mobile,
          Email: c.email,
          City: c.city,
          'Available Points': c.points_balance,
          'Total Earned': c.total_points_earned,
          'Total Claims': c.total_claims,
          'Registered On': formatISTDate(c.created_at),
          'Last Redemption': formatISTDateTime(c.last_redeemed_at),
        }))
      );
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, sheet, 'Customers');
      XLSX.writeFile(wb, `loyalty-customers-${new Date().toISOString().slice(0, 10)}.xlsx`);
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Customer Management</h1>
          <p className="text-xs text-slate-500">Total registered customers: {formatNumber(total)}</p>
        </div>
        <button
          type="button"
          onClick={handleExportExcel}
          disabled={exporting || total === 0}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4 text-emerald-700" />}
          Export Excel
        </button>
      </div>

      <div className="flex flex-wrap gap-2.5">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search ID, name, mobile, email..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs focus:border-emerald-700 focus:outline-none"
          />
        </div>
        <input
          type="text"
          placeholder="Filter by city..."
          value={city}
          onChange={(e) => {
            setCity(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-emerald-700 focus:outline-none"
        />
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-5 w-5 animate-spin text-emerald-700" />
          </div>
        ) : customers.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <Users className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 text-sm text-slate-600">No customers found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[840px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Customer ID</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Mobile</th>
                  <th className="px-4 py-3">City</th>
                  <th className="px-4 py-3 text-right">Points</th>
                  <th className="px-4 py-3 text-right">Claims</th>
                  <th className="px-4 py-3">Registered</th>
                  <th className="px-4 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customers.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700">{c.customer_code}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{c.full_name}</p>
                      <p className="text-xs text-slate-500">{c.email}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">{c.mobile}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{c.city}</td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-800 tabular-nums">
                      {formatNumber(c.points_balance)}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-slate-700 tabular-nums">
                      {formatNumber(c.total_claims)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {formatISTDate(c.created_at)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/admin/customers/${c.id}`}
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50"
                      >
                        View
                      </Link>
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
