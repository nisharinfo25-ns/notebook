'use client';

import { useState, useEffect, FormEvent, useRef } from 'react';
import Link from 'next/link';
import {
  Boxes,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  PauseCircle,
  PlayCircle,
  Printer,
  Sparkles,
} from 'lucide-react';
import { formatISTDateTime, formatNumber } from '@/lib/format';

interface ProductOption {
  id: string;
  product_code: string;
  product_name: string;
  brand_name: string;
  pages: number;
  reward_points: number;
}

interface SingleCard {
  id: string;
  serial_number: number;
  batch_code: string;
  product_name: string;
  brand_name: string;
  code: string;
  masked_code: string;
  points: number;
  status: string;
  created_at: string;
}

const BULK_PRESETS = [10, 50, 100, 500, 1000, 5000, 10000];

export default function GenerateScratchCardPage() {
  const [mode, setMode] = useState<'SINGLE' | 'BULK'>('SINGLE');
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productId, setProductId] = useState('');
  const [pointsPerCard, setPointsPerCard] = useState('10');
  const [batchRef, setBatchRef] = useState('');
  const [showPointsOnCard, setShowPointsOnCard] = useState(false);

  // Single card state
  const [generatingSingle, setGeneratingSingle] = useState(false);
  const [singleCard, setSingleCard] = useState<SingleCard | null>(null);

  // Bulk state
  const [bulkQty, setBulkQty] = useState(100);
  const [customQty, setCustomQty] = useState('');
  const [batchName, setBatchName] = useState('');
  const [activeBatchId, setActiveBatchId] = useState<string | null>(null);
  const [activeBatchCode, setActiveBatchCode] = useState('');
  const [generated, setGenerated] = useState(0);
  const [target, setTarget] = useState(0);
  const [bulkStatus, setBulkStatus] = useState<'IDLE' | 'RUNNING' | 'PAUSED' | 'COMPLETED' | 'ERROR'>('IDLE');
  const pauseRef = useRef(false);

  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/admin/products?activeOnly=true', { cache: 'no-store' });
        const data = await res.json();
        const list: ProductOption[] = data.products || [];
        setProducts(list);
        if (list.length > 0) {
          setProductId(list[0].id);
          setPointsPerCard(String(list[0].reward_points));
        }
      } finally {
        setLoadingProducts(false);
      }
    })();
  }, []);

  function handleProductChange(id: string) {
    setProductId(id);
    const prod = products.find((p) => p.id === id);
    if (prod) setPointsPerCard(String(prod.reward_points));
  }

  async function handleGenerateSingle(e: FormEvent) {
    e.preventDefault();
    if (generatingSingle || !productId) return;
    setGeneratingSingle(true);
    setError('');
    try {
      const res = await fetch('/api/admin/generate-single', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: productId,
          points_per_card: Number(pointsPerCard),
          batch_ref: batchRef.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to generate scratch card.');
        return;
      }
      setSingleCard(data.card);
    } catch {
      setError('Network error while generating scratch card.');
    } finally {
      setGeneratingSingle(false);
    }
  }

  function downloadSinglePng(card: SingleCard) {
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 400;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#065f46';
    ctx.lineWidth = 8;
    ctx.strokeRect(20, 20, 680, 360);

    ctx.fillStyle = '#065f46';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(card.brand_name || 'LOYALTY REWARD', 360, 82);

    ctx.fillStyle = '#334155';
    ctx.font = '18px sans-serif';
    ctx.fillText(card.product_name, 360, 118);

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(100, 150, 520, 110);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.strokeRect(100, 150, 520, 110);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 42px monospace';
    ctx.fillText(card.code, 360, 220);

    ctx.fillStyle = '#64748b';
    ctx.font = '16px sans-serif';
    ctx.fillText('SCRATCH HERE • CLAIM AT /CLAIM', 360, 300);

    if (showPointsOnCard) {
      ctx.fillStyle = '#b45309';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(`${card.points} Reward Points`, 360, 336);
    }

    ctx.fillStyle = '#94a3b8';
    ctx.font = '14px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`Serial #${card.serial_number}`, 40, 358);
    ctx.textAlign = 'right';
    ctx.fillText(card.batch_code, 680, 358);

    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `scratch-card-${card.serial_number}.png`;
    a.click();
  }

  async function downloadSinglePdf(card: SingleCard) {
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [100, 60] });
    doc.setDrawColor(6, 95, 70);
    doc.setLineWidth(0.8);
    doc.rect(4, 4, 92, 52);

    doc.setFontSize(10);
    doc.setTextColor(6, 95, 70);
    doc.setFont('helvetica', 'bold');
    doc.text(card.brand_name || 'LOYALTY REWARD', 50, 13, { align: 'center' });

    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'normal');
    doc.text(card.product_name, 50, 19, { align: 'center' });

    doc.setFillColor(248, 250, 252);
    doc.rect(12, 23, 76, 16, 'F');
    doc.setFontSize(16);
    doc.setFont('courier', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(card.code, 50, 33.5, { align: 'center' });

    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text('SCRATCH HERE • CLAIM AT /CLAIM', 50, 44.5, { align: 'center' });

    if (showPointsOnCard) {
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(180, 83, 9);
      doc.text(`${card.points} Reward Points`, 50, 49.5, { align: 'center' });
    }

    doc.setFontSize(6);
    doc.setTextColor(148, 163, 184);
    doc.text(`#${card.serial_number}`, 7, 53);
    doc.text(card.batch_code, 93, 53, { align: 'right' });

    doc.save(`scratch-card-${card.serial_number}.pdf`);
  }

  async function runBulkLoop(batchId: string, totalTarget: number, startingCount: number) {
    pauseRef.current = false;
    setBulkStatus('RUNNING');
    setError('');
    let current = startingCount;

    while (current < totalTarget) {
      if (pauseRef.current) {
        setBulkStatus('PAUSED');
        return;
      }
      const chunkSize = Math.min(500, totalTarget - current);
      try {
        const res = await fetch(`/api/admin/batches/${batchId}/generate-chunk`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chunkSize }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data.error || 'Chunk failed. Safe to resume.');
          setBulkStatus('ERROR');
          return;
        }
        current = data.generated_total;
        setGenerated(current);
        if (data.completed || current >= totalTarget) {
          setBulkStatus('COMPLETED');
          return;
        }
      } catch {
        setError('Network interrupted. Click Resume to continue safely.');
        setBulkStatus('ERROR');
        return;
      }
    }
    setBulkStatus('COMPLETED');
  }

  async function handleStartBulk(e: FormEvent) {
    e.preventDefault();
    if (bulkStatus === 'RUNNING') return;
    const finalQty = customQty.trim() ? Number(customQty) : bulkQty;
    if (!Number.isInteger(finalQty) || finalQty < 1 || finalQty > 200000) {
      setError('Quantity must be between 1 and 200,000.');
      return;
    }
    if (!batchName.trim()) {
      setError('Please enter a batch name.');
      return;
    }
    setError('');
    setBulkStatus('RUNNING');
    setGenerated(0);
    setTarget(finalQty);

    const res = await fetch('/api/admin/batches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        product_id: productId,
        quantity: finalQty,
        points_per_card: Number(pointsPerCard),
        batch_name: batchName.trim(),
        manufacturing_ref: batchRef.trim(),
        chunk_size: 500,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Could not create batch.');
      setBulkStatus('IDLE');
      return;
    }
    setActiveBatchId(data.batch.id);
    setActiveBatchCode(data.batch.batch_code);
    await runBulkLoop(data.batch.id, finalQty, 0);
  }

  const pct = target > 0 ? Math.min(100, Math.round((generated / target) * 100)) : 0;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="no-print">
        <h1 className="text-xl font-bold text-slate-900">Scratch Card Generation</h1>
        <p className="text-xs text-slate-500">
          Generate a single unique scratch card instantly, or switch to optional bulk generation.
        </p>
      </div>

      {/* Mode Switch */}
      <div className="no-print inline-flex rounded-xl border border-slate-200 bg-white p-1">
        <button
          type="button"
          onClick={() => {
            setMode('SINGLE');
            setError('');
          }}
          className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
            mode === 'SINGLE' ? 'bg-emerald-800 text-white' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          Single Card (Default)
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('BULK');
            setError('');
          }}
          className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
            mode === 'BULK' ? 'bg-emerald-800 text-white' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          Bulk Generation (Optional)
        </button>
      </div>

      {loadingProducts ? (
        <div className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      ) : products.length === 0 ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800">
          No active products found.{' '}
          <Link href="/admin/products" className="font-semibold underline">
            Add a product first.
          </Link>
        </div>
      ) : mode === 'SINGLE' ? (
        <>
          <form onSubmit={handleGenerateSingle} className="no-print space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">Select Product *</label>
                <select
                  value={productId}
                  onChange={(e) => handleProductChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-emerald-700 focus:outline-none"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.product_name} ({p.pages} Pages — {p.reward_points} pts)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Reward Points</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={pointsPerCard}
                  onChange={(e) => setPointsPerCard(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Batch Reference (Optional)
                </label>
                <input
                  placeholder="e.g. SAMPLE-RUN-1"
                  value={batchRef}
                  onChange={(e) => setBatchRef(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-700 focus:outline-none"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={showPointsOnCard}
                onChange={(e) => setShowPointsOnCard(e.target.checked)}
                className="rounded border-slate-300 text-emerald-700"
              />
              Show reward points on downloaded/printed card (hidden by default)
            </label>

            {error && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">{error}</p>
            )}

            <button
              type="submit"
              disabled={generatingSingle}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-60"
            >
              {generatingSingle ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Generate Scratch Card
            </button>
          </form>

          {singleCard && (
            <div className="rounded-2xl border-2 border-emerald-800/20 bg-white p-6 shadow-sm">
              <div className="mx-auto max-w-md rounded-xl border-2 border-emerald-800 p-6 text-center">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                  {singleCard.brand_name || 'Notebook Reward'}
                </p>
                <p className="mt-1 text-sm font-medium text-slate-700">{singleCard.product_name}</p>

                <div className="my-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-5">
                  <p className="font-mono text-2xl font-bold tracking-[0.16em] text-slate-900">
                    {singleCard.code}
                  </p>
                  <p className="mt-2 text-[10px] font-medium uppercase tracking-widest text-slate-500">
                    Scratch Here • Claim at /claim
                  </p>
                </div>

                {showPointsOnCard && (
                  <p className="mb-3 text-sm font-bold text-amber-700">
                    {singleCard.points} Reward Points
                  </p>
                )}

                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>Serial #{singleCard.serial_number}</span>
                  <span>{singleCard.batch_code}</span>
                </div>
              </div>

              <div className="no-print mt-5 grid grid-cols-2 gap-2 text-xs text-slate-600 sm:grid-cols-4">
                <div>
                  <span className="text-slate-400">Assigned Points</span>
                  <p className="font-bold text-emerald-800">{singleCard.points} pts</p>
                </div>
                <div>
                  <span className="text-slate-400">Status</span>
                  <p className="font-semibold text-emerald-700">{singleCard.status}</p>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400">Generated Date</span>
                  <p className="font-medium text-slate-800">{formatISTDateTime(singleCard.created_at)}</p>
                </div>
              </div>

              <div className="no-print mt-5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => downloadSinglePng(singleCard)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
                >
                  <Download className="h-3.5 w-3.5" /> Download PNG
                </button>
                <button
                  type="button"
                  onClick={() => downloadSinglePdf(singleCard)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <FileText className="h-3.5 w-3.5" /> Download PDF
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Printer className="h-3.5 w-3.5" /> Print
                </button>
                <button
                  type="button"
                  onClick={() => setSingleCard(null)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  Generate Another
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        <form onSubmit={handleStartBulk} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">Select Product *</label>
              <select
                value={productId}
                onChange={(e) => handleProductChange(e.target.value)}
                disabled={bulkStatus === 'RUNNING'}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.product_name} ({p.pages} Pages — {p.reward_points} pts)
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-2 block text-xs font-medium text-slate-700">Bulk Quantity *</label>
              <div className="flex flex-wrap gap-2">
                {BULK_PRESETS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => {
                      setBulkQty(q);
                      setCustomQty('');
                    }}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                      !customQty && bulkQty === q
                        ? 'border-emerald-800 bg-emerald-800 text-white'
                        : 'border-slate-300 bg-white text-slate-700'
                    }`}
                  >
                    {formatNumber(q)}
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={200000}
                  placeholder="Custom"
                  value={customQty}
                  onChange={(e) => setCustomQty(e.target.value)}
                  className="w-28 rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Points per Card *</label>
              <input
                type="number"
                min={1}
                required
                value={pointsPerCard}
                onChange={(e) => setPointsPerCard(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Batch Name *</label>
              <input
                required
                placeholder="e.g. Jan 2027 Run A"
                value={batchName}
                onChange={(e) => setBatchName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
          </div>

          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">{error}</p>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={bulkStatus === 'RUNNING'}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-60"
            >
              {bulkStatus === 'RUNNING' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Boxes className="h-4 w-4" />}
              Generate Bulk Codes
            </button>
            {bulkStatus === 'RUNNING' && (
              <button
                type="button"
                onClick={() => {
                  pauseRef.current = true;
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-3 text-xs font-semibold text-slate-700"
              >
                <PauseCircle className="h-4 w-4" /> Pause
              </button>
            )}
            {(bulkStatus === 'PAUSED' || bulkStatus === 'ERROR') && activeBatchId && (
              <button
                type="button"
                onClick={() => runBulkLoop(activeBatchId, target, generated)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-3 text-xs font-semibold text-white"
              >
                <PlayCircle className="h-4 w-4" /> Resume
              </button>
            )}
          </div>

          {bulkStatus !== 'IDLE' && (
            <div className="space-y-2 border-t border-slate-100 pt-4">
              <div className="flex justify-between text-xs font-semibold text-slate-700">
                <span>{activeBatchCode || 'Processing...'}</span>
                <span>{pct}%</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div className="h-full bg-emerald-800 transition-all" style={{ width: `${pct}%` }} />
              </div>
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>
                  {formatNumber(generated)} / {formatNumber(target)}
                </span>
                {bulkStatus === 'COMPLETED' && (
                  <Link href="/admin/batches" className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Open Batches &amp; Print
                  </Link>
                )}
              </div>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
