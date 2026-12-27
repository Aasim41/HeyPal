'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { appBack, normalizeRoute } from '@/lib/utils';
import { soundFX } from '@/lib/soundFx';
import toast from 'react-hot-toast';

export function GlobalBackHandler() {
  const pathname = usePathname() || '/';
  const lastBackPressTime = useRef<number>(0);

  // Load Google Fonts asynchronously after first paint so offline cold starts never block FCP
  useEffect(() => {
    const href =
      'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400..800&family=Space+Grotesk:wght@400..700&display=swap';
    if (document.querySelector(`link[rel="stylesheet"][href="${href}"]`)) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    document.head.appendChild(link);
  }, []);

  // Subtle tactile tap sound & vibration strictly when clicking buttons (never on background touches or swipes)
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const btn = target.closest('button:not(:disabled), nav a[href]');
      if (btn && !btn.hasAttribute('data-silent')) {
        soundFX.playTap();
      }
    };

    document.addEventListener('click', handleClick, { passive: true });
    return () => document.removeEventListener('click', handleClick);
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let backSub: any = null;

    const setupBack = async () => {
      try {
        backSub = await CapApp.addListener('backButton', () => {
          // 1. Dispatch custom event so any open modal, sheet, drawer, or scanner can dismiss itself
          const evt = new CustomEvent('lumina_modal_back_pressed', { cancelable: true });
          const wasHandled = !window.dispatchEvent(evt);
          if (wasHandled) {
            // A modal consumed the back event and closed
            return;
          }

          // 2. Check if we are on a subpage or secondary screen
          const currentPath = normalizeRoute(window.location.pathname || pathname);
          const isHomePage = currentPath === '/' || currentPath === '/kora';

          if (!isHomePage) {
            // On ANY subpage, navigate back to the previous screen or Kora Home!
            // NEVER complete exit to the phone's home screen!
            appBack('/kora/');
            return;
          }

          // 3. We are on a root tab with NO modals open.
          // Enforce double-tap back to exit (standard Android UX)
          const now = Date.now();
          if (now - lastBackPressTime.current < 2000) {
            CapApp.exitApp();
          } else {
            lastBackPressTime.current = now;
            toast('Press back again to exit HeyPal', {
              duration: 2000,
              id: 'lumina_exit_toast',
            });
          }
        });
      } catch (err) {
        console.warn('Capacitor backButton listener registration warning:', err);
      }
    };

    setupBack();

    return () => {
      if (backSub) {
        try {
          backSub.remove();
        } catch {}
      }
    };
  }, [pathname]);

  return null;
}
