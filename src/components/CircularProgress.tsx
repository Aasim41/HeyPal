'use client';

import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';

interface CircularProgressProps {
  value: number;          // 0..100
  size?: number;
  strokeWidth?: number;
  color: string;
  trackColor?: string;
  label?: string;
  sublabel?: string;
  className?: string;
  children?: React.ReactNode;
}

/**
 * Clean flat SVG circular progress ring animated with GSAP.
 * Zero gradients, zero glows.
 */
export function CircularProgress({
  value,
  size = 84,
  strokeWidth = 7,
  color,
  trackColor = '#E7DDD3',
  label,
  sublabel,
  className = '',
  children,
}: CircularProgressProps) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const targetOffset = circumference * (1 - clamped / 100);
  const circleRef = useRef<SVGCircleElement>(null);

  useEffect(() => {
    if (!circleRef.current) return;
    gsap.to(circleRef.current, {
      strokeDashoffset: targetOffset,
      duration: 0.75,
      ease: 'power3.out',
    });
  }, [targetOffset]);

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          ref={circleRef}
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-1">
        {children ?? (
          <>
            {label && (
              <span className="font-display font-bold text-[#2B1D16] leading-none" style={{ fontSize: size * 0.21 }}>
                {label}
              </span>
            )}
            {sublabel && (
              <span className="text-[#795548] font-medium mt-0.5 leading-none" style={{ fontSize: Math.max(9, size * 0.115) }}>
                {sublabel}
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
}
