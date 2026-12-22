'use client';

import { useRef, useCallback, type TouchEvent as ReactTouchEvent } from 'react';

interface UseHorizontalSwipeOptions {
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  threshold?: number;
  maxDurationMs?: number;
  stopPropagationOnTrigger?: boolean;
}

/**
 * Lightweight horizontal touch-swipe detector for nested tabs and carousels.
 * Ignores inputs, horizontal scrollers, and vertical scrolling gestures.
 */
export function useHorizontalSwipe({
  onSwipeLeft,
  onSwipeRight,
  threshold = 48,
  maxDurationMs = 650,
  stopPropagationOnTrigger = true,
}: UseHorizontalSwipeOptions) {
  const startRef = useRef<{ x: number; y: number; t: number } | null>(null);

  const onTouchStart = useCallback((e: ReactTouchEvent<HTMLElement>) => {
    if (e.touches.length !== 1) {
      startRef.current = null;
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, canvas, [data-swipe-ignore]')) {
      startRef.current = null;
      return;
    }
    // Check if inside a horizontally scrolling sub-container without forcing getComputedStyle on non-scrollers
    let cur: HTMLElement | null = target;
    const bound = e.currentTarget;
    while (cur && cur !== bound && cur !== document.body) {
      if (
        cur.hasAttribute('data-no-swipe') ||
        cur.classList.contains('overflow-x-auto') ||
        cur.classList.contains('overflow-x-scroll')
      ) {
        startRef.current = null;
        return;
      }
      cur = cur.parentElement;
    }

    startRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      t: Date.now(),
    };
  }, []);

  const onTouchEnd = useCallback(
    (e: ReactTouchEvent<HTMLElement>) => {
      const start = startRef.current;
      startRef.current = null;
      if (!start || e.changedTouches.length !== 1) return;

      const dx = e.changedTouches[0].clientX - start.x;
      const dy = e.changedTouches[0].clientY - start.y;
      const dt = Date.now() - start.t;

      if (dt > maxDurationMs || Math.abs(dx) < threshold || Math.abs(dx) < Math.abs(dy) * 1.45) {
        return;
      }

      if (dx < 0 && onSwipeLeft) {
        if (stopPropagationOnTrigger) e.stopPropagation();
        onSwipeLeft();
      } else if (dx > 0 && onSwipeRight) {
        if (stopPropagationOnTrigger) e.stopPropagation();
        onSwipeRight();
      }
    },
    [onSwipeLeft, onSwipeRight, threshold, maxDurationMs, stopPropagationOnTrigger]
  );

  return { onTouchStart, onTouchEnd };
}
