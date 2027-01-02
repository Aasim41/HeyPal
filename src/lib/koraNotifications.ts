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
import { addWater, awardXp, computeLevelFromXp, estimateCaloriesFromSteps, formatLitres } from './koraStore';
import { formatScreenTime } from './nativeScreenTime';
import { syncKoraWidgetSnapshot } from './koraWidgetBridge';
import { emitDataUpdated } from './dataEvents';
import { detectRecurringExpenses } from './recurringDetector';
import { suggestHabitReminderTime } from './adaptiveEngine';
import { decryptText } from './koraCrypto';
import { isQuietModeActive } from './quietMode';

export const ALARM_CHANNEL_ID = 'heypal_alarms_v2';
export const AUTO_LOG_CHANNEL_ID = 'heypal_auto_logs_v2';
const LEGACY_CHANNEL_IDS = ['heypal_alarms', 'heypal_auto_logs'];

const STAGGERED_BASE_ID = 8100; // 8100..8129 schedule-synced daily flow + night habits + sleep summary
const RECURRING_BASE_ID = 8200; // 8200..8229 auto-detected recurring spend warnings
const HABIT_BASE_ID = 8300;     // 8300..8349 legacy cleanup + single consolidated night habit alert
const PLANNER_BASE_ID = 8400;   // 8400..8449 Day Planner event notifications
const TASK_BASE_ID = 8500;      // 8500..8549 task alerts on or before dueTime
const MEMORY_BASE_ID = 8600;    // 8600..8649 memory eve-prep & event follow-up notifications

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
  refreshWidgets(): Promise<void>;
  clearLaunchUrl(): Promise<void>;
  consumePendingRoute(): Promise<{ route: string | null }>;
  isIgnoringBatteryOptimizations(): Promise<{ ignoring: boolean }>;
  openBatteryOptimizationSettings(): Promise<void>;
  addListener(eventName: 'heypalRoute', listenerFunc: (event: { route?: string }) => void): Promise<{ remove: () => Promise<void> }>;
}

const HeyPalNotif = registerPlugin<HeyPalNotifPluginInterface>('HeyPalNotif');

export async function clearNativeLaunchUrl(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await HeyPalNotif.clearLaunchUrl();
  } catch {}
}

export async function consumeNativePendingRoute(): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const res = await HeyPalNotif.consumePendingRoute();
    return res?.route && typeof res.route === 'string' ? res.route : null;
  } catch {
    return null;
  }
}

export async function addNativeRouteListener(
  onRoute: (route: string) => void
): Promise<{ remove: () => Promise<void> } | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    return await HeyPalNotif.addListener('heypalRoute', (ev) => {
      if (ev?.route && typeof ev.route === 'string') {
        onRoute(ev.route);
      }
    });
  } catch {
    return null;
  }
}

function getTomorrowAtMs(hour: number, minute: number): number {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(hour, minute, 0, 0);
  return d.getTime();
}

function slotFromHour(hour: number): 'morning' | 'afternoon' | 'evening' {
  if (hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
  return 'evening';
}

export async function checkBatteryOptimizationIgnored(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return true;
  try {
    const res = await HeyPalNotif.isIgnoringBatteryOptimizations();
    return Boolean(res?.ignoring);
  } catch {
    return true;
  }
}

export async function requestIgnoreBatteryOptimization(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await HeyPalNotif.openBatteryOptimizationSettings();
  } catch {}
}

