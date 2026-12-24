'use client';

import { Capacitor, registerPlugin } from '@capacitor/core';
import { LocalNotifications, type ActionPerformed } from '@capacitor/local-notifications';
import {
  db,
  generateId,
  nowISO,
  todayISO,
  type DBKoraProfile,
  type DBMedicine,
  type DBRecurringBill,
  type DBReminder,
} from './db';
import { addWater, awardXp, computeLevelFromXp, formatLitres } from './koraStore';
import { syncKoraWidgetSnapshot } from './koraWidgetBridge';
import { emitDataUpdated } from './dataEvents';
import { detectRecurringExpenses } from './recurringDetector';
import { suggestHabitReminderTime } from './adaptiveEngine';

export const ALARM_CHANNEL_ID = 'heypal_alarms_v2';
export const AUTO_LOG_CHANNEL_ID = 'heypal_auto_logs_v2';
const LEGACY_CHANNEL_IDS = ['heypal_alarms', 'heypal_auto_logs'];

const STAGGERED_BASE_ID = 8100; // 8100..8129 fixed daily flow + sleep summary
const RECURRING_BASE_ID = 8200; // 8200..8229 auto-detected recurring spend warnings
const HABIT_BASE_ID = 8300;     // 8300..8349 per-habit staggered reminders
const PLANNER_BASE_ID = 8400;   // 8400..8449 Day Planner event notifications

interface NotifActionItem {
  id: string;
  title: string;
}

interface SilentNotifPayload {
  id: number;
  title: string;
  body: string;
  largeBody?: string;
  channelId: string;
  deepLink?: string;
  actions?: NotifActionItem[];
  extra?: Record<string, any>;
  repeats?: boolean;
  hour?: number;
  minute?: number;
  weekday?: number; // Calendar.DAY_OF_WEEK (1=Sun..7=Sat)
  atMs?: number;
}

interface HeyPalNotifPluginInterface {
  scheduleSilent(opts: { notifications: SilentNotifPayload[] }): Promise<{ scheduled: number }>;
  cancelSilent(opts: { ids: number[] }): Promise<void>;
  drainPendingActions(): Promise<{ actions: Array<{ actionId: string; extra?: Record<string, any>; ts?: number }> }>;
}

const HeyPalNotif = registerPlugin<HeyPalNotifPluginInterface>('HeyPalNotif');

const ACTION_MAP: Record<string, NotifActionItem[]> = {
  ACTION_WATER: [
    { id: 'water_250', title: '+0.25 L' },
    { id: 'water_500', title: '+0.5 L' },
  ],
  ACTION_MEDICINE: [
    { id: 'med_taken', title: 'Taken' },
    { id: 'med_snooze', title: 'Snooze 15m' },
  ],
  ACTION_MOOD: [
    { id: 'mood_5', title: 'Great' },
    { id: 'mood_4', title: 'Good' },
    { id: 'mood_2', title: 'Low' },
  ],
  ACTION_ROUTINE_MORN: [
    { id: 'morn_done', title: 'Started' },
    { id: 'morn_later', title: 'Later' },
  ],
  ACTION_ROUTINE_NIGHT: [
    { id: 'night_done', title: 'All set' },
    { id: 'night_later', title: 'Later' },
  ],
  ACTION_ALARM: [
    { id: 'rem_done', title: 'Done' },
    { id: 'rem_snooze', title: 'Snooze 10m' },
  ],
  ACTION_HABIT: [
    { id: 'habit_done', title: 'Done' },
    { id: 'morn_later', title: 'Later' },
  ],
};

let actionTypesRegistered = false;
let channelsReady = false;

export interface ScheduleOutcome {
  notifId: number;
  scheduled: boolean;
  reason?: 'permission_denied' | 'web_only' | 'disabled' | 'error';
  errorMessage?: string;
}

export function makeNumericId(seed?: number): number {
  if (seed && Number.isFinite(seed) && seed > 0) return Math.floor(seed);
  return Math.floor(10000 + Math.random() * 180000) * 10;
}

