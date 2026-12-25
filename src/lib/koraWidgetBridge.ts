'use client';

import { Preferences } from '@capacitor/preferences';
import { db, toLocalDateStr, todayISO } from './db';
import {
  computeLevelFromXp,
  ensureKoraProfile,
  estimateCaloriesFromSteps,
  formatLitres,
  getMoneySnapshot,
  getTodayHealthLog,
} from './koraStore';
import { refreshNativeWidgets } from './koraNotifications';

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
    const [profile, money, health, openTask, habits, workouts, focusSessions] = await Promise.all([
      ensureKoraProfile(),
      getMoneySnapshot(),
      getTodayHealthLog(),
      db.tasks.filter((t) => !t.completed).first().catch(() => undefined),
      db.habits.toArray().catch(() => []),
      db.workouts.where('date').equals(today).toArray().catch(() => []),
      db.focusSessions.toArray().catch(() => []),
    ]);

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

    await Preferences.set({
      key: 'kora_widget_data',
      value: JSON.stringify({
        remainingBudget: `${money.currency}${remainingToday}`,
        todaySpent: `${money.currency}${money.todaySpent}`,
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
        updatedAt: new Date().toISOString(),
      }),
    });

    await refreshNativeWidgets();
  } catch {}
}
