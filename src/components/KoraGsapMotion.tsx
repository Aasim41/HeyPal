'use client';

import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP);

/**
 * Reusable GSAP entrance choreography for Kora screens.
 * Mark elements with:
 * - data-gsap="hero"   -> crisp upward reveal + subtle scale
 * - data-gsap="card"   -> staggered silky slide-up
 * - data-gsap="pop"    -> gentle spring pop for badges/buttons/stats
 * - data-gsap="float"  -> soft infinite ambient levitation
 */
export function useKoraGsapEntrance(deps: React.DependencyList = []) {
  const scopeRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const root = scopeRef.current;
      if (!root) return;

      const heroes = root.querySelectorAll('[data-gsap="hero"]');
      if (heroes.length) {
        gsap.fromTo(
          heroes,
          { opacity: 0, y: 18, scale: 0.97 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.65,
            ease: 'power3.out',
            clearProps: 'transform',
          }
        );
      }

      const cards = root.querySelectorAll('[data-gsap="card"]');
      if (cards.length) {
        gsap.fromTo(
          cards,
          { opacity: 0, y: 20, scale: 0.94 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.52,
            stagger: { each: 0.045, from: 'start' },
            ease: 'power3.out',
            clearProps: 'transform,opacity',
          }
        );
      }

      const pops = root.querySelectorAll('[data-gsap="pop"]');
      if (pops.length) {
        gsap.fromTo(
          pops,
          { opacity: 0, scale: 0.88, y: 10 },
          {
            opacity: 1,
            scale: 1,
            y: 0,
            duration: 0.45,
            stagger: 0.045,
            ease: 'back.out(1.6)',
            clearProps: 'transform',
          }
        );
      }

      const floats = root.querySelectorAll('[data-gsap="float"]');
      if (floats.length) {
        gsap.to(floats, {
          y: -8,
          duration: 2.6,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
          stagger: 0.35,
        });
      }
    },
    { scope: scopeRef, dependencies: [...deps] }
  );

  return scopeRef;
}

/**
 * Triggers a smooth tactile pulse animation on any element reference.
 */
export function pulseElement(el: HTMLElement | null) {
  if (!el) return;
  gsap.fromTo(
    el,
    { scale: 1 },
    { scale: 0.94, duration: 0.1, yoyo: true, repeat: 1, ease: 'power2.inOut' }
  );
}
