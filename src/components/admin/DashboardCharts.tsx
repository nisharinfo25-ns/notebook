'use client';

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

interface TrendPoint {
  day: string;
  redemptions: number;
  points: number;
  registrations: number;
}

interface TopProduct {
  product_name: string;
  redemptions: number;
  points: number;
}

export function DashboardCharts({
  trend,
  topProducts,
}: {
  trend: TrendPoint[];
  topProducts: TopProduct[];
}) {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 xl:col-span-2">
        <div className="mb-4">
          <h3 className="text-sm font-bold text-slate-900">Redemptions &amp; Registrations Trend</h3>
          <p className="text-xs text-slate-500">Daily activity (Asia/Kolkata)</p>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trend} margin={{ top: 5, right: 12, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="emeraldGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#065f46" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#065f46" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="goldGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#d97706" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="#d97706" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis
                dataKey="day"
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickFormatter={(v: string) => v.slice(5)}
              />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} allowDecimals={false} />
              <Tooltip
                contentStyle={{
                  borderRadius: '10px',
                  borderColor: '#e2e8f0',
                  fontSize: '12px',
                }}
              />
              <Area
                type="monotone"
                dataKey="redemptions"
                name="Redemptions"
                stroke="#065f46"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#emeraldGrad)"
              />
              <Area
                type="monotone"
                dataKey="registrations"
                name="Registrations"
                stroke="#d97706"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#goldGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="mb-4">
          <h3 className="text-sm font-bold text-slate-900">Top Products</h3>
          <p className="text-xs text-slate-500">By redemption count</p>
        </div>
        {topProducts.length === 0 ? (
          <div className="flex h-64 items-center justify-center text-xs text-slate-400">
            No redemptions in selected period
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topProducts}
                layout="vertical"
                margin={{ top: 0, right: 12, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} allowDecimals={false} />
                <YAxis
                  dataKey="product_name"
                  type="category"
                  width={105}
                  tick={{ fontSize: 11, fill: '#334155' }}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '10px',
                    borderColor: '#e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="redemptions" name="Redemptions" fill="#065f46" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
