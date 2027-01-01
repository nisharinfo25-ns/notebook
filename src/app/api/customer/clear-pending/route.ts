import { NextResponse } from 'next/server';
import { clearPendingClaimCookie, clearPendingMobileCookie } from '@/lib/session';

export const runtime = 'nodejs';

export async function POST() {
  const res = NextResponse.json({ success: true });
  clearPendingClaimCookie(res);
  clearPendingMobileCookie(res);
  return res;
}