export async function ensureKoraNotificationChannel(force = false): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  if (channelsReady && !force) return;

  for (const legacyId of LEGACY_CHANNEL_IDS) {
    try {
      await LocalNotifications.deleteChannel({ id: legacyId });
    } catch {}
  }

  try {
    await LocalNotifications.createChannel({
      id: ALARM_CHANNEL_ID,
      name: 'HeyPal Alarms',
      description: 'Alarms and medicine doses ringing at or before their exact scheduled time',
      importance: 5,
      visibility: 1,
      vibration: true,
      lights: true,
      lightColor: '#2A6B4F',
    });
    await LocalNotifications.createChannel({
      id: AUTO_LOG_CHANNEL_ID,
      name: 'HeyPal Daily Check-Ins',
      description: 'Fixed-time daily check-ins, games, levels, and end-of-day summary',
      importance: 4,
      visibility: 1,
      vibration: true,
    });
    channelsReady = true;
  } catch (err) {
    console.warn('Could not create notification channels:', err);
  }
}

export async function registerHeyPalActionTypes(): Promise<void> {
  if (!Capacitor.isNativePlatform() || actionTypesRegistered) return;
  try {
    await LocalNotifications.registerActionTypes({
      types: Object.entries(ACTION_MAP).map(([id, actions]) => ({ id, actions })),
    });
    actionTypesRegistered = true;
  } catch {}
}

/**
 * Shared action processor used both for live events and for actions queued silently
 * by NotificationSilentActionReceiver (which never launches the app!).
 */
async function applyNotificationAction(actionId: string, extra: Record<string, any> = {}): Promise<string | null> {
  const today = todayISO();

  try {
    if (actionId === 'water_250' || actionId === 'water_500') {
      const ml = actionId === 'water_500' ? 500 : 250;
      const next = await addWater(ml);
      await syncKoraWidgetSnapshot();
      emitDataUpdated('health');
      return `Logged +${formatLitres(ml)} water (${formatLitres(next.waterMl)} today)`;
    }

    if (actionId === 'med_taken' && extra.medicineId) {
      const med = await db.medicines.get(extra.medicineId);
      if (med && !med.takenDates?.includes(today)) {
        await db.medicines.update(med.id, {
          takenDates: [...(med.takenDates || []), today],
          pillsLeft: Math.max(0, med.pillsLeft - 1),
        });
        emitDataUpdated('medicines');
      }
      return med ? `Marked ${med.name} taken` : 'Medicine marked taken';
    }

    if (actionId === 'mood_5' || actionId === 'mood_4' || actionId === 'mood_2') {
      const score = actionId === 'mood_5' ? 5 : actionId === 'mood_4' ? 4 : 2;
      const tag = score === 5 ? 'Great' : score === 4 ? 'Good' : 'Low';
      await db.moodEntries.put({
        id: generateId(),
        date: today,
        score,
        energy: score,
        tags: [tag],
        note: 'Logged from notification',
        created_at: nowISO(),
      });
      await awardXp(6, 1);
      emitDataUpdated('mood');
      return `Mood logged: ${tag}`;
    }

    if (actionId === 'morn_done' || actionId === 'night_done') {
      const period = actionId === 'morn_done' ? 'morning' : 'night';
      const items = await db.routineItems.where('period').equals(period).toArray().catch(() => []);
      for (const item of items) {
        if (!item.doneDates?.includes(today)) {
          await db.routineItems.update(item.id, { doneDates: [...(item.doneDates || []), today] });
        }
      }
      await awardXp(8, 1);
      emitDataUpdated('routine');
      return `${period === 'morning' ? 'Morning' : 'Night'} routine checked off`;
    }

    if (actionId === 'rem_done' && extra.reminderId) {
      await db.reminders.update(extra.reminderId, { completed: true });
      emitDataUpdated('reminders');
      return 'Reminder marked done';
    }

    if (actionId === 'habit_done' && extra.habitId) {
      const h = await db.habits.get(extra.habitId);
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
        return `Checked off: ${h.name}`;
      }
      return 'Habit already logged today';
    }
  } catch (err) {
    console.warn('Action handler failed:', err);
  }
  return null;
}

export async function handleLocalNotificationAction(event: ActionPerformed): Promise<string | null> {
  return applyNotificationAction(event.actionId, (event.notification?.extra || {}) as Record<string, any>);
}

/**
 * Drains actions queued silently by Android BroadcastReceiver while the app stayed closed
 * and commits them into IndexedDB so all grids, Home rings, and summaries stay synced.
 */
export async function drainSilentNotificationActions(): Promise<number> {
  if (!Capacitor.isNativePlatform()) return 0;
  try {
    const res = await HeyPalNotif.drainPendingActions();
    const list = res?.actions || [];
    for (const item of list) {
      if (item?.actionId) {
        await applyNotificationAction(item.actionId, item.extra || {});
      }
    }
    if (list.length > 0) emitDataUpdated('all');
    return list.length;
  } catch {
    return 0;
  }
}

