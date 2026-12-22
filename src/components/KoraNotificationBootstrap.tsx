'use client';

import { useEffect, useRef } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { ensureKoraProfile } from '@/lib/koraStore';
import {
  checkDueWebReminders,
  handleLocalNotificationAction,
  registerHeyPalActionTypes,
  rescheduleAllKoraNotifications,
} from '@/lib/koraNotifications';
import { syncKoraWidgetSnapshot } from '@/lib/koraWidgetBridge';
import toast from 'react-hot-toast';

/**
 * Keeps alarm reminders, automatic actionable check-ins, and the Android Widget synced.
 * Also handles one-tap notification action buttons (+0.25L, Taken, Mood, Steps, Sleep, Snooze)
 * so logs finish even without opening the app UI.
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
          await registerHeyPalActionTypes();
          await rescheduleAllKoraNotifications(profile);
        }
      } catch {}
    };

    sync();

    let appStateSub: any = null;
    let actionSub: any = null;
    if (Capacitor.isNativePlatform()) {
      CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) sync();
      }).then((sub) => {
        appStateSub = sub;
      }).catch(() => {});

      LocalNotifications.addListener('localNotificationActionPerformed', async (event) => {
        const msg = await handleLocalNotificationAction(event);
        if (msg) toast.success(msg);
      }).then((sub) => {
        actionSub = sub;
      }).catch(() => {});
    }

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
      if (actionSub?.remove) actionSub.remove().catch(() => {});
    };
  }, []);

  return null;
}
