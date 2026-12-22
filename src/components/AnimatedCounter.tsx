'use client';

import { memo, useEffect, useRef } from 'react';
import { formatCurrency } from '@/lib/utils';

const INR_DEC_FORMATTER_CACHE = new Map<number, Intl.NumberFormat>();

function formatDecimalINR(val: number, decimals: number): string {
  let fmt = INR_DEC_FORMATTER_CACHE.get(decimals);
  if (!fmt) {
    fmt = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    INR_DEC_FORMATTER_CACHE.set(decimals, fmt);
  }
  return fmt.format(val);
}

interface AnimatedCounterProps {
  value: number;
  duration?: number;
  prefix?: string;
  className?: string;
  decimals?: number;
}

export const AnimatedCounter = memo(function AnimatedCounter({
  value,
  duration = 0.6,
  prefix = '',
  className = '',
  decimals = 0,
}: AnimatedCounterProps) {
  const spanRef = useRef<HTMLSpanElement>(null);
  const currentValRef = useRef(0);

  const formatVal = (val: number) => {
    let formatted = decimals > 0
      ? formatDecimalINR(Math.abs(val), decimals)
      : formatCurrency(Math.abs(val));

    if (prefix) {
      if (prefix.includes('₹') && formatted.includes('₹')) {
        formatted = formatted.replace(/₹\s?/g, '');
      }
      return `${prefix}${formatted}`;
    }
    if (val < 0) return `-${formatted}`;
    return formatted;
  };

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;

    const targetVal = Number.isFinite(value) ? value : 0;
    const startVal = currentValRef.current;

    if (
      Math.abs(targetVal - startVal) < 0.01 ||
      (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
    ) {
      currentValRef.current = targetVal;
      el.textContent = formatVal(targetVal);
      return;
    }

    const durationMs = Math.max(120, duration * 1000);
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3); // power3.out
      const nextVal = startVal + (targetVal - startVal) * eased;
      currentValRef.current = nextVal;
      if (spanRef.current) {
        spanRef.current.textContent = formatVal(nextVal);
      }
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        currentValRef.current = targetVal;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, duration, prefix, decimals]);

  return (
    <span ref={spanRef} className={className}>
      {formatVal(value || 0)}
    </span>
  );
});