export async function getKoraNotificationPermissionState(): Promise<'granted' | 'denied' | 'prompt' | 'unsupported'> {
  try {
    if (Capacitor.isNativePlatform()) {
      const status = await LocalNotifications.checkPermissions();
      if (status.display === 'granted') return 'granted';
      if (status.display === 'denied') return 'denied';
      return 'prompt';
    }
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'granted') return 'granted';
      if (Notification.permission === 'denied') return 'denied';
      return 'prompt';
    }
  } catch {}
  return 'unsupported';
}

export async function getExactAlarmSettingState(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (!Capacitor.isNativePlatform()) return 'unsupported';
  try {
    const res = await LocalNotifications.checkExactNotificationSetting();
    return res.exact_alarm === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'unsupported';
  }
}

export async function requestExactAlarmPermission(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (!Capacitor.isNativePlatform()) return 'unsupported';
  try {
    const res = await LocalNotifications.changeExactNotificationSetting();
    return res.exact_alarm === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'unsupported';
  }
}

export async function requestKoraNotificationPermission(): Promise<boolean> {
  try {
    if (Capacitor.isNativePlatform()) {
      await ensureKoraNotificationChannel();
      await registerHeyPalActionTypes();
      const current = await LocalNotifications.checkPermissions();
      if (current.display === 'granted') return true;
      const status = await LocalNotifications.requestPermissions();
      return status.display === 'granted';
    }
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'granted') return true;
      const perm = await Notification.requestPermission();
      return perm === 'granted';
    }
  } catch (err) {
    console.warn('Notification permission request failed:', err);
  }
  return false;
}

function toMinutes(hhmm?: string, fallback = '09:00'): number {
  const [hh, mm] = (hhmm || fallback).split(':').map((n) => parseInt(n, 10));
  const safeH = Math.max(0, Math.min(23, Number.isFinite(hh) ? hh : 9));
  const safeM = Math.max(0, Math.min(59, Number.isFinite(mm) ? mm : 0));
  return safeH * 60 + safeM;
}

function fromMinutes(totalMin: number): { hour: number; minute: number } {
  const norm = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  return { hour: Math.floor(norm / 60), minute: norm % 60 };
}

function subtractMinutes(hhmm: string, advanceMinutes: number): { hour: number; minute: number } {
  return fromMinutes(toMinutes(hhmm) - Math.max(0, advanceMinutes));
}

