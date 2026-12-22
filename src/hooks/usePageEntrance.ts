import { RefObject, useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

interface UsePageEntranceOptions {
  /** Trigger animation once content is ready (defaults to true). */
  enabled?: boolean;
  /** Re-run entrance when switching active tabs/views if desired. */
  replayKey?: string | number | boolean;
}

/**
 * Coordinates smooth 60fps GSAP entrance animations (transforms & opacity only)
 * across page headers, hero cards, staggered card lists, and progress bars.
 */
export function usePageEntrance(
  scopeRef: RefObject<HTMLElement | null>,
  { enabled = true, replayKey }: UsePageEntranceOptions = {}
) {
  const hasPlayedRef = useRef(false);
  const lastReplayKeyRef = useRef(replayKey);

  useGSAP(
    () => {
      if (!enabled || !scopeRef.current) return;

      const replayChanged = replayKey !== undefined && replayKey !== lastReplayKeyRef.current;
      if (hasPlayedRef.current && !replayChanged) return;
      hasPlayedRef.current = true;
      lastReplayKeyRef.current = replayKey;

      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

        if (scopeRef.current?.querySelector('.gsap-header')) {
          tl.fromTo(
            '.gsap-header',
            { opacity: 0, y: -8 },
            { opacity: 1, y: 0, duration: 0.32, clearProps: 'transform,opacity' },
            0
          );
        }

        if (scopeRef.current?.querySelector('.gsap-hero')) {
          tl.fromTo(
            '.gsap-hero',
            { opacity: 0, y: 16, scale: 0.98 },
            { opacity: 1, y: 0, scale: 1, duration: 0.42, clearProps: 'transform,opacity' },
            0.05
          );
        }

        if (scopeRef.current?.querySelector('.gsap-stagger')) {
          tl.fromTo(
            '.gsap-stagger',
            { opacity: 0, y: 14, scale: 0.985 },
            {
              opacity: 1,
              y: 0,
              scale: 1,
              duration: 0.36,
              stagger: 0.045,
              ease: 'power2.out',
              clearProps: 'transform,opacity',
            },
            0.1
          );
        }

        if (scopeRef.current?.querySelector('.gsap-bar')) {
          tl.fromTo(
            '.gsap-bar',
            { scaleX: 0 },
            {
              scaleX: 1,
              transformOrigin: 'left center',
              duration: 0.65,
              stagger: 0.06,
              ease: 'power3.out',
              clearProps: 'transform',
            },
            0.22
          );
        }
      });

      return () => mm.revert();
    },
    { scope: scopeRef, dependencies: [enabled, replayKey] }
  );
}
