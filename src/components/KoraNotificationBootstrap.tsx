'use client';

import { useEffect, useRef } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { autoRecordTodaySleep, ensureKoraProfile } from '@/lib/koraStore';
import {
  addNativeRouteListener,
  checkDueWebReminders,
  clearNativeLaunchUrl,
  consumeNativePendingRoute,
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
import { ensureDurableStorageAndPrune } from '@/lib/storageHealth';
import { subscribeDataUpdated } from '@/lib/dataEvents';
import { appNavigate, normalizeRoute } from '@/lib/utils';
import toast from 'react-hot-toast';

const ALLOWED_ROUTES = [
  '/life/focus/',
  '/life/health/',
  '/life/workout/',
  '/life/reminders/',
  '/life/mind/',
  '/life/notes/',
  '/life/review/',
  '/play/',
  '/chat/',
  '/money/',
  '/life/tasks/',
  '/life/planner/',
];

function navigateToNotificationRoute(rawPath?: string | null): void {
  if (!rawPath) return;
  try {
    const cleanInput = rawPath.trim();
    const pathname = cleanInput.startsWith('http') ? new URL(cleanInput).pathname : cleanInput;
    const matched = ALLOWED_ROUTES.find((r) => pathname.startsWith(r.replace(/\/$/, '')));
    if (!matched) return;
    const cur = normalizeRoute(window.location.pathname);
    if (normalizeRoute(matched) !== cur) {
      appNavigate(matched);
    }
  } catch {}
}

function routeFromExternalUrl(url?: string | null): void {
  if (!url) return;
  try {
    if (Capacitor.isNativePlatform()) {
      clearNativeLaunchUrl().catch(() => {});
    }
    navigateToNotificationRoute(url);
  } catch {}
}

const PROMPTED_NOTIF_KEY = 'heypal_notif_prompted_v2';
const PROMPTED_STEPS_KEY = 'heypal_steps_prompted_v1';

/**
 * Keeps alarms, sleep-based personalized check-ins, automatic hardware step sync,
 * and the Android Widget synced across app launches and resumes.
 * Notification body taps use a one-shot Intent extra (heypal_route) rather than ACTION_VIEW
 * so Capacitor WebView history and tab navigation can never freeze or loop.
 */
export function KoraNotificationBootstrap() {
  const firedRef = useRef<Set<string>>(new Set());
  const isSyncingRef = useRef(false);

  useEffect(() => {
    let alive = true;

    const sync = async (allowOneTimePrompt = false) => {
      if (isSyncingRef.current) return;
      isSyncingRef.current = true;
      try {
        const profile = await ensureKoraProfile();
        if (!alive || !profile.onboardingCompleted) return;

        // First commit any notification action buttons tapped silently while the app was closed
        if (Capacitor.isNativePlatform()) {
          await drainSilentNotificationActions();
          const pendingRoute = await consumeNativePendingRoute();
          if (pendingRoute) {
            navigateToNotificationRoute(pendingRoute);
          }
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
          await Promise.all([
            syncPhoneStepsToHealthLog({ requestIfNeeded: askSteps }),
            syncScreenTimeAndSleep(),
          ]);
        }

        ensureDurableStorageAndPrune().catch(() => {});
        await syncKoraWidgetSnapshot();
      } catch (err) {
        console.warn('KoraNotificationBootstrap sync failed:', err);
      } finally {
        isSyncingRef.current = false;
      }
    };

    sync(true);

    let appStateSub: any = null;
    let actionSub: any = null;
    let urlSub: any = null;
    let routeSub: any = null;
    if (Capacitor.isNativePlatform()) {
      // One-shot Intent extra route from HeyPal notifications & SMS alerts (no ACTION_VIEW hijack)
      addNativeRouteListener((route) => {
        navigateToNotificationRoute(route);
      }).then((sub) => {
        routeSub = sub;
      }).catch(() => {});

      // External / launcher shortcut deep links
      CapApp.addListener('appUrlOpen', ({ url }) => {
        routeFromExternalUrl(url);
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

    // Quietly reschedule/suppress alerts whenever user logs water, mood, tasks, habits, meds, bills, or reminders
    let rescheduleTimer: number | null = null;
    const unsubData = subscribeDataUpdated((kind) => {
      if (!Capacitor.isNativePlatform() || !alive) return;
      // Ignore self-triggered bursts while sync() is already running
      if (isSyncingRef.current) return;
      // Money-only updates (SMS / receipt sync) don't need full alarm rescheduling every time
      if (kind === 'money') return;
      if (rescheduleTimer) window.clearTimeout(rescheduleTimer);
      rescheduleTimer = window.setTimeout(async () => {
        if (isSyncingRef.current || !alive) return;
        try {
          const p = await ensureKoraProfile();
          if (p.onboardingCompleted && alive) {
            await rescheduleAllKoraNotifications(p);
          }
        } catch {}
      }, 1500);
    });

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
      if (rescheduleTimer) window.clearTimeout(rescheduleTimer);
      unsubData();
      if (appStateSub?.remove) appStateSub.remove().catch(() => {});
      if (actionSub?.remove) actionSub.remove().catch(() => {});
      if (urlSub?.remove) urlSub.remove().catch(() => {});
      if (routeSub?.remove) routeSub.remove().catch(() => {});
    };
  }, []);

  return null;
}