export function formatTriggerPreview(timeHHMM?: string, advanceMinutes = 0): string {
  const { hour, minute } = subtractMinutes(timeHHMM || '09:00', advanceMinutes);
  const ampm = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:${String(minute).padStart(2, '0')} ${ampm}`;
}

export function computeNextTriggerDate(rem: {
  timeHHMM?: string;
  dateISO?: string;
  repeat: 'none' | 'daily' | 'weekdays' | 'weekly';
  advanceMinutes?: number;
}): Date {
  const { hour, minute } = subtractMinutes(rem.timeHHMM || '09:00', rem.advanceMinutes || 0);

  if (rem.repeat === 'none' && rem.dateISO) {
    const [y, m, d] = rem.dateISO.split('-').map((n) => parseInt(n, 10));
    if (y && m && d) {
      const target = new Date(y, m - 1, d, hour, minute, 0, 0);
      if (target.getTime() > Date.now() + 5000) return target;
    }
  }

  const next = new Date();
  next.setHours(hour, minute, 0, 0);
  if (next.getTime() <= Date.now() + 5000) next.setDate(next.getDate() + 1);
  if (rem.repeat === 'weekdays') {
    while (next.getDay() === 0 || next.getDay() === 6) next.setDate(next.getDate() + 1);
  }
  return next;
}

export async function cancelNotificationById(id?: number): Promise<void> {
  if (!id || !Capacitor.isNativePlatform()) return;
  const ids = [id, id + 1, id + 2, id + 3, id + 4];
  try {
    await HeyPalNotif.cancelSilent({ ids });
  } catch {}
  try {
    await LocalNotifications.cancel({ notifications: ids.map((n) => ({ id: n })) });
  } catch {}
}

/**
 * Alarm-style notification using silent BroadcastReceiver action buttons
 * (tapping Done / Snooze never launches the app).
 */
export async function scheduleAlarmWithResult(rem: DBReminder): Promise<ScheduleOutcome> {
  const notifId = rem.notifId || makeNumericId();
  if (rem.enabled === false) {
    await cancelNotificationById(notifId);
    return { notifId, scheduled: false, reason: 'disabled' };
  }
  if (!Capacitor.isNativePlatform()) {
    return { notifId, scheduled: true, reason: 'web_only' };
  }

  const granted = await requestKoraNotificationPermission();
  if (!granted) return { notifId, scheduled: false, reason: 'permission_denied' };

  try {
    await ensureKoraNotificationChannel();
    await cancelNotificationById(notifId);

    const adv = Math.max(0, rem.advanceMinutes || 0);
    const { hour, minute } = subtractMinutes(rem.timeHHMM || '09:00', adv);
    const at = computeNextTriggerDate(rem);
    const bodyText =
      adv > 0
        ? `Starts in ${adv} min (${rem.timeHHMM})${rem.note ? ` — ${rem.note}` : ''}`
        : rem.note?.trim() || 'Alarm from HeyPal';

    const common = {
      title: rem.title,
      body: bodyText,
      channelId: ALARM_CHANNEL_ID,
      deepLink: 'https://localhost/life/reminders/',
      actions: ACTION_MAP.ACTION_ALARM,
      extra: { reminderId: rem.id, category: rem.category || 'custom' },
    };

    if (rem.repeat === 'daily') {
      await HeyPalNotif.scheduleSilent({
        notifications: [{ ...common, id: notifId, repeats: true, hour, minute }],
      });
    } else if (rem.repeat === 'weekly') {
      await HeyPalNotif.scheduleSilent({
        notifications: [{ ...common, id: notifId, repeats: true, weekday: at.getDay() + 1, hour, minute }],
      });
    } else if (rem.repeat === 'weekdays') {
      await HeyPalNotif.scheduleSilent({
        notifications: [2, 3, 4, 5, 6].map((weekday, idx) => ({
          ...common,
          id: notifId + idx,
          repeats: true,
          weekday,
          hour,
          minute,
        })),
      });
    } else {
      await HeyPalNotif.scheduleSilent({
        notifications: [{ ...common, id: notifId, repeats: false, atMs: at.getTime() }],
      });
    }
    return { notifId, scheduled: true };
  } catch (err: any) {
    console.warn('scheduleUserReminder failed:', err);
    return { notifId, scheduled: false, reason: 'error', errorMessage: err?.message || String(err) };
  }
}

export async function scheduleUserReminder(rem: DBReminder): Promise<number> {
  const res = await scheduleAlarmWithResult(rem);
  return res.notifId;
}

function getRoleFocusLine(profile: DBKoraProfile): { morn: string; night: string } {
  const name = (profile.userName || '').trim().split(' ')[0] || 'there';
  switch (profile.occupation) {
    case 'student':
      return {
        morn: `${name}, ready for today's study plan?`,
        night: `${name}, books closed — quick night wrap-up?`,
      };
    case 'freelancer':
      return {
        morn: `${name}, ready to kick off client work today?`,
        night: `${name}, wrap up tasks and close today cleanly.`,
      };
    case 'business':
      return {
        morn: `${name}, set your top priority for today.`,
        night: `${name}, quick check before closing the day.`,
      };
    case 'working':
      return {
        morn: `${name}, ready to start your workday calm?`,
        night: `${name}, work done — unwind and reset tonight.`,
      };
    default:
      return {
        morn: `${name}, ready to start your morning routine?`,
        night: `${name}, ready to wrap up today?`,
      };
  }
}

/**
 * Fixed clock-time daily notifications (never pushed late by wake/sleep schedule!).
 * ONLY the end-of-day Full Summary follows `sleepTime - 20m`.
 * All action buttons run silently in the background via BroadcastReceiver (zero app launch).
 */
