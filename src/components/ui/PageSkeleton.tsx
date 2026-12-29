'use client';

import React from 'react';

interface PageSkeletonProps {
  bgClass?: string;
  cardClass?: string;
  barClass?: string;
  heroHeightClass?: string;
  rows?: number;
}

/**
 * Flat, CLS-safe skeleton loader with explicit reserved heights so layouts
 * never jump when IndexedDB finishes hydrating.
 */
export function PageSkeleton({
  bgClass = 'bg-[#FAF6F1]',
  cardClass = 'bg-white border border-[#E5D7C8]',
  barClass = 'bg-[#EAE0D5]',
  heroHeightClass = 'h-40',
  rows = 3,
}: PageSkeletonProps) {
  return (
    <div className={`min-h-screen ${bgClass} px-4 pt-4 pb-28 space-y-3.5`} aria-busy="true" aria-label="Loading">
      <div className={`${cardClass} ${heroHeightClass} rounded-3xl p-5 flex flex-col justify-between animate-pulse`}>
        <div className={`h-3 w-28 rounded-full ${barClass}`} />
        <div className={`h-9 w-36 rounded-xl ${barClass}`} />
        <div className="grid grid-cols-3 gap-2">
          <div className={`h-11 rounded-2xl ${barClass}`} />
          <div className={`h-11 rounded-2xl ${barClass}`} />
          <div className={`h-11 rounded-2xl ${barClass}`} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className={`${cardClass} h-12 rounded-2xl animate-pulse`} />
        <div className={`${cardClass} h-12 rounded-2xl animate-pulse`} />
      </div>

      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className={`${cardClass} rounded-2xl p-4 flex items-center gap-3 animate-pulse`}
        >
          <div className={`w-10 h-10 rounded-xl shrink-0 ${barClass}`} />
          <div className="flex-1 space-y-2">
            <div className={`h-3.5 w-2/3 rounded-full ${barClass}`} />
            <div className={`h-2.5 w-1/3 rounded-full ${barClass}`} />
          </div>
          <div className={`h-4 w-14 rounded-full ${barClass}`} />
        </div>
      ))}
    </div>
  );
}
