'use client';

import React from 'react';

interface LuminaLogoProps {
  size?: number;
  className?: string;
  showText?: boolean;
  textColor?: string;
}

/**
 * Clean flat geometric HeyPal mark (stylized H) in warm light-brown coffee & cream.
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
        <rect x="4" y="4" width="88" height="88" rx="22" fill="#7A543B" stroke="#62422E" strokeWidth="2" />
        <rect x="24" y="24" width="13" height="48" rx="6.5" fill="#FAF6F1" />
        <rect x="59" y="24" width="13" height="48" rx="6.5" fill="#FAF6F1" />
        <rect x="29" y="42" width="38" height="12" rx="6" fill="#E4C6A8" />
      </svg>

      {showText && (
        <div className="flex flex-col justify-center leading-none">
          <span className={`font-display font-bold text-xl tracking-tight ${textColor}`}>HeyPal</span>
          <span className="text-[11px] font-medium text-[#8C6A50] mt-0.5">Daily Companion</span>
        </div>
      )}
    </div>
  );
}