export async function scheduleStaggeredDailyFlow(profile: DBKoraProfile): Promise<number> {
  if (Capacitor.isNativePlatform()) {
    const cancelIds = Array.from({ length: 30 }, (_, i) => STAGGERED_BASE_ID + i);
    try {
      await HeyPalNotif.cancelSilent({ ids: cancelIds });
    } catch {}
    try {
      await LocalNotifications.cancel({ notifications: cancelIds.map((id) => ({ id })) });
    } catch {}
  }

  const firstName = (profile.userName || '').trim().split(' ')[0] || 'there';
  const waterGoalText = formatLitres(profile.waterGoalMl || 2500);
  const stepGoal = profile.stepGoal || 8000;
  const roleCopy = getRoleFocusLine(profile);
  const isRestDay = (profile.restDays || []).includes(new Date().getDay());
  const today = todayISO();
  const lvl = computeLevelFromXp(profile.xp || 0);
  const xpRemaining = Math.max(0, lvl.nextLevelXp - lvl.currentLevelXp);

  // Pull today's live metrics for the end-of-day full summary notification
  const [healthLog, allTasks, allHabits, todayMoods, todayTxs] = await Promise.all([
    db.healthLogs.get(`health_${today}`).catch(() => undefined),
    db.tasks.toArray().catch(() => []),
    db.habits.toArray().catch(() => []),
    db.moodEntries.where('date').equals(today).toArray().catch(() => []),
    db.transactions.where('date').equals(today).toArray().catch(() => []),
  ]);

  const waterNow = formatLitres(healthLog?.waterMl || 0);
  const stepsNow = (healthLog?.steps || 0).toLocaleString();
  const sleepNow = healthLog?.sleepHours ? `${healthLog.sleepHours}h` : `${profile.sleepGoalHours || 8}h`;
  const tasksDone = allTasks.filter((t) => t.completed).length;
  const tasksTotal = allTasks.length;
  const habitsDone = allHabits.filter((h) => h.completedDates?.includes(today)).length;
  const habitsTotal = allHabits.length;
  const spentToday = Math.round(
    todayTxs
      .filter((t) => t.status !== 'cancelled' && t.type !== 'credit')
      .reduce((s, t) => s + (t.amount_paise ? Math.abs(t.amount_paise) / 100 : Math.abs(Number(t.amount || 0))), 0)
  );
  const latestMood = todayMoods.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))[0];
  const moodText = latestMood
    ? latestMood.score >= 5 ? 'Great' : latestMood.score === 4 ? 'Good' : latestMood.score === 3 ? 'Okay' : 'Low'
    : 'Not logged';
  const curSym =
    profile.currency === 'USD' ? '$' : profile.currency === 'EUR' ? '€' : profile.currency === 'GBP' ? '£' : profile.currency === 'AED' ? 'AED ' : '₹';

  const summaryTime = subtractMinutes(profile.sleepTime || '23:00', 20);
  const summaryCompact = `Water ${waterNow} • Steps ${stepsNow} • Spent ${curSym}${spentToday.toLocaleString()}`;
  const summaryFull = [
    `Water: ${waterNow} / ${waterGoalText}`,
    `Steps: ${stepsNow} / ${stepGoal.toLocaleString()} (auto)`,
    `Sleep: ${sleepNow} (auto)`,
    `Spent today: ${curSym}${spentToday.toLocaleString()}`,
    `Tasks: ${tasksDone}/${tasksTotal} • Habits: ${habitsDone}/${habitsTotal}`,
    `Mood: ${moodText}`,
    `Bedtime: ${profile.sleepTime || '23:00'} — rest well, ${firstName}.`,
  ].join('\n');

  interface SlotSpec {
    hour: number;
    minute: number;
    title: string;
    body: string;
    largeBody?: string;
    deepLink?: string;
    actionKey?: keyof typeof ACTION_MAP;
    enabled: boolean;
  }

  // Fixed clock times for every activity + Games & Level exploration nudges;
  // ONLY "Today's Summary" follows the user's sleep time.
  // (Morning/Night routine checklist notifications removed since habits & planner have their own exact alerts.)
  const slots: SlotSpec[] = [
    {
      hour: 10,
      minute: 0,
      title: isRestDay ? `Easy morning, ${firstName}` : `Hydration check, ${firstName}`,
      body: isRestDay ? `Rest day — sip water at your own pace (${waterGoalText}).` : `Tap below to log water toward ${waterGoalText}.`,
      deepLink: 'https://localhost/life/health/',
      actionKey: 'ACTION_WATER',
      enabled: true,
    },
    {
      hour: 11,
      minute: 30,
      title: 'Morning mood',
      body: isRestDay ? `Hope your rest day started calmly, ${firstName}.` : `How is your morning going, ${firstName}?`,
      deepLink: 'https://localhost/life/mind/',
      actionKey: 'ACTION_MOOD',
      enabled: true,
    },
    {
      hour: 12,
      minute: 30,
      title: `Level ${lvl.level} • ${xpRemaining} XP to go`,
      body: `Take a quick 1-min brain break inside Grow to earn XP & climb to Level ${lvl.level + 1}!`,
      deepLink: 'https://localhost/play/',
      enabled: true,
    },
    {
      hour: 13,
      minute: 30,
      title: 'Midday water',
      body: `One quick tap keeps you steady toward ${waterGoalText}.`,
      deepLink: 'https://localhost/life/health/',
      actionKey: 'ACTION_WATER',
      enabled: true,
    },
    {
      hour: 15,
      minute: 30,
      title: 'Afternoon mood',
      body: 'Quick check-in — tap a button below right from the shade.',
      deepLink: 'https://localhost/life/mind/',
      actionKey: 'ACTION_MOOD',
      enabled: !isRestDay,
    },
    {
      hour: 17,
      minute: 0,
      title: 'Afternoon water',
      body: `Almost there on ${waterGoalText} today.`,
      deepLink: 'https://localhost/life/health/',
      actionKey: 'ACTION_WATER',
      enabled: true,
    },
    {
      hour: 18,
      minute: 30,
      title: `Games & rewards waiting, ${firstName}`,
      body: `Play Tap Target, Memory, or Word Scramble to boost your bond & unlock new buddy looks!`,
      deepLink: 'https://localhost/play/',
      enabled: true,
    },
    {
      hour: 19,
      minute: 45,
      title: 'Evening water',
      body: `Final nudge toward ${waterGoalText} before bedtime.`,
      deepLink: 'https://localhost/life/health/',
      actionKey: 'ACTION_WATER',
      enabled: !isRestDay,
    },
    {
      hour: 20,
      minute: 30,
      title: 'Evening mood & journal',
      body: `How did today feel overall, ${firstName}?`,
      deepLink: 'https://localhost/life/mind/',
      actionKey: 'ACTION_MOOD',
      enabled: true,
    },
    {
      hour: summaryTime.hour,
      minute: summaryTime.minute,
      title: `Today's Summary, ${firstName}`,
      body: summaryCompact,
      largeBody: summaryFull,
      deepLink: 'https://localhost/life/review/',
      enabled: true,
    },
  ];

  const active = slots.filter((s) => s.enabled);

  if (Capacitor.isNativePlatform() && active.length > 0) {
    const state = await getKoraNotificationPermissionState();
    if (state === 'granted') {
      try {
        await ensureKoraNotificationChannel();
        await HeyPalNotif.scheduleSilent({
          notifications: active.map((slot, idx) => ({
            id: STAGGERED_BASE_ID + idx,
            title: slot.title,
            body: slot.body,
            largeBody: slot.largeBody,
            channelId: AUTO_LOG_CHANNEL_ID,
            deepLink: slot.deepLink,
            actions: slot.actionKey ? ACTION_MAP[slot.actionKey] : undefined,
            repeats: true,
            hour: slot.hour,
            minute: slot.minute,
          })),
        });
      } catch (err) {
        console.warn('scheduleStaggeredDailyFlow failed:', err);
      }
    }
  }
  return active.length;
}

