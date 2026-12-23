'use client';

import { Preferences } from '@capacitor/preferences';
import { db } from './db';
import { ensureKoraProfile, formatLitres, getMoneySnapshot, getTodayHealthLog } from './koraStore';

/**
 * Persists live HeyPal summary values into Capacitor Preferences (Android SharedPreferences)
 * so the native Concept 3 Home Screen Widget displays Safe-to-Spend, Auto Steps, Water (L),
 * Rest Day status, and Top Task.
 */
export async function syncKoraWidgetSnapshot(): Promise<void> {
  try {
    const [profile, money, health, openTask] = await Promise.all([
      ensureKoraProfile(),
      getMoneySnapshot(),
      getTodayHealthLog(),
      db.tasks.filter((t) => !t.completed).first().catch(() => undefined),
    ]);

    const remainingToday =
      money.dailySafeLimit > 0 ? Math.max(0, money.dailySafeLimit - money.todaySpent) : 0;
    const waterPct = Math.min(
      100,
      Math.round((health.waterMl / Math.max(1, profile.waterGoalMl || 2500)) * 100)
    );
    const restDay = (profile.restDays || []).includes(new Date().getDay());

    await Preferences.set({
      key: 'kora_widget_data',
      value: JSON.stringify({
        remainingBudget: `${money.currency}${remainingToday}`,
        todaySpent: `${money.currency}${money.todaySpent}`,
        waterText: `${waterPct}%`,
        waterMl: formatLitres(health.waterMl),
        stepsText: (health.steps || 0).toLocaleString(),
        topTask: restDay ? 'Rest day — take it easy' : openTask?.title || 'All tasks done',
        restDay,
        updatedAt: new Date().toISOString(),
      }),
    });
  } catch {}
}
