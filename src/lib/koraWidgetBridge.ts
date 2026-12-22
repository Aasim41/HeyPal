'use client';

import { Preferences } from '@capacitor/preferences';
import { db } from './db';
import { ensureKoraProfile, formatLitres, getMoneySnapshot, getTodayHealthLog } from './koraStore';

/**
 * Persists live Kora summary values into Capacitor Preferences (Android SharedPreferences)
 * so the native Safe-to-Spend Daily Widget can display remaining budget, water %, and top task.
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

    await Preferences.set({
      key: 'kora_widget_data',
      value: JSON.stringify({
        remainingBudget: `${money.currency}${remainingToday}`,
        todaySpent: `${money.currency}${money.todaySpent}`,
        waterText: `${waterPct}%`,
        waterMl: formatLitres(health.waterMl),
        topTask: openTask?.title || 'All tasks done',
        updatedAt: new Date().toISOString(),
      }),
    });
  } catch {}
}