export async function scheduleSmartWaterReminders(profile: DBKoraProfile): Promise<number> {
  return scheduleStaggeredDailyFlow(profile);
}

export async function scheduleAutoDailyCheckIns(profile: DBKoraProfile): Promise<void> {
  await scheduleStaggeredDailyFlow(profile);
}

export async function scheduleSleepWindDown(profile: DBKoraProfile): Promise<void> {
  await scheduleStaggeredDailyFlow(profile);
}

export async function scheduleMedicineWithResult(med: DBMedicine): Promise<ScheduleOutcome> {
  const notifId = med.notifId || makeNumericId();
  if (!Capacitor.isNativePlatform()) return { notifId, scheduled: true, reason: 'web_only' };

  const granted = await requestKoraNotificationPermission();
  if (!granted) return { notifId, scheduled: false, reason: 'permission_denied' };

  const { hour, minute } = subtractMinutes(med.timeHHMM || '09:00', 0);
  try {
    await ensureKoraNotificationChannel();
    await cancelNotificationById(notifId);
    await HeyPalNotif.scheduleSilent({
      notifications: [
        {
          id: notifId,
          title: `Medicine: ${med.name}`,
          body: `${med.dosage || 'Scheduled dose'}${med.pillsLeft <= med.lowAlertAt ? ' — low stock, refill soon' : ''}`,
          channelId: ALARM_CHANNEL_ID,
          deepLink: 'https://localhost/life/health/',
          actions: ACTION_MAP.ACTION_MEDICINE,
          extra: { medicineId: med.id },
          repeats: true,
          hour,
          minute,
        },
      ],
    });
    return { notifId, scheduled: true };
  } catch (err: any) {
    console.warn('scheduleMedicineReminder failed:', err);
    return { notifId, scheduled: false, reason: 'error', errorMessage: err?.message || String(err) };
  }
}

export async function scheduleMedicineReminder(med: DBMedicine): Promise<number> {
  const res = await scheduleMedicineWithResult(med);
  return res.notifId;
}

