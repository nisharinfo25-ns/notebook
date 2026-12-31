'use client';

import { useState, useEffect, FormEvent, useRef } from 'react';
import Link from 'next/link';
import { Boxes, CheckCircle2, Loader2, PauseCircle, PlayCircle, Printer } from 'lucide-react';
import { formatNumber } from '@/lib/format';

interface ProductOption {
  id: string;
  product_code: string;
  product_name: string;
  pages: number;
  reward_points: number;
}

const PRESET_QUANTITIES = [100, 500, 1000, 5000, 10000, 50000, 100000];

export default function GenerateCodesPage() {
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productId, setProductId] = useState('');
  const [quantity, setQuantity] = useState(100);
  const [customQty, setCustomQty] = useState('');
  const [pointsPerCard, setPointsPerCard] = useState('10');
  const [batchName, setBatchName] = useState('');
  const [manufacturingRef, setManufacturingRef] = useState('');
  const [error, setError] = useState('');

  // Generation job state
  const [activeBatchId, setActiveBatchId] = useState<string | null>(null);
  const [activeBatchCode, setActiveBatchCode] = useState('');
  const [generated, setGenerated] = useState(0);
  const [target, setTarget] = useState(0);
  const [status, setStatus] = useState<'IDLE' | 'RUNNING' | 'PAUSED' | 'COMPLETED' | 'ERROR'>('IDLE');
  const pauseRef = useRef(false);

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
    if (prod) {
      setPointsPerCard(String(prod.reward_points));
    }
  }

  async function runGenerationLoop(batchId: string, totalTarget: number, startingCount: number) {
    pauseRef.current = false;
    setStatus('RUNNING');
    setError('');
    let current = startingCount;

    while (current < totalTarget) {
      if (pauseRef.current) {
        setStatus('PAUSED');
        return;
      }

      const chunkSize = totalTarget >= 10000 ? 500 : Math.min(500, totalTarget - current);
      try {
        const res = await fetch(`/api/admin/batches/${batchId}/generate-chunk`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chunkSize }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data.error || 'Chunk failed. You can safely resume from where it stopped.');
          setStatus('ERROR');
          return;
        }

        current = data.generated_total;
        setGenerated(current);

        if (data.completed || current >= totalTarget) {
          setStatus('COMPLETED');
          return;
        }
      } catch {
        setError('Network interrupted. Click Resume to continue safely without duplicates.');
        setStatus('ERROR');
        return;
      }
    }

    setStatus('COMPLETED');
  }

  async function handleStart(e: FormEvent) {
    e.preventDefault();
    if (status === 'RUNNING') return;

    const finalQty = customQty.trim() ? Number(customQty) : quantity;
    if (!productId) {
      setError('Please select a product.');
      return;
    }
    if (!Number.isInteger(finalQty) || finalQty < 1 || finalQty > 200000) {
      setError('Quantity must be an integer between 1 and 200,000.');
      return;
    }
    if (!batchName.trim()) {
      setError('Please enter a batch name.');
      return;
    }

    setError('');
    setStatus('RUNNING');
    setGenerated(0);
    setTarget(finalQty);

    try {
      const res = await fetch('/api/admin/batches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: productId,
          quantity: finalQty,
          points_per_card: Number(pointsPerCard),
          batch_name: batchName.trim(),
          manufacturing_ref: manufacturingRef.trim(),
          chunk_size: 500,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not create batch.');
        setStatus('IDLE');
        return;
      }

      const b = data.batch as { id: string; batch_code: string };
      setActiveBatchId(b.id);
      setActiveBatchCode(b.batch_code);

      await runGenerationLoop(b.id, finalQty, 0);
    } catch {
      setError('Network error while creating batch.');
      setStatus('IDLE');
    }
  }

  const pct = target > 0 ? Math.min(100, Math.round((generated / target) * 100)) : 0;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Bulk Scratch Code Generator</h1>
        <p className="text-xs text-slate-500">
          Generates cryptographically random 12-character unique codes (excluding O, 0, I, 1) using resumable chunk processing.
        </p>
      </div>

      <form onSubmit={handleStart} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700">Select Product *</label>
            {loadingProducts ? (
              <div className="h-10 animate-pulse rounded-xl bg-slate-100" />
            ) : products.length === 0 ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                No active products found.{' '}
                <Link href="/admin/products" className="font-semibold underline">
                  Create a product first.
                </Link>
              </div>
            ) : (
              <select
                value={productId}
                onChange={(e) => handleProductChange(e.target.value)}
                disabled={status === 'RUNNING'}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-emerald-700 focus:outline-none"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.product_name} ({p.pages} Pages — Default {p.reward_points} pts)
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="sm:col-span-2">
            <label className="mb-2 block text-xs font-medium text-slate-700">Quantity *</label>
            <div className="flex flex-wrap gap-2">
              {PRESET_QUANTITIES.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={status === 'RUNNING'}
                  onClick={() => {
                    setQuantity(q);
                    setCustomQty('');
                  }}
                  className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                    !customQty && quantity === q
                      ? 'border-emerald-800 bg-emerald-800 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {formatNumber(q)}
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={200000}
                placeholder="Custom qty"
                value={customQty}
                disabled={status === 'RUNNING'}
                onChange={(e) => setCustomQty(e.target.value)}
                className="w-32 rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-emerald-700 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Points per Scratch Card *
            </label>
            <input
              type="number"
              min={1}
              required
              value={pointsPerCard}
              disabled={status === 'RUNNING'}
              onChange={(e) => setPointsPerCard(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-700 focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-slate-400">Stored as a permanent snapshot for this batch.</p>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Batch Name *</label>
            <input
              required
              placeholder="e.g. Jan 2027 Production Run A"
              value={batchName}
              disabled={status === 'RUNNING'}
              onChange={(e) => setBatchName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Manufacturing Reference (Optional)
            </label>
            <input
              placeholder="e.g. LINE-2 / SHIFT-B / PO-4421"
              value={manufacturingRef}
              disabled={status === 'RUNNING'}
              onChange={(e) => setManufacturingRef(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={status === 'RUNNING' || products.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
          >
            {status === 'RUNNING' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Boxes className="h-4 w-4" />
            )}
            Generate Scratch Codes
          </button>

          {status === 'RUNNING' && (
            <button
              type="button"
              onClick={() => {
                pauseRef.current = true;
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <PauseCircle className="h-4 w-4" /> Pause
            </button>
          )}

          {(status === 'PAUSED' || status === 'ERROR') && activeBatchId && (
            <button
              type="button"
              onClick={() => runGenerationLoop(activeBatchId, target, generated)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-3 text-sm font-semibold text-white hover:bg-amber-700"
            >
              <PlayCircle className="h-4 w-4" /> Resume Generation
            </button>
          )}
        </div>
      </form>

      {/* Progress Panel */}
      {status !== 'IDLE' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-bold text-slate-900">
                {status === 'COMPLETED'
                  ? 'Batch Generation Complete!'
                  : status === 'RUNNING'
                  ? 'Generating Unique Scratch Codes...'
                  : status === 'PAUSED'
                  ? 'Generation Paused'
                  : 'Generation Interrupted'}
              </p>
              {activeBatchCode && (
                <p className="text-xs text-slate-500">Batch ID: {activeBatchCode}</p>
              )}
            </div>
            <span className="text-lg font-bold text-emerald-800 tabular-nums">{pct}%</span>
          </div>

          <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full transition-all duration-300 ${
                status === 'COMPLETED' ? 'bg-emerald-600' : status === 'ERROR' ? 'bg-red-500' : 'bg-emerald-800'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>
              Generated: <strong>{formatNumber(generated)}</strong> / {formatNumber(target)}
            </span>
            <span>No expiry • AES-256-GCM encrypted &amp; SHA-256 hashed</span>
          </div>

          {status === 'COMPLETED' && (
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="h-4 w-4" /> All codes saved safely
              </span>
              <Link
                href="/admin/batches"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
              >
                <Printer className="h-3.5 w-3.5" /> Open Batch &amp; Print Cards
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
