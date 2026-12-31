'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Download, FileSpreadsheet, FileText, Loader2, PlayCircle, Printer, X } from 'lucide-react';
import { formatISTDateTime, formatNumber } from '@/lib/format';

interface BatchRow {
  id: string;
  batch_code: string;
  batch_name: string;
  points_per_card: number;
  total_quantity: number;
  generated_count: number;
  redeemed_count: number;
  manufacturing_ref: string | null;
  status: string;
  created_at: string;
  products: { product_name: string; brand_name: string } | null;
}

interface ExportCode {
  serial_number: number;
  code: string;
  masked_code: string;
  points: number;
  status: string;
}

export default function BatchesPage() {
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyBatchId, setBusyBatchId] = useState<string | null>(null);

  // Print Sheet Modal
  const [printBatch, setPrintBatch] = useState<BatchRow | null>(null);
  const [printCodes, setPrintCodes] = useState<ExportCode[]>([]);
  const [printOpts, setPrintOpts] = useState({
    layout: 'A4' as 'A4' | 'THERMAL' | 'CUSTOM',
    labelWidthMm: 63.5,
    labelHeightMm: 33.9,
    cols: 3,
    rows: 8,
    marginMm: 6,
    fontSizePt: 11,
    showCompanyName: true,
    companyName: 'Apex Notebooks',
    showSerial: true,
    showInstruction: true,
    showPoints: false,
    codeOnly: false,
  });

  const loadBatches = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/batches?page=1&pageSize=50', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to load batches.');
        return;
      }
      setBatches(data.batches || []);
    } catch {
      setError('Network error while loading batches.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBatches();
  }, [loadBatches]);

  async function resumeBatch(batch: BatchRow) {
    setBusyBatchId(batch.id);
    setError('');
    try {
      let current = batch.generated_count;
      while (current < batch.total_quantity) {
        const res = await fetch(`/api/admin/batches/${batch.id}/generate-chunk`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chunkSize: 500 }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || 'Failed while resuming generation.');
          break;
        }
        current = data.generated_total;
        if (data.completed) break;
      }
      await loadBatches();
    } finally {
      setBusyBatchId(null);
    }
  }

  async function fetchCodesForExport(batch: BatchRow, format: string): Promise<ExportCode[]> {
    const res = await fetch(`/api/admin/batches/${batch.id}/export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format, limit: 10000 }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Export failed.');
    }
    return data.codes || [];
  }

  async function handleCSV(batch: BatchRow) {
    setBusyBatchId(batch.id);
    try {
      const codes = await fetchCodesForExport(batch, 'CSV');
      const header = ['Serial Number', 'Batch ID', 'Product', 'Scratch Code', 'Status'].join(',');
      const lines = codes.map((c) =>
        [
          c.serial_number,
          batch.batch_code,
          `"${(batch.products?.product_name || '').replace(/"/g, '""')}"`,
          c.code,
          c.status,
        ].join(',')
      );
      const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${batch.batch_code}-scratch-codes.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'CSV export failed.');
    } finally {
      setBusyBatchId(null);
    }
  }

  async function handleExcel(batch: BatchRow) {
    setBusyBatchId(batch.id);
    try {
      const codes = await fetchCodesForExport(batch, 'EXCEL');
      const XLSX = await import('xlsx');
      const rows = codes.map((c) => ({
        'Serial Number': c.serial_number,
        'Batch ID': batch.batch_code,
        'Batch Name': batch.batch_name,
        Product: batch.products?.product_name || '',
        'Scratch Code': c.code,
        Status: c.status,
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Scratch Codes');
      XLSX.writeFile(wb, `${batch.batch_code}-scratch-codes.xlsx`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Excel export failed.');
    } finally {
      setBusyBatchId(null);
    }
  }

  async function handlePDF(batch: BatchRow) {
    setBusyBatchId(batch.id);
    try {
      const codes = await fetchCodesForExport(batch, 'PDF');
      const { jsPDF } = await import('jspdf');
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageW = 210;
      const pageH = 297;
      const margin = printOpts.marginMm;
      const cols = printOpts.layout === 'THERMAL' ? 1 : Math.max(1, printOpts.cols);
      const rowsPerPage = printOpts.layout === 'THERMAL' ? 1 : Math.max(1, printOpts.rows);
      const cellW = (pageW - margin * 2) / cols;
      const cellH = (pageH - margin * 2) / rowsPerPage;

      codes.forEach((c, idx) => {
        const posInPage = idx % (cols * rowsPerPage);
        if (idx > 0 && posInPage === 0) doc.addPage();
        const col = posInPage % cols;
        const row = Math.floor(posInPage / cols);
        const x = margin + col * cellW;
        const y = margin + row * cellH;

        doc.setDrawColor(200, 200, 200);
        doc.rect(x + 1, y + 1, cellW - 2, cellH - 2);

        const cx = x + cellW / 2;
        let cy = y + cellH / 2 - 4;

        if (!printOpts.codeOnly && printOpts.showCompanyName) {
          doc.setFontSize(7.5);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(6, 95, 70);
          doc.text(printOpts.companyName, cx, cy - 3, { align: 'center' });
          cy += 2;
        }

        doc.setFontSize(printOpts.fontSizePt);
        doc.setFont('courier', 'bold');
        doc.setTextColor(15, 23, 42);
        doc.text(c.code, cx, cy + 2, { align: 'center' });

        if (!printOpts.codeOnly && printOpts.showInstruction) {
          doc.setFontSize(6.5);
          doc.setFont('helvetica', 'normal');
          doc.setTextColor(100, 116, 139);
          doc.text('SCRATCH HERE • CLAIM AT /CLAIM', cx, cy + 6.5, { align: 'center' });
        }

        if (!printOpts.codeOnly && printOpts.showPoints) {
          doc.setFontSize(7);
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(180, 83, 9);
          doc.text(`${c.points} Points`, cx, cy + 10.5, { align: 'center' });
        }

        if (!printOpts.codeOnly && printOpts.showSerial) {
          doc.setFontSize(6);
          doc.setFont('helvetica', 'normal');
          doc.setTextColor(148, 163, 184);
          doc.text(`#${c.serial_number}`, x + 3, y + cellH - 2.5);
        }
      });

      doc.save(`${batch.batch_code}-sticker-sheet.pdf`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'PDF generation failed.');
    } finally {
      setBusyBatchId(null);
    }
  }

  async function openPrintPreview(batch: BatchRow) {
    setBusyBatchId(batch.id);
    try {
      const codes = await fetchCodesForExport(batch, 'PRINT_SHEET');
      setPrintBatch(batch);
      setPrintCodes(codes.slice(0, 200));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to open print preview.');
    } finally {
      setBusyBatchId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Batches &amp; Scratch Card Printing</h1>
          <p className="text-xs text-slate-500">
            Export PDF, Excel, CSV, or print-ready sticker sheets. Reprinting never reactivates redeemed codes.
          </p>
        </div>
        <Link
          href="/admin/generate-codes"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900"
        >
          + Generate New Batch
        </Link>
      </div>

      {error && (
        <div className="no-print rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {/* Batch List */}
      <div className="no-print overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-5 w-5 animate-spin text-emerald-700" />
            <span className="ml-2 text-sm text-slate-500">Loading batches...</span>
          </div>
        ) : batches.length === 0 ? (
          <div className="px-6 py-16 text-center text-sm text-slate-500">
            No batches generated yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Batch</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3 text-right">Points</th>
                  <th className="px-4 py-3 text-right">Generated</th>
                  <th className="px-4 py-3 text-right">Redeemed</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3 text-right">Print / Export</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {batches.map((b) => {
                  const isBusy = busyBatchId === b.id;
                  const incomplete = b.generated_count < b.total_quantity;
                  return (
                    <tr key={b.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <p className="font-mono text-xs font-bold text-slate-800">{b.batch_code}</p>
                        <p className="text-xs text-slate-500">{b.batch_name}</p>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-700">
                        {b.products?.product_name || '—'}
                      </td>
                      <td className="px-4 py-3 text-right text-xs font-bold text-emerald-800 tabular-nums">
                        {b.points_per_card} pts
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-slate-700 tabular-nums">
                        {formatNumber(b.generated_count)} / {formatNumber(b.total_quantity)}
                      </td>
                      <td className="px-4 py-3 text-right text-xs font-semibold text-amber-700 tabular-nums">
                        {formatNumber(b.redeemed_count)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            b.status === 'COMPLETED'
                              ? 'bg-emerald-50 text-emerald-800'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {b.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                        {formatISTDateTime(b.created_at)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {incomplete && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => resumeBatch(b)}
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                            >
                              <PlayCircle className="h-3.5 w-3.5" /> Resume
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy || b.generated_count === 0}
                            onClick={() => openPrintPreview(b)}
                            title="Print sticker sheet"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                          >
                            <Printer className="h-3.5 w-3.5" /> Sheet
                          </button>
                          <button
                            type="button"
                            disabled={isBusy || b.generated_count === 0}
                            onClick={() => handlePDF(b)}
                            title="Download PDF"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                          >
                            <FileText className="h-3.5 w-3.5" /> PDF
                          </button>
                          <button
                            type="button"
                            disabled={isBusy || b.generated_count === 0}
                            onClick={() => handleExcel(b)}
                            title="Download Excel"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                          >
                            <FileSpreadsheet className="h-3.5 w-3.5" /> XLSX
                          </button>
                          <button
                            type="button"
                            disabled={isBusy || b.generated_count === 0}
                            onClick={() => handleCSV(b)}
                            title="Download CSV"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                          >
                            <Download className="h-3.5 w-3.5" /> CSV
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Print Preview Modal */}
      {printBatch && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 p-4">
          <div className="mx-auto max-w-5xl rounded-2xl bg-white p-6 shadow-xl">
            <div className="no-print mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Sticker Sheet Preview — {printBatch.batch_code}
                </h2>
                <p className="text-xs text-slate-500">
                  Showing {printCodes.length} available codes. Reward points are hidden by default.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPrintBatch(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="no-print mb-5 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-4">
              <div>
                <label className="mb-1 block font-medium text-slate-700">Layout</label>
                <select
                  value={printOpts.layout}
                  onChange={(e) =>
                    setPrintOpts({ ...printOpts, layout: e.target.value as 'A4' | 'THERMAL' | 'CUSTOM' })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                >
                  <option value="A4">A4 Sticker Sheet</option>
                  <option value="THERMAL">Thermal Label</option>
                  <option value="CUSTOM">Custom (mm)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">Columns / Rows</label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={printOpts.cols}
                    onChange={(e) => setPrintOpts({ ...printOpts, cols: Number(e.target.value) })}
                    className="w-1/2 rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                  />
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={printOpts.rows}
                    onChange={(e) => setPrintOpts({ ...printOpts, rows: Number(e.target.value) })}
                    className="w-1/2 rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">Width × Height (mm)</label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    step="0.5"
                    value={printOpts.labelWidthMm}
                    onChange={(e) => setPrintOpts({ ...printOpts, labelWidthMm: Number(e.target.value) })}
                    className="w-1/2 rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                  />
                  <input
                    type="number"
                    step="0.5"
                    value={printOpts.labelHeightMm}
                    onChange={(e) => setPrintOpts({ ...printOpts, labelHeightMm: Number(e.target.value) })}
                    className="w-1/2 rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">Font Size (pt)</label>
                <input
                  type="number"
                  min={7}
                  max={24}
                  value={printOpts.fontSizePt}
                  onChange={(e) => setPrintOpts({ ...printOpts, fontSizePt: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                />
              </div>

              <div className="col-span-2 flex flex-wrap gap-4 sm:col-span-4 pt-1">
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={printOpts.codeOnly}
                    onChange={(e) => setPrintOpts({ ...printOpts, codeOnly: e.target.checked })}
                  />
                  Code-only mode
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={printOpts.showCompanyName}
                    onChange={(e) => setPrintOpts({ ...printOpts, showCompanyName: e.target.checked })}
                  />
                  Company name
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={printOpts.showSerial}
                    onChange={(e) => setPrintOpts({ ...printOpts, showSerial: e.target.checked })}
                  />
                  Serial number
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={printOpts.showInstruction}
                    onChange={(e) => setPrintOpts({ ...printOpts, showInstruction: e.target.checked })}
                  />
                  Scratch instruction
                </label>
                <label className="inline-flex items-center gap-1.5 text-amber-800">
                  <input
                    type="checkbox"
                    checked={printOpts.showPoints}
                    onChange={(e) => setPrintOpts({ ...printOpts, showPoints: e.target.checked })}
                  />
                  Show reward points
                </label>
              </div>
            </div>

            <div className="no-print mb-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => handlePDF(printBatch)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <FileText className="h-3.5 w-3.5" /> Download Full PDF
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
              >
                <Printer className="h-3.5 w-3.5" /> Print Sheet Now
              </button>
            </div>

            {/* Live sticker grid */}
            <div
              className="grid gap-2"
              style={{
                gridTemplateColumns:
                  printOpts.layout === 'THERMAL'
                    ? '1fr'
                    : `repeat(${printOpts.cols}, minmax(0, 1fr))`,
              }}
            >
              {printCodes.map((c) => (
                <div
                  key={c.serial_number}
                  className="flex flex-col items-center justify-center rounded border border-dashed border-slate-300 p-3 text-center"
                  style={{
                    minHeight: `${Math.max(24, printOpts.labelHeightMm)}mm`,
                  }}
                >
                  {!printOpts.codeOnly && printOpts.showCompanyName && (
                    <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                      {printOpts.companyName}
                    </p>
                  )}
                  <p
                    className="mt-1 font-mono font-bold tracking-wider text-slate-900"
                    style={{ fontSize: `${printOpts.fontSizePt}pt` }}
                  >
                    {c.code}
                  </p>
                  {!printOpts.codeOnly && printOpts.showInstruction && (
                    <p className="mt-1 text-[9px] text-slate-500">SCRATCH HERE • CLAIM POINTS</p>
                  )}
                  {!printOpts.codeOnly && printOpts.showPoints && (
                    <p className="mt-0.5 text-[10px] font-semibold text-amber-700">
                      {c.points} Points
                    </p>
                  )}
                  {!printOpts.codeOnly && printOpts.showSerial && (
                    <p className="mt-1 text-[8px] text-slate-400">#{c.serial_number}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
