'use client';

import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';

export type DayPhase = 'morning' | 'afternoon' | 'evening' | 'night';

export interface PhaseTheme {
  phase: DayPhase;
  label: string;
  sky: string;
  hillBack: string;
  hillFront: string;
  bodyColor: string;
  text: string;
  subText: string;
  cardBg: string;
  cardBorder: string;
  accent: string;
  ringTrack: string;
  isDark: boolean;
}

export function getDayPhase(hour: number): DayPhase {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 20) return 'evening';
  return 'night';
}

export const PHASE_THEMES: Record<DayPhase, PhaseTheme> = {
  morning: {
    phase: 'morning',
    label: 'Morning',
    sky: '#FCEBD5',
    hillBack: '#F1CFA4',
    hillFront: '#E5B784',
    bodyColor: '#E89B4C',
    text: '#3F2C21',
    subText: '#7D5C43',
    cardBg: 'rgba(255, 255, 255, 0.72)',
    cardBorder: '#E9CFAF',
    accent: '#B5673B',
    ringTrack: '#F0DCC2',
    isDark: false,
  },
  afternoon: {
    phase: 'afternoon',
    label: 'Afternoon',
    sky: '#E7F3FA',
    hillBack: '#CDE2F0',
    hillFront: '#B6D3E6',
    bodyColor: '#DF9B35',
    text: '#203647',
    subText: '#4F6C82',
    cardBg: 'rgba(255, 255, 255, 0.78)',
    cardBorder: '#C7DFEE',
    accent: '#2B6C94',
    ringTrack: '#D3E6F2',
    isDark: false,
  },
  evening: {
    phase: 'evening',
    label: 'Evening',
    sky: '#F6E0CE',
    hillBack: '#E4B796',
    hillFront: '#CE9771',
    bodyColor: '#C96A39',
    text: '#3A2216',
    subText: '#754C36',
    cardBg: 'rgba(255, 255, 255, 0.72)',
    cardBorder: '#E6C3A8',
    accent: '#AD5730',
    ringTrack: '#ECCEBA',
    isDark: false,
  },
  night: {
    phase: 'night',
    label: 'Night',
    sky: '#252A3D',
    hillBack: '#1D2232',
    hillFront: '#151925',
    bodyColor: '#F5E7CC',
    text: '#FAF6F1',
    subText: '#B8BFD4',
    cardBg: 'rgba(255, 255, 255, 0.1)',
    cardBorder: 'rgba(255, 255, 255, 0.16)',
    accent: '#E6B980',
    ringTrack: 'rgba(255, 255, 255, 0.18)',
    isDark: true,
  },
};

interface DynamicSkyBannerProps {
  phase: DayPhase;
  children: React.ReactNode;
}

/**
 * Adaptive flat layered SVG scene that shifts across Morning, Afternoon, Evening, and Night.
 * Solid flat colors only — zero gradients, zero orbs, zero blur glows.
 */
export function DynamicSkyBanner({ phase, children }: DynamicSkyBannerProps) {
  const t = PHASE_THEMES[phase];
  const floatRef = useRef<SVGGElement>(null);

  useEffect(() => {
    if (!floatRef.current) return;
    const ctx = gsap.context(() => {
      gsap.to(floatRef.current, {
        x: 6,
        duration: 5.5,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
    }, floatRef);
    return () => ctx.revert();
  }, [phase]);

  return (
    <div
      className="relative overflow-hidden rounded-[2rem] border p-4 transition-colors duration-500"
      style={{ backgroundColor: t.sky, borderColor: t.hillBack }}
    >
      {/* Flat SVG Sky & Horizon Artwork */}
      <svg
        viewBox="0 0 360 190"
        preserveAspectRatio="xMidYMax slice"
        className="pointer-events-none absolute inset-0 w-full h-full"
        aria-hidden="true"
      >
        <g ref={floatRef}>
          {phase === 'night' ? (
            <>
              <circle cx="290" cy="40" r="16" fill={t.bodyColor} />
              <circle cx="297" cy="35" r="14" fill={t.sky} />
              <circle cx="52" cy="30" r="1.8" fill="#FAF6F1" opacity="0.85" />
              <circle cx="110" cy="22" r="1.4" fill="#FAF6F1" opacity="0.6" />
              <circle cx="176" cy="34" r="1.6" fill="#FAF6F1" opacity="0.7" />
              <circle cx="232" cy="18" r="2" fill="#FAF6F1" opacity="0.8" />
              <circle cx="332" cy="64" r="1.5" fill="#FAF6F1" opacity="0.65" />
            </>
          ) : (
            <>
              {/* Sun disc positioned naturally by time of day */}
              <circle
                cx={phase === 'morning' ? 286 : phase === 'afternoon' ? 268 : 292}
                cy={phase === 'morning' ? 88 : phase === 'afternoon' ? 40 : 108}
                r={phase === 'afternoon' ? 18 : 22}
                fill={t.bodyColor}
              />
              {/* Flat cloud silhouettes */}
              <g fill="#FFFFFF" opacity={phase === 'evening' ? 0.45 : 0.65}>
                <rect x="44" y="24" width="46" height="10" rx="5" />
                <rect x="54" y="18" width="26" height="10" rx="5" />
                <rect x="190" y="34" width="38" height="8" rx="4" />
                <rect x="198" y="29" width="22" height="8" rx="4" />
              </g>
            </>
          )}
        </g>

        {/* Flat layered horizon hills */}
        <path
          d="M0 132 Q92 98 188 126 T360 118 L360 190 L0 190 Z"
          fill={t.hillBack}
          opacity="0.7"
        />
        <path
          d="M0 154 Q112 124 224 148 T360 138 L360 190 L0 190 Z"
          fill={t.hillFront}
          opacity="0.55"
        />
      </svg>

      {/* Foreground interactive content */}
      <div className="relative z-10">{children}</div>
    </div>
  );
}
