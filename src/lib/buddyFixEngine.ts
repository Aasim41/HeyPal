'use client';

import { db, generateId, nowISO, toLocalDateStr, todayISO, type DBKoraProfile } from './db';
import { awardXp, getMoneySnapshot, getTodayHealthLog } from './koraStore';
import { emitDataUpdated } from './dataEvents';

export type BuddyFixKind = 'low_sleep' | 'overspend' | 'habit_risk' | 'mood_streak';

export interface BuddyFixSuggestion {
  id: string;
  kind: BuddyFixKind;
  title: string;
  message: string;
  ctaLabel: string;
  secondaryLabel?: string;
  secondaryHref?: string;
  color: string;
  bg: string;
  border: string;
  // Metadata needed to execute the one-tap fix
  taskIds?: string[];
  habitId?: string;
  habitName?: string;
}

const DISMISS_KEY = 'heypal_buddy_fix_dismissed_v1';

function getDismissedSet(today: string): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(DISMISS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as { date?: string; ids?: string[] };
    if (parsed.date !== today) return new Set();
    return new Set(parsed.ids || []);
  } catch {
    return new Set();
  }
}

export function dismissBuddyFix(fixId: string): void {
  if (typeof window === 'undefined') return;
  const today = todayISO();
  const set = getDismissedSet(today);
  set.add(fixId);
  try {
    window.localStorage.setItem(DISMISS_KEY, JSON.stringify({ date: today, ids: Array.from(set) }));
  } catch {}
}

function parseSleepMinutes(hhmm?: string): number {
  const [h, m] = (hhmm || '23:00').split(':').map((n) => parseInt(n, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return 23 * 60;
  return h * 60 + m;
}

function priorityRank(p: string): number {
  if (p === 'low') return 0;
  if (p === 'medium') return 1;
  return 2;
}

/**
 * Evaluates simple, honest rules across Sleep, Tasks, Spend, Habits, and Mood.
 * Returns at most ONE high-value actionable fix so Home stays calm and never nags.
 */
export async function computeBuddyFix(profile: DBKoraProfile): Promise<BuddyFixSuggestion | null> {
  const today = todayISO();
  const dismissed = getDismissedSet(today);
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const sleepMin = parseSleepMinutes(profile.sleepTime);

  const [health, tasks, money, habits, moods] = await Promise.all([
    getTodayHealthLog(),
    db.tasks.toArray().catch(() => []),
    getMoneySnapshot(),
    db.habits.toArray().catch(() => []),
    db.moodEntries.orderBy('created_at').reverse().limit(6).toArray().catch(() => []),
  ]);

  // Rule 1: Low sleep (< 6 hrs) + 4 or more open tasks for today/undated
  const openTodayTasks = tasks.filter((t) => !t.completed && (!t.dueDate || t.dueDate <= today));
  if (health.sleepHours > 0 && health.sleepHours < 6 && openTodayTasks.length >= 4) {
    const id = `low_sleep_${today}`;
    if (!dismissed.has(id)) {
      const sorted = [...openTodayTasks].sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority));
      const moveCount = Math.min(2, sorted.length);
      const hrsStr = Number.isInteger(health.sleepHours) ? `${health.sleepHours}` : health.sleepHours.toFixed(1);
      return {
        id,
        kind: 'low_sleep',
        title: 'Lighter day?',
        message: `You slept ${hrsStr} hrs and have ${openTodayTasks.length} tasks. Move ${moveCount} to tomorrow?`,
        ctaLabel: `Yes, move ${moveCount}`,
        color: '#6B518A',
        bg: '#F4EFFA',
        border: '#D5C6E6',
        taskIds: sorted.slice(0, moveCount).map((t) => t.id),
      };
    }
  }

  // Rule 2: Habit about to break (evening / within 4h of sleepTime, streak >= 2)
  const isEvening = nowMin >= 18 * 60 || nowMin >= sleepMin - 240;
  if (isEvening && !(profile.restDays || []).includes(now.getDay())) {
    const atRisk = habits
      .filter((h) => (h.streak || 0) >= 2 && !h.completedDates?.includes(today) && h.lastDoneDate !== today)
      .sort((a, b) => (b.streak || 0) - (a.streak || 0))[0];
    if (atRisk) {
      const id = `habit_risk_${atRisk.id}_${today}`;
      if (!dismissed.has(id)) {
        return {
          id,
          kind: 'habit_risk',
          title: 'Streak check',
          message: `Your ${atRisk.streak}-day "${atRisk.name}" streak is still open tonight. Already done it?`,
          ctaLabel: 'Yes, mark done',
          color: '#2A6B4F',
          bg: '#EDF5F0',
          border: '#C4DFCF',
          habitId: atRisk.id,
          habitName: atRisk.name,
        };
      }
    }
  }

  // Rule 3: Overspending today relative to daily safe limit
  if (money.dailySafeLimit > 0 && money.todaySpent > money.dailySafeLimit) {
    const over = Math.round(money.todaySpent - money.dailySafeLimit);
    const id = `overspend_${today}`;
    if (!dismissed.has(id) && over >= 20) {
      return {
        id,
        kind: 'overspend',
        title: 'Quick budget balance',
        message: `You're ${money.currency}${over.toLocaleString()} over today's safe limit. Set a light-spend note for tomorrow?`,
        ctaLabel: 'Yes, remind me',
        secondaryLabel: 'View Money',
        secondaryHref: '/money/',
        color: '#9E3E2F',
        bg: '#FCF1EF',
        border: '#E8C5BE',
      };
    }
  }

  // Rule 4: Bad-mood streak (last 2+ mood entries over last 3 days average <= 2.5)
  const threeDaysAgo = new Date();
  threeDaysAgo.setDate(threeDaysAgo.getDate() - 2);
  const cutoff = toLocalDateStr(threeDaysAgo);
  const recentMoods = moods.filter((m) => m.date >= cutoff);
  if (recentMoods.length >= 2) {
    const avgMood = recentMoods.reduce((s, m) => s + m.score, 0) / recentMoods.length;
    if (avgMood <= 2.5) {
      const id = `mood_streak_${today}`;
      if (!dismissed.has(id)) {
        return {
          id,
          kind: 'mood_streak',
          title: 'Take a breather',
          message: 'Mood has been low lately. Want a calm 5-min reset or to talk it through?',
          ctaLabel: '5m Reset',
          secondaryLabel: 'Talk it out',
          secondaryHref: '/chat/',
          color: '#3B628A',
          bg: '#EEF4FA',
          border: '#C5D8EC',
        };
      }
    }
  }

  return null;
}

