'use client';

import { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  Award,
  CheckCircle2,
  Loader2,
  Package,
  RefreshCw,
  Ticket,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import { formatISTDateTime, formatNumber } from '@/lib/format';

const DashboardCharts = dynamic(
  () => import('@/components/admin/DashboardCharts').then((m) => m.DashboardCharts),
  {
    ssr: false,
    loading: () => (
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white xl:col-span-2" />
        <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      </div>
    ),
  }
);

interface DashboardStats {
  total_customers: number;
  total_products: number;
  active_products: number;
  total_codes_generated: number;
  available_codes: number;
  redeemed_codes: number;
  total_points_issued: number;
  todays_registrations: number;
  todays_redemptions: number;
  months_redemptions: number;
  daily_trend: Array<{ day: string; redemptions: number; points: number; registrations: number }>;
  top_products: Array<{ product_name: string; redemptions: number; points: number }>;
}

export default function AdminDashboardPage() {
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recentCustomers, setRecentCustomers] = useState<
    Array<{ id: string; customer_code: string; full_name: string; mobile: string; city: string; points_balance: number; created_at: string }>
  >([]);
  const [recentRedemptions, setRecentRedemptions] = useState<
    Array<{
      id: string;
      transaction_code: string;
      masked_code: string;
      points_credited: number;
      created_at: string;
      customers: { customer_code: string; full_name: string } | null;
      products: { product_name: string } | null;
    }>
  >([]);

  const loadData = useCallback(async (rangeDays: number) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/admin/dashboard?days=${rangeDays}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to load dashboard statistics.');
        return;
      }
      setStats(data.stats);
      setRecentCustomers(data.recent_customers || []);
      setRecentRedemptions(data.recent_redemptions || []);
    } catch {
      setError('Network error while loading dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(days);
  }, [days, loadData]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Dashboard Overview</h1>
          <p className="text-xs text-slate-500">Real-time customer loyalty &amp; scratch card statistics</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-emerald-700 focus:outline-none"
          >
            <option value={7}>Last 7 Days</option>
            <option value={30}>Last 30 Days</option>
            <option value={90}>Last 90 Days</option>
          </select>
          <button
            type="button"
            onClick={() => loadData(days)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading && !stats ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {Array.from({ length: 10 }).map((_, idx) => (
            <div key={idx} className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : stats ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <StatCard label="Total Customers" value={formatNumber(stats.total_customers)} icon={Users} accent="emerald" />
            <StatCard label="Total Products" value={formatNumber(stats.total_products)} icon={Package} accent="slate" />
            <StatCard label="Codes Generated" value={formatNumber(stats.total_codes_generated)} icon={Ticket} accent="slate" />
            <StatCard label="Available Codes" value={formatNumber(stats.available_codes)} icon={Ticket} accent="emerald" />
            <StatCard label="Redeemed Codes" value={formatNumber(stats.redeemed_codes)} icon={CheckCircle2} accent="gold" />
            <StatCard label="Total Points Issued" value={formatNumber(stats.total_points_issued)} icon={Award} accent="gold" />
            <StatCard label="Today's Registrations" value={formatNumber(stats.todays_registrations)} icon={UserPlus} accent="emerald" />
            <StatCard label="Today's Redemptions" value={formatNumber(stats.todays_redemptions)} icon={TrendingUp} accent="emerald" />
            <StatCard label="This Month Redemptions" value={formatNumber(stats.months_redemptions)} icon={TrendingUp} accent="slate" />
            <StatCard
              label="Redemption Rate"
              value={
                stats.total_codes_generated > 0
                  ? `${((stats.redeemed_codes / stats.total_codes_generated) * 100).toFixed(1)}%`
                  : '0.0%'
              }
              icon={CheckCircle2}
              accent="gold"
            />
          </div>

          <DashboardCharts
            trend={stats.daily_trend || []}
            topProducts={stats.top_products || []}
          />

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {/* Recent Customer Registrations */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
                <h3 className="text-sm font-bold text-slate-900">Recent Registrations</h3>
                <Link href="/admin/customers" className="text-xs font-medium text-emerald-700 hover:underline">
                  View All
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {recentCustomers.length === 0 ? (
                  <p className="px-5 py-8 text-center text-xs text-slate-400">No customers registered yet.</p>
                ) : (
                  recentCustomers.map((c) => (
                    <Link
                      key={c.id}
                      href={`/admin/customers/${c.id}`}
                      className="flex items-center justify-between px-5 py-3 hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">{c.full_name}</p>
                        <p className="text-xs text-slate-500">
                          {c.customer_code} • {c.city}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-bold text-emerald-800">{formatNumber(c.points_balance)} pts</p>
                        <p className="text-[11px] text-slate-400">{formatISTDateTime(c.created_at)}</p>
                      </div>
                    </Link>
                  ))
                )}
              </div>
            </div>

            {/* Recent Redemption Activity */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
                <h3 className="text-sm font-bold text-slate-900">Recent Redemptions</h3>
                <Link href="/admin/transactions" className="text-xs font-medium text-emerald-700 hover:underline">
                  View All
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {recentRedemptions.length === 0 ? (
                  <p className="px-5 py-8 text-center text-xs text-slate-400">No redemptions recorded yet.</p>
                ) : (
                  recentRedemptions.map((tx) => (
                    <div key={tx.id} className="flex items-center justify-between px-5 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {tx.customers?.full_name || 'Customer'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {tx.products?.product_name || 'Notebook'} • <span className="font-mono">{tx.masked_code}</span>
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-bold text-amber-700">+{formatNumber(tx.points_credited)} pts</p>
                        <p className="text-[11px] text-slate-400">{formatISTDateTime(tx.created_at)}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      ) : null}

      {loading && stats && (
        <div className="fixed bottom-4 right-4 flex items-center gap-2 rounded-full bg-slate-900 px-3 py-1.5 text-xs text-white shadow-lg">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Updating...
        </div>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
  accent,
}: {
  label: string;
  value: string;
  icon: React.ElementType;
  accent: 'emerald' | 'gold' | 'slate';
}) {
  const iconCls =
    accent === 'emerald'
      ? 'bg-emerald-50 text-emerald-800'
      : accent === 'gold'
      ? 'bg-amber-50 text-amber-700'
      : 'bg-slate-100 text-slate-700';

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-slate-500 leading-snug">{label}</p>
        <div className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg ${iconCls}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <p className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">{value}</p>
    </div>
  );
}
