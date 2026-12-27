'use client';

import React, { useEffect, useState } from 'react';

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

/**
 * Computes normalized arc progress (0..1) and SVG coordinates (cx, cy)
 * for the Sun (06:00 -> 18:30) or Moon (18:30 -> 06:00).
 */
export function computeCelestialPosition(minutesOfDay: number): {
  isSun: boolean;
  progress: number;
  cx: number;
  cy: number;
} {
  const safeMin = ((minutesOfDay % 1440) + 1440) % 1440;
  const SUNRISE = 6 * 60;      // 06:00 (360)
  const SUNSET = 18 * 60 + 30; // 18:30 (1110)

  let isSun = false;
  let progress = 0;

  if (safeMin >= SUNRISE && safeMin < SUNSET) {
    isSun = true;
    progress = (safeMin - SUNRISE) / (SUNSET - SUNRISE);
  } else {
    isSun = false;
    const nightLen = 1440 - (SUNSET - SUNRISE); // 690 min
    const elapsed = safeMin >= SUNSET ? safeMin - SUNSET : safeMin + (1440 - SUNSET);
    progress = Math.max(0, Math.min(1, elapsed / nightLen));
  }

  // Smooth horizontal sweep & parabolic zenith arc across viewBox 360x190
  const startX = 28;
  const endX = 332;
  const horizonY = 104;
  const peakHeight = 76;
  const cx = Math.round(startX + (endX - startX) * progress);
  const cy = Math.round(horizonY - 4 * peakHeight * progress * (1 - progress));

  return { isSun, progress, cx, cy };
}

interface DynamicSkyBannerProps {
  phase: DayPhase;
  skyOverride?: string;
  children: React.ReactNode;
}

/**
 * Adaptive flat layered SVG scene where the Sun & Moon genuinely travel
 * across the sky arc based on live clock time.
 * Strictly flat solid colors — ZERO gradients, ZERO orbs, ZERO blurs.
 */
export function DynamicSkyBanner({ phase, skyOverride, children }: DynamicSkyBannerProps) {
  const t = PHASE_THEMES[phase];
  const [minutesNow, setMinutesNow] = useState<number>(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });

  useEffect(() => {
    const tick = () => {
      const d = new Date();
      setMinutesNow(d.getHours() * 60 + d.getMinutes());
    };
    tick();
    const id = window.setInterval(tick, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const body = computeCelestialPosition(minutesNow);
  const skyBg = skyOverride && !t.isDark ? skyOverride : t.sky;

  return (
    <div
      className="relative overflow-hidden rounded-[2rem] border p-4 transition-colors duration-500"
      style={{ backgroundColor: skyBg, borderColor: t.hillBack }}
    >
      {/* Flat SVG Sky, Arc Path, Moving Sun/Moon & Horizon Artwork */}
      <svg
        viewBox="0 0 360 190"
        preserveAspectRatio="xMidYMax slice"
        className="pointer-events-none absolute inset-0 w-full h-full"
        aria-hidden="true"
      >
        {/* Subtle dashed sky arc guide */}
        <path
          d="M28 104 Q180 -48 332 104"
          fill="none"
          stroke={t.isDark ? '#FAF6F1' : t.accent}
          strokeWidth="1"
          strokeDasharray="4 6"
          opacity={t.isDark ? 0.16 : 0.22}
        />

        {body.isSun ? (
          <>
            {/* Flat cloud silhouettes */}
            <g fill="#FFFFFF" opacity={phase === 'evening' ? 0.45 : 0.68}>
              <rect x="44" y="34" width="46" height="10" rx="5" />
              <rect x="54" y="28" width="26" height="10" rx="5" />
              <rect x="252" y="54" width="38" height="8" rx="4" />
              <rect x="260" y="49" width="22" height="8" rx="4" />
            </g>

            {/* Moving flat geometric Sun + rays */}
            <g transform={`translate(${body.cx}, ${body.cy})`}>
              {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                <rect
                  key={deg}
                  x="-1.6"
                  y="-24"
                  width="3.2"
                  height="6"
                  rx="1.6"
                  fill={t.bodyColor}
                  opacity="0.72"
                  transform={`rotate(${deg})`}
                />
              ))}
              <circle cx="0" cy="0" r="14" fill={t.bodyColor} />
            </g>
          </>
        ) : (
          <>
            {/* Flat night stars */}
            <circle cx="52" cy="30" r="1.8" fill="#FAF6F1" opacity="0.85" />
            <circle cx="110" cy="22" r="1.4" fill="#FAF6F1" opacity="0.6" />
            <circle cx="176" cy="34" r="1.6" fill="#FAF6F1" opacity="0.7" />
            <circle cx="232" cy="18" r="2" fill="#FAF6F1" opacity="0.8" />
            <circle cx="308" cy="48" r="1.5" fill="#FAF6F1" opacity="0.65" />
            <circle cx="82" cy="64" r="1.3" fill="#FAF6F1" opacity="0.55" />

            {/* Moving flat Crescent Moon */}
            <g transform={`translate(${body.cx}, ${body.cy})`}>
              <circle cx="0" cy="0" r="14" fill={t.bodyColor} />
              <circle cx="6" cy="-4" r="12" fill={skyBg} />
            </g>
          </>
        )}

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