export async function refreshNativeWidgets(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await HeyPalNotif.refreshWidgets();
  } catch {}
}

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
  ACTION_TASK: [
    { id: 'task_done', title: 'Done' },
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

    if (actionId === 'task_done' && extra.taskId) {
      await db.tasks.update(extra.taskId, { completed: true });
      await awardXp(10, 2);
      emitDataUpdated('tasks');
      return 'Task completed';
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

function timeOfDayLabel(hour: number): 'Morning' | 'Afternoon' | 'Evening' | 'Night' {
  if (hour >= 5 && hour < 12) return 'Morning';
  if (hour >= 12 && hour < 17) return 'Afternoon';
  if (hour >= 17 && hour < 21) return 'Evening';
  return 'Night';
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

  // Quiet Hours / Exam Mode pauses all non-alarm nudges (water, mood, games, levels, summary)
  // while keeping exact alarms and medicine reminders ringing on time.
  if (isQuietModeActive()) {
    return 0;
  }

  const firstName = (profile.userName || '').trim().split(' ')[0] || 'there';
  const wakeMin = toMinutes(profile.wakeTime, '07:00');
  const rawSleep = toMinutes(profile.sleepTime, '23:00');
  const span = rawSleep > wakeMin ? rawSleep - wakeMin : 1440 - wakeMin + rawSleep;
  const waterGoalText = formatLitres(profile.waterGoalMl || 2500);
  const stepGoal = profile.stepGoal || 8000;
  const isRestDay = (profile.restDays || []).includes(new Date().getDay());
  const today = todayISO();
  const lvl = computeLevelFromXp(profile.xp || 0);
  const xpRemaining = Math.max(0, lvl.nextLevelXp - lvl.currentLevelXp);

  // Pull today's live metrics for the end-of-day full summary notification
  const [healthLog, allTasks, allHabits, todayMoods, todayTxs, todayWorkouts] = await Promise.all([
    db.healthLogs.get(`health_${today}`).catch(() => undefined),
    db.tasks.toArray().catch(() => []),
    db.habits.toArray().catch(() => []),
    db.moodEntries.where('date').equals(today).toArray().catch(() => []),
    db.transactions.where('date').equals(today).toArray().catch(() => []),
    db.workouts.where('date').equals(today).toArray().catch(() => []),
  ]);

  const waterNow = formatLitres(healthLog?.waterMl || 0);
  const stepsNow = (healthLog?.steps || 0).toLocaleString();
  const stepCals = estimateCaloriesFromSteps(healthLog?.steps || 0, healthLog?.weightKg || profile.weightGoalKg || 68);
  const workoutCals = todayWorkouts.reduce((s, w) => s + (w.caloriesEst || 0), 0);
  const totalCals = stepCals + workoutCals;
  const sleepNow = healthLog?.sleepHours ? `${healthLog.sleepHours}h` : `${profile.sleepGoalHours || 8}h`;
  const screenText = formatScreenTime(healthLog?.screenTimeMin);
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
  const summaryCompact = `Water ${waterNow} • Burned ~${totalCals} kcal • Spent ${curSym}${spentToday.toLocaleString()}`;
  const summaryFull = [
    `Water: ${waterNow} / ${waterGoalText}`,
    `Steps: ${stepsNow} / ${stepGoal.toLocaleString()} (auto)`,
    `Calories burned: ~${totalCals} kcal (${stepCals} steps + ${workoutCals} workout)`,
    `Sleep: ${sleepNow} (${healthLog?.sleepSource === 'screen_analysis' ? 'screen analysis' : 'auto'})`,
    `Screen time: ${screenText}`,
    `Spent today: ${curSym}${spentToday.toLocaleString()}`,
    `Habits: ${habitsDone}/${habitsTotal} • Tasks: ${tasksDone}/${tasksTotal}`,
    `Mood: ${moodText}`,
    `Bedtime: ${profile.sleepTime || '23:00'} — rest well, ${firstName}.`,
  ].join('\n');

  interface SlotSpec {
    offsetMin: number;
    kind: 'water' | 'mood' | 'level' | 'games' | 'summary';
    largeBody?: string;
    deepLink?: string;
    actionKey?: keyof typeof ACTION_MAP;
    enabled: boolean;
  }

  // EVERY notification is synced smoothly to wakeTime -> sleepTime,
  // and its label ("Morning", "Afternoon", "Evening", "Night") is computed directly
  // from its ACTUAL scheduled clock hour so 7 PM is always "Evening", never "Afternoon".
  const slots: SlotSpec[] = [
    { offsetMin: Math.round(span * 0.12), kind: 'water', deepLink: 'https://localhost/life/health/', actionKey: 'ACTION_WATER', enabled: true },
    { offsetMin: Math.round(span * 0.24), kind: 'mood', deepLink: 'https://localhost/life/mind/', actionKey: 'ACTION_MOOD', enabled: true },
    { offsetMin: Math.round(span * 0.34), kind: 'level', deepLink: 'https://localhost/play/', enabled: true },
    { offsetMin: Math.round(span * 0.44), kind: 'water', deepLink: 'https://localhost/life/health/', actionKey: 'ACTION_WATER', enabled: true },
    { offsetMin: Math.round(span * 0.56), kind: 'mood', deepLink: 'https://localhost/life/mind/', actionKey: 'ACTION_MOOD', enabled: !isRestDay },
    { offsetMin: Math.round(span * 0.66), kind: 'water', deepLink: 'https://localhost/life/health/', actionKey: 'ACTION_WATER', enabled: true },
    { offsetMin: Math.round(span * 0.76), kind: 'games', deepLink: 'https://localhost/play/', enabled: true },
    { offsetMin: Math.round(span * 0.85), kind: 'water', deepLink: 'https://localhost/life/health/', actionKey: 'ACTION_WATER', enabled: !isRestDay },
    { offsetMin: Math.max(60, span - 95), kind: 'mood', deepLink: 'https://localhost/life/mind/', actionKey: 'ACTION_MOOD', enabled: true },
    { offsetMin: Math.max(15, span - 20), kind: 'summary', largeBody: summaryFull, deepLink: 'https://localhost/life/review/', enabled: true },
  ];

  const active = slots.filter((s) => s.enabled);

  if (Capacitor.isNativePlatform() && active.length > 0) {
    const state = await getKoraNotificationPermissionState();
    if (state === 'granted') {
      try {
        await ensureKoraNotificationChannel();
        // Cancel stale/unused staggered slots first so suppressed slots never remain armed
        await HeyPalNotif.cancelSilent({
          ids: Array.from({ length: 20 }, (_, i) => STAGGERED_BASE_ID + i),
        }).catch(() => {});
        await HeyPalNotif.scheduleSilent({
          notifications: active.map((slot, idx) => {
            const { hour, minute } = slot.kind === 'summary' ? summaryTime : fromMinutes(wakeMin + slot.offsetMin);
            const tod = timeOfDayLabel(hour);
            let title = '';
            let body = '';
            let skipToday = false;

            const waterGoalReached = (healthLog?.waterMl || 0) >= (profile.waterGoalMl || 2500);
            const loggedMoodSlots = new Set(
              todayMoods.map((m) => slotFromHour(new Date(m.created_at).getHours()))
            );

            if (slot.kind === 'water') {
              title = `${tod} water check, ${firstName}`;
              body = isRestDay
                ? `Rest day — sip at your own pace toward ${waterGoalText}.`
                : `Tap below to log water toward ${waterGoalText}.`;
              if (waterGoalReached) skipToday = true;
            } else if (slot.kind === 'mood') {
              title = `${tod} mood check`;
              body = `How is your ${tod.toLowerCase()} going, ${firstName}?`;
              if (loggedMoodSlots.has(slotFromHour(hour))) skipToday = true;
            } else if (slot.kind === 'level') {
              title = `Level ${lvl.level} • ${xpRemaining} XP to go`;
              body = `${tod} brain break — play a 1-min game to reach Level ${lvl.level + 1}!`;
            } else if (slot.kind === 'games') {
              title = `${tod} challenge & buddy rewards`;
              body = `Explore Grow, boost your bond, and unlock new buddy styles!`;
            } else {
              title = `Today's Summary, ${firstName}`;
              body = summaryCompact;
            }

            return {
              id: STAGGERED_BASE_ID + idx,
              title,
              body,
              largeBody: slot.largeBody,
              channelId: AUTO_LOG_CHANNEL_ID,
              deepLink: slot.deepLink,
              actions: slot.actionKey ? ACTION_MAP[slot.actionKey] : undefined,
              repeats: true,
              hour,
              minute,
              // If already logged/completed today, skip today's alert and resume automatically tomorrow!
              ...(skipToday ? { atMs: getTomorrowAtMs(hour, minute) } : {}),
            };
          }),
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
  const takenToday = Boolean(med.takenDates?.includes(todayISO()));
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
          // Already taken today -> skip today's alert and resume automatically tomorrow!
          ...(takenToday ? { atMs: getTomorrowAtMs(hour, minute) } : {}),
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
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const paidThisMonth = Boolean(bill.paidMonths?.includes(currentMonth));
  const daysThisMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  let target = new Date(now.getFullYear(), now.getMonth(), Math.min(daysThisMonth, Math.max(1, bill.dueDay)), 9, 0, 0);
  if (paidThisMonth || target.getTime() <= now.getTime()) {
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

/**
 * Sends ONE consolidated nightly reminder for habits (instead of nagging one-by-one).
 * Fires 55 minutes before the user's configured sleepTime.
 */
export async function scheduleHabitNotifications(): Promise<number> {
  if (!Capacitor.isNativePlatform()) return 0;
  const state = await getKoraNotificationPermissionState();
  if (state !== 'granted') return 0;

  await ensureKoraNotificationChannel();
  // Always clear all legacy per-habit IDs so only the single nightly recap fires
  await HeyPalNotif.cancelSilent({ ids: Array.from({ length: 50 }, (_, i) => HABIT_BASE_ID + i) }).catch(() => {});

  const [profile, habits] = await Promise.all([
    db.koraProfile.get('kora').catch(() => undefined),
    db.habits.toArray().catch(() => []),
  ]);
  if (habits.length === 0) return 0;

  const today = todayISO();
  const pending = habits.filter((h) => !h.completedDates?.includes(today));
  const { hour, minute } = subtractMinutes(profile?.sleepTime || '23:00', 55);
  const tod = timeOfDayLabel(hour);

  // If ALL habits are already done today, skip tonight's alert and resume automatically tomorrow!
  const allDoneToday = pending.length === 0;
  const previewNames = (pending.length > 0 ? pending : habits)
    .slice(0, 4)
    .map((h) => h.name)
    .join(', ');

  await HeyPalNotif.scheduleSilent({
    notifications: [
      {
        id: HABIT_BASE_ID,
        title: `${tod} habits check`,
        body:
          pending.length > 0
            ? `${pending.length} left to log today: ${previewNames}`
            : `Check in on your ${habits.length} habits before sleep.`,
        channelId: AUTO_LOG_CHANNEL_ID,
        deepLink: 'https://localhost/life/tasks/',
        repeats: true,
        hour,
        minute,
        ...(allDoneToday ? { atMs: getTomorrowAtMs(hour, minute) } : {}),
      },
    ],
  }).catch(() => {});
  return 1;
}

/**
 * Schedules exact notifications for Tasks on or before their scheduled dueTime.
 */
export async function scheduleTaskNotifications(): Promise<number> {
  if (!Capacitor.isNativePlatform()) return 0;
  const state = await getKoraNotificationPermissionState();
  if (state !== 'granted') return 0;

  await ensureKoraNotificationChannel();
  await HeyPalNotif.cancelSilent({ ids: Array.from({ length: 50 }, (_, i) => TASK_BASE_ID + i) }).catch(() => {});

  const tasks = await db.tasks.toArray().catch(() => []);
  const nowMs = Date.now();
  const payload: SilentNotifPayload[] = [];

  for (const t of tasks) {
    if (t.completed || !t.dueTime) continue;
    const dateStr = t.dueDate || todayISO();
    const [y, m, d] = dateStr.split('-').map((n) => parseInt(n, 10));
    const adv = Math.max(0, t.leadMinutes || 0);
    const { hour, minute } = subtractMinutes(t.dueTime, adv);
    const fireAt = new Date(y, (m || 1) - 1, d || 1, hour, minute, 0, 0).getTime();
    if (fireAt <= nowMs + 5000) continue;
    if (payload.length >= 45) break;

    payload.push({
      id: TASK_BASE_ID + payload.length,
      title: `Task: ${t.title}`,
      body: adv > 0 ? `Due in ${adv} min (${t.dueTime})` : 'Scheduled task is due now.',
      channelId: ALARM_CHANNEL_ID,
      deepLink: 'https://localhost/kora/',
      actions: ACTION_MAP.ACTION_TASK,
      extra: { taskId: t.id },
      repeats: false,
      atMs: fireAt,
    });
  }

  if (payload.length > 0) {
    await HeyPalNotif.scheduleSilent({ notifications: payload }).catch(() => {});
  }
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

/**
 * Schedules two thoughtful notifications for every upcoming dated memory:
 *  1) Evening before: suggests a calm 25m Focus prep session (/life/focus/)
 *  2) Event day afternoon/evening: asks "How did <event> go?" (/chat/)
 */
export async function scheduleMemoryFollowUpNotifications(): Promise<number> {
  if (!Capacitor.isNativePlatform()) return 0;
  await ensureKoraNotificationChannel();
  const state = await getKoraNotificationPermissionState();
  if (state !== 'granted') return 0;

  await HeyPalNotif.cancelSilent({ ids: Array.from({ length: 50 }, (_, i) => MEMORY_BASE_ID + i) }).catch(() => {});

  const [profile, rawMemories] = await Promise.all([
    db.koraProfile.get('kora').catch(() => undefined),
    db.memories.toArray().catch(() => []),
  ]);
  if (!profile || profile.memoryEnabled === false || profile.proactiveFrequency === 'off') return 0;

  const sleepHr = parseInt((profile.sleepTime || '23:00').split(':')[0], 10);
  const wakeHr = parseInt((profile.wakeTime || '07:00').split(':')[0], 10);
  const prepHour = Number.isNaN(sleepHr) ? 19 : Math.max(18, Math.min(21, sleepHr - 3));
  const askHour = Number.isNaN(wakeHr) ? 17 : Math.max(16, Math.min(20, wakeHr + 10));
  const nowMs = Date.now();
  const today = todayISO();

  const payload: SilentNotifPayload[] = [];
  let slot = 0;

  for (const m of rawMemories) {
    if (!m.followUpDate || m.followUpDate < today || m.followUpAsked || slot >= 48) continue;
    const text = m.encrypted ? await decryptText(m.content) : m.content;
    const match = text.match(
      /\b(exam|test|quiz|interview|presentation|meeting|appointment|viva|deadline|trip|flight|match|race|demo|review|birthday)\b/i
    );
    const topic = match ? match[1].toLowerCase() : 'event';
    const [yy, mm, dd] = m.followUpDate.split('-').map(Number);
    if (!yy || !mm || !dd) continue;

    // 1. Evening-before focus prep notification
    const eve = new Date(yy, mm - 1, dd - 1, prepHour, 0, 0, 0);
    if (eve.getTime() > nowMs + 60_000) {
      payload.push({
        id: MEMORY_BASE_ID + slot++,
        title: `Prep for tomorrow's ${topic}`,
        body: `Want a calm 25m focus session tonight to feel ready?`,
        channelId: AUTO_LOG_CHANNEL_ID,
        deepLink: 'https://localhost/life/focus/',
        repeats: false,
        atMs: eve.getTime(),
      });
    }

    // 2. Event-day follow-up notification
    const dayOf = new Date(yy, mm - 1, dd, askHour, 0, 0, 0);
    if (dayOf.getTime() > nowMs + 60_000 && slot < 50) {
      payload.push({
        id: MEMORY_BASE_ID + slot++,
        title: `How did your ${topic} go?`,
        body: `Tap to tell ${profile.companionName?.trim() || 'HeyPal'} how it went today.`,
        channelId: AUTO_LOG_CHANNEL_ID,
        deepLink: 'https://localhost/chat/',
        repeats: false,
        atMs: dayOf.getTime(),
      });
    }
  }

  if (payload.length > 0) {
    await HeyPalNotif.scheduleSilent({ notifications: payload }).catch(() => {});
  }
  return payload.length;
}

let isReschedulingAlarms = false;
let queuedRescheduleProfile: DBKoraProfile | null = null;

export async function rescheduleAllKoraNotifications(profile: DBKoraProfile): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  if (isReschedulingAlarms) {
    queuedRescheduleProfile = profile;
    return;
  }
  isReschedulingAlarms = true;
  try {
    await rescheduleAllKoraNotificationsInner(profile);
  } finally {
    isReschedulingAlarms = false;
    const next = queuedRescheduleProfile;
    queuedRescheduleProfile = null;
    if (next) {
      await rescheduleAllKoraNotifications(next).catch(() => {});
    }
  }
}

async function rescheduleAllKoraNotificationsInner(profile: DBKoraProfile): Promise<void> {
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
  await scheduleTaskNotifications();
  await scheduleDayPlannerNotifications();
  await scheduleMemoryFollowUpNotifications();
  for (const r of reminders) {
    if (r.enabled !== false && !r.completed) {
      await scheduleAlarmWithResult(r);
    } else if (r.notifId) {
      await cancelNotificationById(r.notifId);
    }
  }
  for (const m of medicines) await scheduleMedicineWithResult(m);
  for (const b of bills) {
    if (b.reminderEnabled) await scheduleBillReminder(b);
    else if (b.notifId) await cancelNotificationById(b.notifId);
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
