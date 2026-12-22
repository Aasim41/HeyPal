'use client';

import React from 'react';

interface LuminaLogoProps {
  size?: number;
  className?: string;
  showText?: boolean;
  textColor?: string;
}

/**
 * HeyPal Concept 3 — Bold P + Spark mark in forest-sage (#2A6B4F), cream (#FAF6F1), and sunlit amber (#E89B4C).
 */
export function LuminaLogo({
  size = 40,
  className = '',
  showText = false,
  textColor = 'text-[#3F2C21]',
}: LuminaLogoProps) {
  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg width={size} height={size} viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0" aria-label="HeyPal logo">
        <rect width="96" height="96" rx="24" fill="#2A6B4F" />
        <rect x="24" y="20" width="14" height="56" rx="7" fill="#FAF6F1" />
        <rect x="31" y="20" width="22" height="48" fill="#FAF6F1" />
        <circle cx="53" cy="44" r="24" fill="#FAF6F1" />
        <rect x="38" y="34" width="15" height="20" fill="#2A6B4F" />
        <circle cx="53" cy="44" r="10" fill="#2A6B4F" />
        <circle cx="67" cy="70" r="10.5" fill="#2A6B4F" />
        <circle cx="67" cy="70" r="8" fill="#E89B4C" />
      </svg>

      {showText && (
        <div className="flex flex-col justify-center leading-none">
          <span className={`font-display font-bold text-xl tracking-tight ${textColor}`}>HeyPal</span>
          <span className="text-[11px] font-medium text-[#2A6B4F] mt-0.5">Daily Companion</span>
        </div>
      )}
    </div>
  );
}
