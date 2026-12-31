import { NextResponse } from 'next/server';
import { clearCustomerCookies } from '@/lib/session';

export const runtime = 'nodejs';

export async function POST() {
  const res = NextResponse.json({ success: true });
  clearCustomerCookies(res);
  return res;
}