export async function applyBuddyFix(fix: BuddyFixSuggestion): Promise<string> {
  const today = todayISO();
  const tmrw = new Date();
  tmrw.setDate(tmrw.getDate() + 1);
  const tomorrowISO = toLocalDateStr(tmrw);

  if (fix.kind === 'low_sleep' && fix.taskIds?.length) {
    for (const id of fix.taskIds) {
      await db.tasks.update(id, { dueDate: tomorrowISO }).catch(() => {});
    }
    await awardXp(6, 2);
    dismissBuddyFix(fix.id);
    emitDataUpdated('tasks');
    return `Moved ${fix.taskIds.length} task${fix.taskIds.length > 1 ? 's' : ''} to tomorrow`;
  }

  if (fix.kind === 'habit_risk' && fix.habitId) {
    const h = await db.habits.get(fix.habitId);
    if (h && !h.completedDates?.includes(today)) {
      const nextStreak = (h.streak || 0) + 1;
      await db.habits.update(h.id, {
        completedDates: [...(h.completedDates || []), today],
        lastDoneDate: today,
        streak: nextStreak,
        bestStreak: Math.max(h.bestStreak || 0, nextStreak),
      });
      await awardXp(10, 2);
      emitDataUpdated('habits');
    }
    dismissBuddyFix(fix.id);
    return `${fix.habitName || 'Habit'} marked done — streak kept!`;
  }

  if (fix.kind === 'overspend') {
    await db.tasks.put({
      id: generateId(),
      title: 'Keep spend light today',
      priority: 'medium',
      category: 'money',
      dueDate: tomorrowISO,
      completed: false,
      created_at: nowISO(),
    });
    await awardXp(4, 1);
    dismissBuddyFix(fix.id);
    emitDataUpdated('tasks');
    return 'Added a light-spend reminder for tomorrow';
  }

  dismissBuddyFix(fix.id);
  return 'Done';
}
