'use client';

import { useEffect, useRef } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { autoRecordTodaySleep, ensureKoraProfile } from '@/lib/koraStore';
import {
  checkDueWebReminders,
  drainSilentNotificationActions,
  ensureKoraNotificationChannel,
  getKoraNotificationPermissionState,
  handleLocalNotificationAction,
  registerHeyPalActionTypes,
  requestKoraNotificationPermission,
  rescheduleAllKoraNotifications,
} from '@/lib/koraNotifications';
import { syncPhoneStepsToHealthLog } from '@/lib/nativeStepCounter';
import { syncScreenTimeAndSleep } from '@/lib/nativeScreenTime';
import { syncKoraWidgetSnapshot } from '@/lib/koraWidgetBridge';
import { appNavigate } from '@/lib/utils';
import toast from 'react-hot-toast';

const SHORTCUT_ROUTES = ['/life/focus/', '/life/health/', '/life/reminders/', '/life/mind/', '/life/notes/', '/life/review/', '/play/', '/chat/', '/money/', '/life/tasks/', '/life/planner/'];

function routeFromDeepLink(url?: string | null): void {
  if (!url) return;
  try {
    const parsed = new URL(url);
    const matched = SHORTCUT_ROUTES.find((r) => parsed.pathname.startsWith(r.replace(/\/$/, '')));
    if (matched) appNavigate(matched);
  } catch {}
}

const PROMPTED_NOTIF_KEY = 'heypal_notif_prompted_v2';
const PROMPTED_STEPS_KEY = 'heypal_steps_prompted_v1';

/**
 * Keeps alarms, sleep-based personalized check-ins, automatic hardware step sync,
 * and the Android Widget synced across app launches and resumes.
 */
export function KoraNotificationBootstrap() {
  const firedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let alive = true;

    const sync = async (allowOneTimePrompt = false) => {
      try {
        const profile = await ensureKoraProfile();
        if (!alive || !profile.onboardingCompleted) return;

        // First commit any notification action buttons tapped silently while the app was closed
        if (Capacitor.isNativePlatform()) {
          await drainSilentNotificationActions();
        }

        // Automatically record today's sleep from schedule / evening activity (no prompt or input)
        await autoRecordTodaySleep(profile);

        if (Capacitor.isNativePlatform()) {
          await ensureKoraNotificationChannel();
          await registerHeyPalActionTypes();

          let state = await getKoraNotificationPermissionState();
          if (allowOneTimePrompt && state === 'prompt') {
            try {
              if (window.localStorage.getItem(PROMPTED_NOTIF_KEY) !== '1') {
                window.localStorage.setItem(PROMPTED_NOTIF_KEY, '1');
                const ok = await requestKoraNotificationPermission();
                state = ok ? 'granted' : 'denied';
              }
            } catch {}
          }

          if (state === 'granted') {
            await rescheduleAllKoraNotifications(profile);
          }

          // Automatically sync phone hardware step counter on launch & resume
          let askSteps = false;
          if (allowOneTimePrompt) {
            try {
              if (window.localStorage.getItem(PROMPTED_STEPS_KEY) !== '1') {
                window.localStorage.setItem(PROMPTED_STEPS_KEY, '1');
                askSteps = true;
              }
            } catch {}
          }
          await syncPhoneStepsToHealthLog({ requestIfNeeded: askSteps });
          await syncScreenTimeAndSleep();
        }

        await syncKoraWidgetSnapshot();
      } catch (err) {
        console.warn('KoraNotificationBootstrap sync failed:', err);
      }
    };

    sync(true);

    let appStateSub: any = null;
    let actionSub: any = null;
    let urlSub: any = null;
    if (Capacitor.isNativePlatform()) {
      CapApp.getLaunchUrl().then((res) => routeFromDeepLink(res?.url)).catch(() => {});

      CapApp.addListener('appUrlOpen', ({ url }) => {
        routeFromDeepLink(url);
      }).then((sub) => {
        urlSub = sub;
      }).catch(() => {});

      CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) sync(false);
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
      if (urlSub?.remove) urlSub.remove().catch(() => {});
    };
  }, []);

  return null;
}