export async function scheduleBillReminder(bill: DBRecurringBill): Promise<number> {
  const notifId = bill.notifId || makeNumericId();
  if (!bill.reminderEnabled) {
    await cancelNotificationById(notifId);
    return notifId;
  }
  if (!Capacitor.isNativePlatform()) return notifId;
  const granted = await requestKoraNotificationPermission();
  if (!granted) return notifId;

  const now = new Date();
  const daysThisMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  let target = new Date(now.getFullYear(), now.getMonth(), Math.min(daysThisMonth, Math.max(1, bill.dueDay)), 9, 0, 0);
  if (target.getTime() <= now.getTime()) {
    const nextMonthDays = new Date(now.getFullYear(), now.getMonth() + 2, 0).getDate();
    target = new Date(now.getFullYear(), now.getMonth() + 1, Math.min(nextMonthDays, Math.max(1, bill.dueDay)), 9, 0, 0);
  }
  try {
    await ensureKoraNotificationChannel();
    await cancelNotificationById(notifId);
    await HeyPalNotif.scheduleSilent({
      notifications: [
        {
          id: notifId,
          title: `Bill due: ${bill.name}`,
          body: `Amount: ${bill.amount}.`,
          channelId: ALARM_CHANNEL_ID,
          deepLink: 'https://localhost/money/',
          repeats: false,
          atMs: target.getTime(),
        },
      ],
    });
  } catch (err) {
    console.warn('scheduleBillReminder failed:', err);
  }
  return notifId;
}

export async function scheduleHabitNotifications(): Promise<number> {
  if (!Capacitor.isNativePlatform()) return 0;
  const state = await getKoraNotificationPermissionState();
  if (state !== 'granted') return 0;

  await ensureKoraNotificationChannel();
  await HeyPalNotif.cancelSilent({ ids: Array.from({ length: 50 }, (_, i) => HABIT_BASE_ID + i) }).catch(() => {});

  const habits = await db.habits.toArray().catch(() => []);
  if (habits.length === 0) return 0;

  const usedTimes: string[] = [];
  const payload: SilentNotifPayload[] = [];

  for (let i = 0; i < habits.length && i < 40; i++) {
    const h = habits[i];
    let rTime = h.reminderTime;
    if (!rTime) {
      rTime = suggestHabitReminderTime(h.name, usedTimes);
      await db.habits.update(h.id, { reminderTime: rTime }).catch(() => {});
    }
    usedTimes.push(rTime);
    const { hour, minute } = subtractMinutes(rTime, 0);
    payload.push({
      id: HABIT_BASE_ID + i,
      title: `Habit check: ${h.name}`,
      body: h.streak > 0 ? `Keep your ${h.streak}-day streak going — tap Done right here.` : 'One tap below to check off today.',
      channelId: AUTO_LOG_CHANNEL_ID,
      deepLink: 'https://localhost/life/tasks/',
      actions: ACTION_MAP.ACTION_HABIT,
      extra: { habitId: h.id },
      repeats: true,
      hour,
      minute,
    });
  }

  await HeyPalNotif.scheduleSilent({ notifications: payload }).catch(() => {});
  return payload.length;
}

export async function scheduleDayPlannerNotifications(): Promise<number> {
  if (!Capacitor.isNativePlatform()) return 0;
  const state = await getKoraNotificationPermissionState();
  if (state !== 'granted') return 0;

  await ensureKoraNotificationChannel();
  await HeyPalNotif.cancelSilent({ ids: Array.from({ length: 50 }, (_, i) => PLANNER_BASE_ID + i) }).catch(() => {});

  const blocks = await db.timeBlocks.toArray().catch(() => []);
  const nowMs = Date.now();
  const payload: SilentNotifPayload[] = [];

  for (const b of blocks) {
    if (b.done || !b.date) continue;
    const [y, m, d] = b.date.split('-').map((n) => parseInt(n, 10));
    const min = b.startMinute ?? 0;
    const fireAt = new Date(y, (m || 1) - 1, d || 1, b.startHour, min, 0, 0).getTime();
    if (fireAt <= nowMs + 5000) continue;
    if (payload.length >= 45) break;
    payload.push({
      id: PLANNER_BASE_ID + payload.length,
      title: `Up now: ${b.title}`,
      body: `Scheduled ${b.category} event in Day Planner.`,
      channelId: ALARM_CHANNEL_ID,
      deepLink: 'https://localhost/life/planner/',
      repeats: false,
      atMs: fireAt,
    });
  }

  if (payload.length > 0) {
    await HeyPalNotif.scheduleSilent({ notifications: payload }).catch(() => {});
  }
  return payload.length;
}

