'use client';

import { Capacitor, registerPlugin } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { db, toLocalDateStr, toPaise, todayISO } from './db';
import {
  computeLevelFromXp,
  ensureKoraProfile,
  estimateCaloriesFromSteps,
  formatLitres,
  getMoneySnapshot,
  getTodayHealthLog,
} from './koraStore';
import { refreshNativeWidgets } from './koraNotifications';
import { computeWeeklyWorkoutStats } from './workoutStats';

export type WidgetThemeMode = 'cream' | 'pine';
const WIDGET_THEME_KEY = 'heypal_widget_theme_v1';

export function getWidgetTheme(): WidgetThemeMode {
  if (typeof window === 'undefined') return 'cream';
  try {
    return localStorage.getItem(WIDGET_THEME_KEY) === 'pine' ? 'pine' : 'cream';
  } catch {
    return 'cream';
  }
}

export async function setWidgetTheme(mode: WidgetThemeMode): Promise<void> {
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(WIDGET_THEME_KEY, mode);
    } catch {}
  }
  await syncKoraWidgetSnapshot();
}

function formatScreenCompact(min: number): string {
  const safe = Math.max(0, Math.round(min || 0));
  if (safe === 0) return '0m';
  const hrs = Math.floor(safe / 60);
  const rem = safe % 60;
  return hrs > 0 ? `${hrs}h ${rem}m` : `${rem}m`;
}

/**
 * Persists live HeyPal summary values into Capacitor Preferences (Android SharedPreferences)
 * and immediately refreshes all 4 native Concept 3 Home Screen Widgets:
 *   1. HeyPal Daily (LuminaWidget)
 *   2. HeyPal Habits (HeyPalHabitsWidget)
 *   3. HeyPal Health (HeyPalHealthWidget)
 *   4. HeyPal Buddy (HeyPalCompanionWidget)
 */
