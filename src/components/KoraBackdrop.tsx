'use client';

import React from 'react';
import { KORA_BACKDROPS } from '@/lib/koraStore';

interface KoraBackdropProps {
  backdropId?: string;
  className?: string;
  children?: React.ReactNode;
}

/**
 * Flat solid-color illustrated room backdrops behind the buddy avatar.
 * Strictly flat shapes — ZERO gradients, ZERO orbs, ZERO blurs.
 */
export function KoraBackdrop({ backdropId = 'none', className = '', children }: KoraBackdropProps) {
  const meta = KORA_BACKDROPS.find((b) => b.id === backdropId) || KORA_BACKDROPS[0];

  const renderScene = () => {
    switch (meta.id) {
      case 'coffee_desk':
        return (
          <svg
            viewBox="0 0 320 120"
            preserveAspectRatio="xMidYMid slice"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <rect width="320" height="120" fill="#F2E7D8" />
            {/* Wall shelf */}
            <rect x="28" y="34" width="76" height="5" rx="2" fill="#B58E6B" />
            <rect x="36" y="18" width="12" height="16" rx="2" fill="#6F4E37" />
            <rect x="52" y="21" width="9" height="13" rx="2" fill="#2A6B4F" />
            <rect x="65" y="16" width="10" height="18" rx="2" fill="#C49A6C" />
            {/* Desk surface */}
            <rect x="0" y="92" width="320" height="28" fill="#D9BFA0" />
            <rect x="0" y="90" width="320" height="4" fill="#BFA07E" />
            {/* Coffee mug */}
            <rect x="250" y="72" width="22" height="20" rx="4" fill="#FAF6F1" stroke="#8C6246" strokeWidth="2.5" />
            <path d="M272 76 H277 A4 4 0 0 1 277 86 H272" fill="none" stroke="#8C6246" strokeWidth="2.5" />
            <path d="M256 67 Q254 62 257 59" fill="none" stroke="#B58E6B" strokeWidth="2" strokeLinecap="round" />
            <path d="M265 66 Q263 61 266 57" fill="none" stroke="#B58E6B" strokeWidth="2" strokeLinecap="round" />
            {/* Small plant */}
            <rect x="26" y="75" width="20" height="17" rx="3" fill="#B56338" />
            <path d="M36 75 V58" stroke="#2A6B4F" strokeWidth="2.5" strokeLinecap="round" />
            <ellipse cx="29" cy="63" rx="7" ry="4" transform="rotate(-24 29 63)" fill="#3F8260" />
            <ellipse cx="43" cy="60" rx="7" ry="4" transform="rotate(24 43 60)" fill="#2A6B4F" />
          </svg>
        );
      case 'window':
        return (
          <svg
            viewBox="0 0 320 120"
            preserveAspectRatio="xMidYMid slice"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <rect width="320" height="120" fill="#EAF1F4" />
            {/* Window frame */}
            <rect x="200" y="12" width="96" height="72" rx="6" fill="#C9DFE9" stroke="#7A9BAD" strokeWidth="4" />
            <line x1="248" y1="12" x2="248" y2="84" stroke="#7A9BAD" strokeWidth="3.5" />
            <line x1="200" y1="48" x2="296" y2="48" stroke="#7A9BAD" strokeWidth="3.5" />
            {/* Distant flat roof & cloud band */}
            <rect x="210" y="22" width="28" height="8" rx="4" fill="#FAFBFD" />
            <rect x="256" y="59" width="32" height="23" fill="#8FB0C2" />
            {/* Windowsill & curtains */}
            <rect x="192" y="84" width="112" height="6" rx="2" fill="#8D7B6C" />
            <rect x="18" y="0" width="22" height="120" fill="#D5E3EA" />
            <rect x="0" y="100" width="320" height="20" fill="#D6C6B2" />
          </svg>
        );
      case 'terrace':
        return (
          <svg
            viewBox="0 0 320 120"
            preserveAspectRatio="xMidYMid slice"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <rect width="320" height="120" fill="#F5EADE" />
            {/* Flat sky band */}
            <rect x="0" y="0" width="320" height="58" fill="#EBD3B9" />
            {/* Distant flat hills */}
            <path d="M0 64 L54 44 L112 64 Z" fill="#C89F7B" />
            <path d="M180 64 L248 38 L320 64 Z" fill="#BA8E6A" />
            {/* Terrace railing */}
            <rect x="0" y="64" width="320" height="5" fill="#7A543B" />
            <rect x="24" y="69" width="5" height="25" fill="#8C6246" />
            <rect x="74" y="69" width="5" height="25" fill="#8C6246" />
            <rect x="240" y="69" width="5" height="25" fill="#8C6246" />
            <rect x="290" y="69" width="5" height="25" fill="#8C6246" />
            {/* Terracotta tile floor */}
            <rect x="0" y="94" width="320" height="26" fill="#C68B66" />
            <line x1="0" y1="94" x2="320" y2="94" stroke="#9E6340" strokeWidth="2.5" />
          </svg>
        );
      case 'night_lamp':
        return (
          <svg
            viewBox="0 0 320 120"
            preserveAspectRatio="xMidYMid slice"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <rect width="320" height="120" fill="#23202A" />
            {/* Window stars (tiny flat squares/dots) */}
            <rect x="26" y="16" width="58" height="48" rx="4" fill="#181621" stroke="#464059" strokeWidth="3" />
            <rect x="40" y="26" width="4" height="4" rx="1" fill="#E8D29E" />
            <rect x="66" y="34" width="3" height="3" rx="1" fill="#E8D29E" />
            <rect x="52" y="48" width="3" height="3" rx="1" fill="#C4B6DF" />
            {/* Flat desk lamp */}
            <rect x="260" y="40" width="5" height="52" fill="#807596" />
            <rect x="246" y="88" width="32" height="5" rx="2" fill="#63587A" />
            <path d="M242 42 L252 20 H272 L282 42 Z" fill="#E8A95A" />
            {/* Subtle flat cone (solid low opacity, no gradient) */}
            <path d="M244 42 L222 92 H302 L280 42 Z" fill="#E8A95A" opacity="0.12" />
            {/* Night desk */}
            <rect x="0" y="92" width="320" height="28" fill="#322C3D" />
            <rect x="0" y="92" width="320" height="3" fill="#4B435B" />
          </svg>
        );
      case 'garden':
        return (
          <svg
            viewBox="0 0 320 120"
            preserveAspectRatio="xMidYMid slice"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <rect width="320" height="120" fill="#E7F1E8" />
            {/* Flat picket fence */}
            <rect x="0" y="70" width="320" height="4" fill="#B9CCB8" />
            <rect x="20" y="56" width="12" height="36" rx="2" fill="#D5E3D5" />
            <rect x="44" y="56" width="12" height="36" rx="2" fill="#D5E3D5" />
            <rect x="264" y="56" width="12" height="36" rx="2" fill="#D5E3D5" />
            <rect x="288" y="56" width="12" height="36" rx="2" fill="#D5E3D5" />
            {/* Bushes */}
            <rect x="8" y="74" width="60" height="26" rx="13" fill="#5D926B" />
            <rect x="252" y="72" width="64" height="28" rx="14" fill="#4A7E59" />
            {/* Small flat blossoms */}
            <rect x="24" y="80" width="6" height="6" rx="3" fill="#E8A26B" />
            <rect x="48" y="84" width="5" height="5" rx="2.5" fill="#FAF6F1" />
            <rect x="276" y="79" width="6" height="6" rx="3" fill="#FAF6F1" />
            {/* Lawn */}
            <rect x="0" y="92" width="320" height="28" fill="#7AAE85" />
            <rect x="0" y="92" width="320" height="3" fill="#63966E" />
          </svg>
        );
      default:
        return null;
    }
  };

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border ${className}`}
      style={{ backgroundColor: meta.bg, borderColor: meta.border }}
    >
      {renderScene()}
      <div className="relative z-10">{children}</div>
    </div>
  );
}
