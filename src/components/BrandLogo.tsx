'use client';

import Image from 'next/image';
import { BookOpen } from 'lucide-react';

interface BrandLogoProps {
  companyName: string;
  logoUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
}

export function BrandLogo({ companyName, logoUrl, size = 'md' }: BrandLogoProps) {
  const dims =
    size === 'lg'
      ? 'h-16 w-16'
      : size === 'sm'
      ? 'h-9 w-9'
      : 'h-12 w-12';

  const iconDims =
    size === 'lg'
      ? 'h-8 w-8'
      : size === 'sm'
      ? 'h-5 w-5'
      : 'h-6 w-6';

  if (logoUrl) {
    return (
      <div className={`relative ${dims} overflow-hidden rounded-xl border border-emerald-100 bg-white shadow-sm flex-shrink-0`}>
        <Image
          src={logoUrl}
          alt={companyName}
          fill
          className="object-contain p-1"
          unoptimized
        />
      </div>
    );
  }

  return (
    <div
      className={`${dims} flex items-center justify-center rounded-xl bg-emerald-800 text-amber-300 shadow-sm flex-shrink-0`}
      aria-hidden="true"
    >
      <BookOpen className={iconDims} strokeWidth={2} />
    </div>
  );
}
