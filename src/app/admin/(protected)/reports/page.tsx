'use client';

import { useState, useEffect } from 'react';
import { FileSpreadsheet, Loader2 } from 'lucide-react';
import { formatISTDateTime, formatNumber } from '@/lib/format';

export default function AdminReportsPage() {
  const [tab, setTab] = useState<'summary' | 'print_logs' | 'audit_logs'>('summary');
  const [loading, setLoading] = useState(true);
  const [batches, setBatches] = useState<Array<Record<string, unknown>>>([]);
  const [printLogs, setPrintLogs] = useState<Array<Record<string, unknown>>>([]);
  const [auditLogs, setAuditLogs] = useState<Array<Record<string, unknown>>>([]);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/admin/reports?type=${tab}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (tab === 'summary') setBatches(d.batches || []);
        if (tab === 'print_logs') setPrintLogs(d.logs || []);
        if (tab === 'audit_logs') setAuditLogs(d.logs || []);
      })
      .finally(() => setLoading(false));
  }, [tab]);

  async function exportBatchesExcel() {
    const XLSX = await import('xlsx');
    const ws = XLSX.utils.json_to_sheet(
      batches.map((b) => ({
        'Batch ID': b.batch_code,
        'Batch Name': b.batch_name,
        Product: (b.products as { product_name?: string } | null)?.product_name || '',
        'Points/Card': b.points_per_card,
        Target: b.total_quantity,
        Generated: b.generated_count,
        Redeemed: b.redeemed_count,
        Status: b.status,
        Created: formatISTDateTime(b.created_at as string),
      }))
    );
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Batch Summary');
    XLSX.writeFile(wb, `batch-report-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Reports &amp; Audit Logs</h1>
          <p className="text-xs text-slate-500">Batch performance, printing logs, and security audit trail</p>
        </div>
        {tab === 'summary' && batches.length > 0 && (
          <button
            type="button"
            onClick={exportBatchesExcel}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-700" /> Export Batch Report
          </button>
        )}
      </div>

      <div className="flex gap-2 border-b border-slate-200 pb-2">
        {[
          { key: 'summary', label: 'Batch Summary' },
          { key: 'print_logs', label: 'Print & Reprint Logs' },
          { key: 'audit_logs', label: 'Audit Logs' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key as 'summary' | 'print_logs' | 'audit_logs')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === t.key ? 'bg-emerald-800 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-5 w-5 animate-spin text-emerald-700" />
          </div>
        ) : tab === 'summary' ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Batch</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3 text-right">Generated</th>
                  <th className="px-4 py-3 text-right">Redeemed</th>
                  <th className="px-4 py-3 text-right">Points/Card</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {batches.map((b, i) => (
                  <tr key={i}>
                    <td className="px-4 py-3 font-mono font-semibold text-slate-800">{String(b.batch_code)}</td>
                    <td className="px-4 py-3 text-slate-700">
                      {(b.products as { product_name?: string } | null)?.product_name || '—'}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatNumber(b.generated_count as number)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-amber-700 tabular-nums">
                      {formatNumber(b.redeemed_count as number)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{String(b.points_per_card)}</td>
                    <td className="px-4 py-3">{String(b.status)}</td>
                  </tr>
                ))}
                {batches.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                      No batches yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : tab === 'print_logs' ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Time (IST)</th>
                  <th className="px-4 py-3">Format</th>
                  <th className="px-4 py-3">Batch</th>
                  <th className="px-4 py-3 text-right">Quantity</th>
                  <th className="px-4 py-3">Type</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {printLogs.map((l, i) => (
                  <tr key={i}>
                    <td className="px-4 py-3 whitespace-nowrap">{formatISTDateTime(l.printed_at as string)}</td>
                    <td className="px-4 py-3 font-mono font-semibold">{String(l.export_format)}</td>
                    <td className="px-4 py-3">
                      {(l.scratch_batches as { batch_code?: string } | null)?.batch_code || 'Common QR'}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatNumber(l.quantity as number)}</td>
                    <td className="px-4 py-3">{l.is_reprint ? 'Reprint' : 'Initial Print'}</td>
                  </tr>
                ))}
                {printLogs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                      No print logs yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Time (IST)</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((a, i) => (
                  <tr key={i}>
                    <td className="px-4 py-3 whitespace-nowrap">{formatISTDateTime(a.created_at as string)}</td>
                    <td className="px-4 py-3">{String(a.actor_type)}</td>
                    <td className="px-4 py-3 font-mono font-semibold text-slate-800">{String(a.action)}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {a.entity_type ? `${a.entity_type}: ${a.entity_id || ''}` : '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-400">{String(a.ip_address || '—')}</td>
                  </tr>
                ))}
                {auditLogs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                      No audit logs yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
