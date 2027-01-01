'use client';

import { useState, useEffect } from 'react';
import { Check, Copy, Download, FileText, Printer, QrCode } from 'lucide-react';

export default function CommonQrCodePage() {
  const [targetUrl, setTargetUrl] = useState('');
  const [pngDataUrl, setPngDataUrl] = useState('');
  const [svgMarkup, setSvgMarkup] = useState('');
  const [companyName, setCompanyName] = useState('Apex Notebooks Pvt. Ltd.');
  const [copied, setCopied] = useState(false);

  const isLocalUrl =
    targetUrl.includes('localhost') ||
    targetUrl.includes('127.0.0.1') ||
    targetUrl.includes('.local');

  async function handleCopyLink() {
    if (!targetUrl) return;
    await navigator.clipboard.writeText(targetUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  useEffect(() => {
    const envUrl = process.env.NEXT_PUBLIC_SITE_URL;
    const fallbackOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://yourdomain.com';
    setTargetUrl(`${(envUrl || fallbackOrigin).replace(/\/$/, '')}/claim`);

    fetch('/api/admin/settings', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d.settings?.company_name) setCompanyName(d.settings.company_name);
        if (d.settings?.production_domain) {
          const dom = d.settings.production_domain.replace(/\/$/, '');
          setTargetUrl(dom.startsWith('http') ? `${dom}/claim` : `https://${dom}/claim`);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!targetUrl) return;
    (async () => {
      const QRCode = (await import('qrcode')).default;
      const [png, svg] = await Promise.all([
        QRCode.toDataURL(targetUrl, {
          width: 1024,
          margin: 2,
          color: { dark: '#064e3b', light: '#ffffff' },
          errorCorrectionLevel: 'H',
        }),
        QRCode.toString(targetUrl, {
          type: 'svg',
          margin: 2,
          color: { dark: '#064e3b', light: '#ffffff' },
          errorCorrectionLevel: 'H',
        }),
      ]);
      setPngDataUrl(png);
      setSvgMarkup(svg);
    })();
  }, [targetUrl]);

  async function logQrExport(format: 'QR_PNG' | 'QR_SVG' | 'QR_PDF') {
    await fetch('/api/admin/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format, url: targetUrl }),
    }).catch(() => {});
  }

  function downloadPng() {
    if (!pngDataUrl) return;
    const a = document.createElement('a');
    a.href = pngDataUrl;
    a.download = 'common-notebook-qr.png';
    a.click();
    logQrExport('QR_PNG');
  }

  function downloadSvg() {
    if (!svgMarkup) return;
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'common-notebook-qr.svg';
    a.click();
    URL.revokeObjectURL(url);
    logQrExport('QR_SVG');
  }

  async function downloadPdf() {
    if (!pngDataUrl) return;
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    doc.setFontSize(22);
    doc.setTextColor(6, 78, 59);
    doc.text(companyName, 105, 42, { align: 'center' });
    doc.setFontSize(13);
    doc.setTextColor(71, 85, 105);
    doc.text('Scan to Claim Your Notebook Reward Points', 105, 53, { align: 'center' });
    doc.addImage(pngDataUrl, 'PNG', 55, 68, 100, 100);
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(targetUrl, 105, 180, { align: 'center' });
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('Permanent Common QR Code • Print on all notebooks', 105, 190, { align: 'center' });
    doc.save('common-notebook-qr.pdf');
    logQrExport('QR_PDF');
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="no-print">
        <h1 className="text-xl font-bold text-slate-900">Common QR Code Management</h1>
        <p className="text-xs text-slate-500">
          One permanent QR code for ALL notebooks. Contains only the public /claim URL — no secrets or customer data.
        </p>
      </div>

      <div className="no-print rounded-2xl border border-slate-200 bg-white p-5">
        <label className="mb-1.5 block text-xs font-medium text-slate-700">
          Permanent Claim URL (set NEXT_PUBLIC_SITE_URL or update in Settings)
        </label>
        <div className="flex gap-2">
          <input
            type="url"
            value={targetUrl}
            onChange={(e) => setTargetUrl(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-xs text-slate-800 focus:border-emerald-700 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex flex-shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy Link'}
          </button>
        </div>
        {isLocalUrl ? (
          <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-[11px] font-medium text-red-700">
            Warning: Do NOT print a QR code pointing to localhost. Configure your stable production domain first.
          </p>
        ) : (
          <p className="mt-2 text-[11px] text-amber-700">
            Important: Confirm your stable production domain before factory printing.
          </p>
        )}
      </div>

      <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <p className="text-lg font-bold text-emerald-900">{companyName}</p>
        <p className="mt-1 text-xs text-slate-500">Scan to Claim Reward Points</p>

        <div className="my-6 rounded-2xl border-2 border-emerald-800/15 bg-white p-4">
          {pngDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={pngDataUrl} alt="Common Notebook QR Code" className="h-60 w-60" />
          ) : (
            <div className="flex h-60 w-60 items-center justify-center text-slate-300">
              <QrCode className="h-16 w-16" />
            </div>
          )}
        </div>

        <p className="font-mono text-xs font-medium text-slate-700">{targetUrl}</p>

        <div className="no-print mt-6 flex flex-wrap justify-center gap-2.5">
          <button
            type="button"
            onClick={downloadPng}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900"
          >
            <Download className="h-3.5 w-3.5" /> Download PNG
          </button>
          <button
            type="button"
            onClick={downloadSvg}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" /> Download SVG
          </button>
          <button
            type="button"
            onClick={downloadPdf}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FileText className="h-3.5 w-3.5" /> Download PDF
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" /> Print
          </button>
        </div>
      </div>
    </div>
  );
}
