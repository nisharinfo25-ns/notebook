export const IST_TIMEZONE = 'Asia/Kolkata';

export function formatISTDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

export function formatISTDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  // Indian DD-MM-YYYY format
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(date);
  const d = parts.find((p) => p.type === 'day')?.value || '';
  const m = parts.find((p) => p.type === 'month')?.value || '';
  const y = parts.find((p) => p.type === 'year')?.value || '';
  return `${d}-${m}-${y}`;
}

export function formatISTTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

/** Mask customer code for unverified mobile-number-only display (e.g. CUS***001) */
export function maskCustomerCode(code: string | null | undefined): string {
  if (!code) return 'CUS***';
  if (code.length <= 6) return `${code.slice(0, 3)}***`;
  return `${code.slice(0, 3)}***${code.slice(-3)}`;
}

/** Mask E.164 Indian mobile number (e.g. +91 ••••• •3210) */
export function maskMobileNumber(mobile: string | null | undefined): string {
  if (!mobile) return '+91 ••••• •••••';
  const digits = mobile.replace(/\D/g, '');
  const national = digits.slice(-10);
  if (national.length !== 10) return '•••••';
  return `+91 ••••• •${national.slice(-4)}`;
}

export function formatNumber(n: number | null | undefined): string {
  return new Intl.NumberFormat('en-IN').format(n ?? 0);
}

export function formatINR(amount: number | null | undefined): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amount ?? 0);
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return req.headers.get('x-real-ip') || 'unknown';
}
