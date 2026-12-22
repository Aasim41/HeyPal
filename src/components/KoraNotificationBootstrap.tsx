'use client';

import { useEffect, useRef } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { ensureKoraProfile } from '@/lib/koraStore';
import { checkDueWebReminders, rescheduleAllKoraNotifications } from '@/lib/koraNotifications';
import { syncKoraWidgetSnapshot } from '@/lib/koraWidgetBridge';
import toast from 'react-hot-toast';

/**
 * Keeps local notifications and the Android Home Screen Widget synced on launch & resume.
 * Runs a lightweight 30-second fallback check on web browsers.
 */
export function KoraNotificationBootstrap() {
  const firedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let alive = true;

    const sync = async () => {
      try {
        const profile = await ensureKoraProfile();
        if (!alive || !profile.onboardingCompleted) return;
        await syncKoraWidgetSnapshot();
        if (Capacitor.isNativePlatform()) {
          await rescheduleAllKoraNotifications(profile);
        }
      } catch {}
    };

    sync();

    let appStateSub: any = null;
    if (Capacitor.isNativePlatform()) {
      CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) sync();
      }).then((sub) => {
        appStateSub = sub;
      }).catch(() => {});
    }

    // Web/PWA foreground reminder delivery
    const ticker = window.setInterval(async () => {
      if (Capacitor.isNativePlatform() || !alive) return;
      const due = await checkDueWebReminders(firedRef.current);
      for (const item of due) {
        toast(`${item.title} — ${item.body}`, { duration: 6000 });
      }
    }, 30000);

    return () => {
      alive = false;
      window.clearInterval(ticker);
      if (appStateSub?.remove) appStateSub.remove().catch(() => {});
    };
  }, []);

  return null;
}