export async function syncKoraWidgetSnapshot(): Promise<void> {
  try {
    const today = todayISO();
    const [profile, money, health, openTask, habits, allWorkouts, focusSessions] = await Promise.all([
      ensureKoraProfile(),
      getMoneySnapshot(),
      getTodayHealthLog(),
      db.tasks.filter((t) => !t.completed).first().catch(() => undefined),
      db.habits.toArray().catch(() => []),
      db.workouts.toArray().catch(() => []),
      db.focusSessions.toArray().catch(() => []),
    ]);
    const workouts = allWorkouts.filter((w) => w.date === today);

    const remainingToday =
      money.dailySafeLimit > 0 ? Math.max(0, money.dailySafeLimit - money.todaySpent) : 0;
    const waterGoal = Math.max(1, profile.waterGoalMl || 2500);
    const waterPct = Math.min(100, Math.round((health.waterMl / waterGoal) * 100));
    const restDay = (profile.restDays || []).includes(new Date().getDay());

    // Habits snapshot
    const habitsTotal = habits.length;
    const habitsDone = habits.filter((h) => h.completedDates?.includes(today) || h.lastDoneDate === today).length;
    const habitsPct = habitsTotal > 0 ? Math.round((habitsDone / habitsTotal) * 100) : 0;
    const bestStreak = habits.reduce((mx, h) => Math.max(mx, h.streak || 0), 0);
    const pendingHabits = habits.filter(
      (h) => !h.completedDates?.includes(today) && h.lastDoneDate !== today
    );
    const pendingHabitNames = pendingHabits.slice(0, 2).map((h) => h.name);
    const topPendingHabit = restDay ? undefined : pendingHabits[0];
    const nextHabits = restDay
      ? 'Rest day — pause & recharge'
      : habitsTotal === 0
        ? 'Add habits in HeyPal'
        : pendingHabitNames.length > 0
          ? `Next: ${pendingHabitNames.join(' · ')}`
          : 'All habits complete';

    // Health snapshot (results-only automatic metrics + water)
    const steps = Math.max(0, health.steps || 0);
    const stepsGoal = Math.max(1000, profile.stepGoal || 8000);
    const sleepHrs = Math.max(0, health.sleepHours || 0);
    const sleepGoal = Math.max(4, profile.sleepGoalHours || 7.5);
    const screenMin = Math.max(0, health.screenTimeMin || 0);
    const workoutCal = workouts.reduce((s, w) => s + (w.caloriesEst || 0), 0);
    const autoCalories =
      estimateCaloriesFromSteps(steps, health.weightKg || profile.weightGoalKg || 68) + workoutCal;

    const waterScore = Math.min(35, Math.round((health.waterMl / waterGoal) * 35));
    const stepsScore = Math.min(35, Math.round((steps / stepsGoal) * 35));
    const sleepScore = Math.min(30, Math.round((sleepHrs / sleepGoal) * 30));
    const healthScore = Math.min(100, waterScore + stepsScore + sleepScore);

    // Companion snapshot
    const lvl = computeLevelFromXp(profile.xp || 0);
    const todayFocusMin = focusSessions
      .filter((f) => f.mode === 'focus' && toLocalDateStr(new Date(f.completedAt)) === today)
      .reduce((s, f) => s + (f.durationMin || 0), 0);
    const buddyName = profile.companionName?.trim() || 'HeyPal';
    const bond = Math.min(100, Math.max(0, Math.round(profile.bond || 50)));
    const companionHint = restDay
      ? 'Take today lightly — I am here'
      : todayFocusMin > 0
        ? `Nice work on ${todayFocusMin}m focus today`
        : pendingHabitNames.length > 0
          ? `Ready for ${pendingHabitNames[0]}?`
          : 'Ready for a calm focus session?';

    const workoutStats = computeWeeklyWorkoutStats(allWorkouts, profile.workoutDaysPerWeek || 4, today);

    await Preferences.set({
      key: 'kora_widget_data',
      value: JSON.stringify({
        remainingBudget: `${money.currency}${remainingToday}`,
        todaySpent: `${money.currency}${money.todaySpent}`,
        dailySafeLimit: money.dailySafeLimit > 0 ? `${money.currency}${money.dailySafeLimit}` : '',
        monthSpent: `${money.currency}${money.monthSpent}`,
        waterText: `${waterPct}%`,
        waterMl: formatLitres(health.waterMl),
        waterMlNum: Math.round(health.waterMl || 0),
        waterGoalMl: waterGoal,
        stepsText: steps.toLocaleString(),
        stepsScore,
        sleepScore,
        topTask: restDay ? 'Rest day — take it easy' : openTask?.title || 'All tasks done',
        restDay,
        // Habits widget
        habitsDoneText: `${habitsDone}/${habitsTotal}`,
        habitsDoneNum: habitsDone,
        habitsTotalNum: habitsTotal,
        habitsPct,
        habitsStreak: `${bestStreak}d streak`,
        nextHabits,
        topPendingHabitId: topPendingHabit?.id || '',
        topPendingHabitName: topPendingHabit?.name || '',
        // Health widget
        healthScore,
        caloriesText: `${autoCalories.toLocaleString()} kcal`,
        sleepText: sleepHrs > 0 ? `${sleepHrs.toFixed(1)}h` : '—',
        screenTimeText: formatScreenCompact(screenMin),
        // Companion widget
        buddyName,
        levelText: `Lv.${lvl.level}`,
        xpPct: Math.round(lvl.progress * 100),
        bondText: `Bond: ${bond}%`,
        focusTodayText: `Focus: ${todayFocusMin}m`,
        companionHint,
        // Workout widget
        workoutsEnabled: Boolean(profile.workoutsEnabled),
        workoutWeekText: `${workoutStats.doneDays}/${workoutStats.targetDays}`,
        workoutWeekPct: workoutStats.pct,
        workoutStreak: `${workoutStats.streakDays}d streak`,
        workoutTodayText:
          workoutStats.todayMin > 0
            ? `Today: ${workoutStats.todayMin}m · ${workoutStats.todayCalories} kcal`
            : `${workoutStats.totalMin}m this week`,
        widgetTheme: getWidgetTheme(),
        updatedAt: new Date().toISOString(),
      }),
    });

    await refreshNativeWidgets();

    // Also keep the native background expense ledger synced with Dexie's exact math & dedup state
    if (Capacitor.isNativePlatform()) {
      try {
        const NativeReceiptShare = registerPlugin<any>('NativeReceiptShare');
        const allTx = await db.transactions.toArray().catch(() => []);
        const recentEntries = allTx
          .filter((t) => t.status !== 'cancelled' && !['SecretVault', 'SecretVault_Processed'].includes(t.category))
          .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))
          .slice(0, 120)
          .map((t) => ({
            hash: t.sms_hash || '',
            utr: t.sms_hash && t.sms_hash.startsWith('utr_') ? t.sms_hash.slice(4) : '',
            amountPaise: t.amount_paise ?? toPaise(t.amount),
            type: t.type || 'debit',
            merchant: t.merchant_clean || t.merchant_raw || '',
            date: t.date || today,
            tsMs: t.created_at ? Date.parse(t.created_at) || 0 : 0,
            source: t.source || 'manual_entry',
          }));
        await NativeReceiptShare.syncBudgetState({
          todaySpentPaise: Math.round(money.todaySpent * 100),
          monthSpentPaise: Math.round(money.monthSpent * 100),
          monthlyBudgetPaise: Math.round(money.monthlyBudget * 100),
          currency: money.currency,
          recentEntries,
        });
      } catch {}
    }
  } catch {}
}