export async function rescheduleAllKoraNotifications(profile: DBKoraProfile): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  await ensureKoraNotificationChannel();

  const state = await getKoraNotificationPermissionState();
  if (state !== 'granted') return;

  const [reminders, medicines, bills] = await Promise.all([
    db.reminders.toArray().catch(() => []),
    db.medicines.toArray().catch(() => []),
    db.recurringBills.toArray().catch(() => []),
  ]);

  await scheduleStaggeredDailyFlow(profile);
  await scheduleHabitNotifications();
  await scheduleDayPlannerNotifications();
  for (const r of reminders) {
    if (r.enabled !== false) await scheduleAlarmWithResult(r);
  }
  for (const m of medicines) await scheduleMedicineWithResult(m);
  for (const b of bills) {
    if (b.reminderEnabled) await scheduleBillReminder(b);
  }

  // Schedule quiet heads-up warnings 2 days before auto-detected recurring charges
  try {
    await HeyPalNotif.cancelSilent({ ids: Array.from({ length: 30 }, (_, i) => RECURRING_BASE_ID + i) });
    const allTx = await db.transactions.toArray().catch(() => []);
    const { insights } = detectRecurringExpenses(allTx);
    const curSym =
      profile.currency === 'USD' ? '$' : profile.currency === 'EUR' ? '€' : profile.currency === 'GBP' ? '£' : profile.currency === 'AED' ? 'AED ' : '₹';
    const warnable = insights.filter((i) => i.daysUntil >= 2 && i.daysUntil <= 30).slice(0, 15);
    if (warnable.length > 0) {
      await HeyPalNotif.scheduleSilent({
        notifications: warnable.map((item, idx) => {
          const [y, m, d] = item.nextExpectedDate.split('-').map((n) => parseInt(n, 10));
          const fireAt = new Date(y, m - 1, d - 2, 10, 0, 0, 0);
          return {
            id: RECURRING_BASE_ID + idx,
            title: `Upcoming charge: ${item.merchant}`,
            body: `Expected in 2 days (~${curSym}${item.avgAmount.toLocaleString()}).`,
            channelId: AUTO_LOG_CHANNEL_ID,
            deepLink: 'https://localhost/money/',
            repeats: false,
            atMs: fireAt.getTime(),
          };
        }),
      });
    }
  } catch {}
}

export async function checkDueWebReminders(firedKeys: Set<string>): Promise<Array<{ title: string; body: string }>> {
  if (Capacitor.isNativePlatform() || typeof window === 'undefined') return [];
  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const today = todayISO();
  const dow = now.getDay();

  const [reminders, medicines] = await Promise.all([
    db.reminders.toArray().catch(() => []),
    db.medicines.toArray().catch(() => []),
  ]);

  const due: Array<{ title: string; body: string }> = [];

  for (const r of reminders) {
    if (r.enabled === false) continue;
    const { hour, minute } = subtractMinutes(r.timeHHMM || '09:00', r.advanceMinutes || 0);
    const triggerHHMM = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    if (triggerHHMM !== hhmm) continue;
    const key = `rem:${r.id}:${today}:${triggerHHMM}`;
    if (firedKeys.has(key)) continue;
    const matchDay =
      r.repeat === 'daily' ||
      (r.repeat === 'weekdays' && dow >= 1 && dow <= 5) ||
      (r.repeat === 'none' && r.dateISO === today) ||
      (r.repeat === 'weekly' && new Date(r.remindAt).getDay() === dow);
    if (!matchDay) continue;
    firedKeys.add(key);
    due.push({
      title: r.title,
      body: r.advanceMinutes ? `Starts in ${r.advanceMinutes} min (${r.timeHHMM})` : r.note || 'Alarm',
    });
  }

  for (const m of medicines) {
    if (m.timeHHMM !== hhmm || m.takenDates?.includes(today)) continue;
    const key = `med:${m.id}:${today}:${hhmm}`;
    if (firedKeys.has(key)) continue;
    firedKeys.add(key);
    due.push({ title: `Medicine: ${m.name}`, body: m.dosage || 'Scheduled dose' });
  }

  if (due.length && 'Notification' in window && Notification.permission === 'granted') {
    for (const d of due) {
      try {
        new Notification(d.title, { body: d.body, icon: '/icon-192x192.png' });
      } catch {}
    }
  }
  return due;
}
