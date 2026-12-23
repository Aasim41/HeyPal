'use client';

import { Capacitor } from '@capacitor/core';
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
import { addWater, awardXp, formatLitres } from './koraStore';
import { syncKoraWidgetSnapshot } from './koraWidgetBridge';
import { emitDataUpdated } from './dataEvents';
import { detectRecurringExpenses } from './recurringDetector';

// v2 channel IDs replace earlier channels that had invalid sound: 'default'
// (Capacitor resolves any non-empty sound string to res/raw/<name>, breaking Android channels).
export const ALARM_CHANNEL_ID = 'heypal_alarms_v2';
export const AUTO_LOG_CHANNEL_ID = 'heypal_auto_logs_v2';
const LEGACY_CHANNEL_IDS = ['heypal_alarms', 'heypal_auto_logs'];

const STAGGERED_BASE_ID = 8100; // Reserves 8100..8129 for silent background personalized flow
const RECURRING_BASE_ID = 8200; // Reserves 8200..8229 for auto-detected recurring expense warnings

// Attach both monochrome status-bar badge (smallIcon) and full-color Concept 3 app icon (largeIcon)
const NOTIF_ICON_PROPS = {
  smallIcon: 'ic_stat_heypal',
  largeIcon: 'heypal_notif_icon',
  iconColor: '#2A6B4F',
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
    } catch {
      // Ignore if legacy channel never existed
    }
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
      // Intentionally omit `sound` so Android uses its native system default notification sound.
    });
    await LocalNotifications.createChannel({
      id: AUTO_LOG_CHANNEL_ID,
      name: 'HeyPal Daily Check-Ins',
      description: 'Calm, personalized check-ins with one-tap automatic logging',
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
      types: [
        {
          id: 'ACTION_WATER',
          actions: [
            { id: 'water_250', title: '+0.25 L' },
            { id: 'water_500', title: '+0.5 L' },
          ],
        },
        {
          id: 'ACTION_MEDICINE',
          actions: [
            { id: 'med_taken', title: 'Taken' },
            { id: 'med_snooze', title: 'Snooze 15m' },
          ],
        },
        {
          id: 'ACTION_MOOD',
          actions: [
            { id: 'mood_5', title: 'Great' },
            { id: 'mood_4', title: 'Good' },
            { id: 'mood_2', title: 'Low' },
          ],
        },
        {
          id: 'ACTION_ROUTINE_MORN',
          actions: [
            { id: 'morn_done', title: 'Started' },
            { id: 'morn_later', title: 'Later' },
          ],
        },
        {
          id: 'ACTION_ROUTINE_NIGHT',
          actions: [
            { id: 'night_done', title: 'All set' },
            { id: 'night_later', title: 'Later' },
          ],
        },
        {
          id: 'ACTION_ALARM',
          actions: [
            { id: 'rem_done', title: 'Done' },
            { id: 'rem_snooze', title: 'Snooze 10m' },
          ],
        },
      ],
    });
    actionTypesRegistered = true;
  } catch (err) {
    console.warn('Could not register notification action types:', err);
  }
}

export async function handleLocalNotificationAction(event: ActionPerformed): Promise<string | null> {
  const actionId = event.actionId;
  const extra = (event.notification?.extra || {}) as Record<string, any>;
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

    if (actionId === 'med_snooze' && extra.medicineId) {
      const med = await db.medicines.get(extra.medicineId);
      if (med && Capacitor.isNativePlatform()) {
        await ensureKoraNotificationChannel();
        await LocalNotifications.schedule({
          notifications: [
            {
              id: makeNumericId(),
              ...NOTIF_ICON_PROPS,
              title: `Medicine: ${med.name}`,
              body: `${med.dosage || 'Scheduled dose'} (snoozed)`,
              channelId: ALARM_CHANNEL_ID,
              actionTypeId: 'ACTION_MEDICINE',
              extra: { medicineId: med.id },
              schedule: { at: new Date(Date.now() + 15 * 60000), allowWhileIdle: true },
            },
          ],
        });
      }
      return 'Medicine snoozed 15 min';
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
      return 'Alarm marked done';
    }

    if (actionId === 'rem_snooze' && extra.reminderId) {
      const rem = await db.reminders.get(extra.reminderId);
      if (rem && Capacitor.isNativePlatform()) {
        await ensureKoraNotificationChannel();
        await LocalNotifications.schedule({
          notifications: [
            {
              id: makeNumericId(),
              ...NOTIF_ICON_PROPS,
              title: rem.title,
              body: rem.note || 'Snoozed alarm from HeyPal',
              channelId: ALARM_CHANNEL_ID,
              actionTypeId: 'ACTION_ALARM',
              extra: { reminderId: rem.id },
              schedule: { at: new Date(Date.now() + 10 * 60000), allowWhileIdle: true },
            },
          ],
        });
      }
      return 'Alarm snoozed 10 min';
    }
  } catch (err) {
    console.warn('Action handler failed:', err);
  }
  return null;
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

function fromMinutes(totalMin: number): { hour: number; minute: number; second: number } {
  const norm = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  return { hour: Math.floor(norm / 60), minute: norm % 60, second: 0 };
}

function subtractMinutes(hhmm: string, advanceMinutes: number): { hour: number; minute: number; second: number } {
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
  try {
    const ids = [id, id + 1, id + 2, id + 3, id + 4].map((n) => ({ id: n }));
    await LocalNotifications.cancel({ notifications: ids });
  } catch (err) {
    console.warn('cancelNotificationById failed:', err);
  }
}

/**
 * Sharp alarm-style notification: rings ONCE AT or BEFORE the scheduled time (on :00 seconds).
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
  if (!granted) {
    return { notifId, scheduled: false, reason: 'permission_denied' };
  }

  try {
    await ensureKoraNotificationChannel();
    await registerHeyPalActionTypes();
    await cancelNotificationById(notifId);

    const adv = Math.max(0, rem.advanceMinutes || 0);
    const { hour, minute, second } = subtractMinutes(rem.timeHHMM || '09:00', adv);
    const at = computeNextTriggerDate(rem);
    const bodyText =
      adv > 0
        ? `Starts in ${adv} min (${rem.timeHHMM})${rem.note ? ` — ${rem.note}` : ''}`
        : rem.note?.trim() || 'Alarm from HeyPal';

    const base = {
      ...NOTIF_ICON_PROPS,
      title: rem.title,
      body: bodyText,
      channelId: ALARM_CHANNEL_ID,
      actionTypeId: 'ACTION_ALARM',
      extra: { reminderId: rem.id, category: rem.category || 'custom' },
    };

    if (rem.repeat === 'daily') {
      await LocalNotifications.schedule({
        notifications: [{ ...base, id: notifId, schedule: { on: { hour, minute, second }, repeats: true, allowWhileIdle: true } }],
      });
    } else if (rem.repeat === 'weekly') {
      await LocalNotifications.schedule({
        notifications: [{ ...base, id: notifId, schedule: { on: { weekday: at.getDay() + 1, hour, minute, second }, repeats: true, allowWhileIdle: true } }],
      });
    } else if (rem.repeat === 'weekdays') {
      await LocalNotifications.schedule({
        notifications: [2, 3, 4, 5, 6].map((weekday, idx) => ({
          ...base,
          id: notifId + idx,
          schedule: { on: { weekday, hour, minute, second }, repeats: true, allowWhileIdle: true },
        })),
      });
    } else {
      await LocalNotifications.schedule({
        notifications: [{ ...base, id: notifId, schedule: { at, allowWhileIdle: true } }],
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
        night: `${name}, wrap up tasks and log today's hours.`,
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
 * Silent, sleep-time-anchored, personalized daily flow with one-tap automatic logging.
 * Runs quietly in the background without exposing clutter or toggles in the UI.
 */
export async function scheduleStaggeredDailyFlow(profile: DBKoraProfile): Promise<number> {
  if (Capacitor.isNativePlatform()) {
    try {
      await LocalNotifications.cancel({
        notifications: Array.from({ length: 30 }, (_, i) => ({ id: STAGGERED_BASE_ID + i })),
      });
    } catch {}
  }

  const firstName = (profile.userName || '').trim().split(' ')[0] || 'there';
  const wakeMin = toMinutes(profile.wakeTime, '07:00');
  const rawSleep = toMinutes(profile.sleepTime, '23:00');
  const span = rawSleep > wakeMin ? rawSleep - wakeMin : 1440 - wakeMin + rawSleep;
  const waterGoalText = formatLitres(profile.waterGoalMl || 2500);
  const stepGoal = profile.stepGoal || 8000;
  const roleCopy = getRoleFocusLine(profile);
  const goals = profile.primaryGoals || ['money', 'health', 'focus', 'wellness'];
  const isRestDay = (profile.restDays || []).includes(new Date().getDay());
  const today = todayISO();

  // Pull today's live metrics so the end-of-day summary notification shows real numbers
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

  // Keep background notifications >= 30 min clear of user alarms and medicines
  const occupied: number[] = [];
  const [rems, meds] = await Promise.all([
    db.reminders.toArray().catch(() => []),
    db.medicines.toArray().catch(() => []),
  ]);
  for (const r of rems) {
    if (r.enabled !== false && r.timeHHMM) occupied.push(toMinutes(r.timeHHMM) - (r.advanceMinutes || 0));
  }
  for (const m of meds) {
    if (m.timeHHMM) occupied.push(toMinutes(m.timeHHMM));
  }

  const nudgeAwayFromCollisions = (targetMin: number): number => {
    let t = targetMin;
    for (let step = 0; step < 3; step++) {
      const clash = occupied.some((o) => Math.abs(((t - o + 1440 + 720) % 1440) - 720) < 30);
      if (!clash) break;
      t += 30;
    }
    occupied.push(t);
    return t;
  };

  interface SlotSpec {
    offsetMin: number;
    title: string;
    body: string;
    largeBody?: string;
    actionTypeId?: string;
    enabled: boolean;
  }

  // Automatic features (Steps, Sleep, digital Expenses) intentionally have NO logging notifications.
  // On planned Rest Days, skip routine wrap-up nudges and keep tone calm and gentle.
  const slots: SlotSpec[] = [
    {
      offsetMin: 25,
      title: 'Morning check-in',
      body: roleCopy.morn,
      actionTypeId: 'ACTION_ROUTINE_MORN',
      enabled: !isRestDay && (goals.includes('focus') || goals.includes('wellness')),
    },
    {
      offsetMin: Math.round(span * 0.14),
      title: isRestDay ? `Easy morning, ${firstName}` : `Hydration start, ${firstName}`,
      body: isRestDay ? `Rest day — sip water at your own pace (${waterGoalText}).` : `Tap to log your first glass toward ${waterGoalText}.`,
      actionTypeId: 'ACTION_WATER',
      enabled: goals.includes('health'),
    },
    {
      offsetMin: Math.round(span * 0.27),
      title: 'Morning mood',
      body: isRestDay ? `Hope your rest day started calmly, ${firstName}.` : `How are you feeling this morning, ${firstName}?`,
      actionTypeId: 'ACTION_MOOD',
      enabled: goals.includes('wellness'),
    },
    {
      offsetMin: Math.round(span * 0.41),
      title: 'Water check',
      body: `One tap keeps you on track for ${waterGoalText}.`,
      actionTypeId: 'ACTION_WATER',
      enabled: goals.includes('health'),
    },
    {
      offsetMin: Math.round(span * 0.56),
      title: 'Afternoon mood',
      body: 'Quick one-tap check — no need to open the app.',
      actionTypeId: 'ACTION_MOOD',
      enabled: !isRestDay && goals.includes('wellness'),
    },
    {
      offsetMin: Math.round(span * 0.69),
      title: 'Afternoon water',
      body: `Stay steady toward ${waterGoalText} today.`,
      actionTypeId: 'ACTION_WATER',
      enabled: goals.includes('health'),
    },
    {
      offsetMin: Math.round(span * 0.84),
      title: 'Evening water',
      body: `Final nudge toward ${waterGoalText} before bedtime.`,
      actionTypeId: 'ACTION_WATER',
      enabled: !isRestDay && goals.includes('health'),
    },
    {
      offsetMin: Math.max(70, span - 95),
      title: 'Evening mood',
      body: `How did today feel overall, ${firstName}?`,
      actionTypeId: 'ACTION_MOOD',
      enabled: goals.includes('wellness'),
    },
    {
      offsetMin: Math.max(40, span - 50),
      title: 'Night wrap-up',
      body: roleCopy.night,
      actionTypeId: 'ACTION_ROUTINE_NIGHT',
      enabled: !isRestDay && (goals.includes('focus') || goals.includes('wellness')),
    },
    {
      offsetMin: Math.max(15, span - 20),
      title: `Today's Summary, ${firstName}`,
      body: summaryCompact,
      largeBody: summaryFull,
      enabled: true,
    },
  ];

  const active = slots.filter((s) => s.enabled);

  if (Capacitor.isNativePlatform() && active.length > 0) {
    const state = await getKoraNotificationPermissionState();
    if (state === 'granted') {
      try {
        await ensureKoraNotificationChannel();
        await registerHeyPalActionTypes();
        await LocalNotifications.schedule({
          notifications: active.map((slot, idx) => {
            const finalMin = nudgeAwayFromCollisions(wakeMin + slot.offsetMin);
            return {
              id: STAGGERED_BASE_ID + idx,
              ...NOTIF_ICON_PROPS,
              title: slot.title,
              body: slot.body,
              ...(slot.largeBody ? { largeBody: slot.largeBody, summaryText: 'Daily Summary' } : {}),
              channelId: AUTO_LOG_CHANNEL_ID,
              actionTypeId: slot.actionTypeId,
              schedule: { on: fromMinutes(finalMin), repeats: true, allowWhileIdle: true },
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

// Compatibility wrappers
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
  if (!Capacitor.isNativePlatform()) {
    return { notifId, scheduled: true, reason: 'web_only' };
  }
  const granted = await requestKoraNotificationPermission();
  if (!granted) {
    return { notifId, scheduled: false, reason: 'permission_denied' };
  }

  const { hour, minute, second } = subtractMinutes(med.timeHHMM || '09:00', 0);
  try {
    await ensureKoraNotificationChannel();
    await registerHeyPalActionTypes();
    await cancelNotificationById(notifId);
    await LocalNotifications.schedule({
      notifications: [
        {
          id: notifId,
          ...NOTIF_ICON_PROPS,
          title: `Medicine: ${med.name}`,
          body: `${med.dosage || 'Scheduled dose'}${med.pillsLeft <= med.lowAlertAt ? ' — low stock, refill soon' : ''}`,
          channelId: ALARM_CHANNEL_ID,
          actionTypeId: 'ACTION_MEDICINE',
          extra: { medicineId: med.id },
          schedule: { on: { hour, minute, second }, repeats: true, allowWhileIdle: true },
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
    await LocalNotifications.schedule({
      notifications: [
        {
          id: notifId,
          ...NOTIF_ICON_PROPS,
          title: `Bill due: ${bill.name}`,
          body: `Amount: ${bill.amount}.`,
          channelId: ALARM_CHANNEL_ID,
          schedule: { at: target, allowWhileIdle: true },
        },
      ],
    });
  } catch (err) {
    console.warn('scheduleBillReminder failed:', err);
  }
  return notifId;
}

export async function rescheduleAllKoraNotifications(profile: DBKoraProfile): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  await ensureKoraNotificationChannel();
  await registerHeyPalActionTypes();

  const state = await getKoraNotificationPermissionState();
  if (state !== 'granted') return;

  const [reminders, medicines, bills] = await Promise.all([
    db.reminders.toArray().catch(() => []),
    db.medicines.toArray().catch(() => []),
    db.recurringBills.toArray().catch(() => []),
  ]);

  await scheduleStaggeredDailyFlow(profile);
  for (const r of reminders) {
    if (r.enabled !== false) await scheduleAlarmWithResult(r);
  }
  for (const m of medicines) await scheduleMedicineWithResult(m);
  for (const b of bills) {
    if (b.reminderEnabled) await scheduleBillReminder(b);
  }

  // Schedule quiet heads-up warnings 2 days before auto-detected recurring charges
  try {
    await LocalNotifications.cancel({
      notifications: Array.from({ length: 30 }, (_, i) => ({ id: RECURRING_BASE_ID + i })),
    });
    const allTx = await db.transactions.toArray().catch(() => []);
    const { insights } = detectRecurringExpenses(allTx);
    const curSym =
      profile.currency === 'USD' ? '$' : profile.currency === 'EUR' ? '€' : profile.currency === 'GBP' ? '£' : profile.currency === 'AED' ? 'AED ' : '₹';
    const warnable = insights.filter((i) => i.daysUntil >= 2 && i.daysUntil <= 30).slice(0, 15);
    if (warnable.length > 0) {
      await LocalNotifications.schedule({
        notifications: warnable.map((item, idx) => {
          const [y, m, d] = item.nextExpectedDate.split('-').map((n) => parseInt(n, 10));
          const fireAt = new Date(y, m - 1, d - 2, 10, 0, 0, 0);
          return {
            id: RECURRING_BASE_ID + idx,
            ...NOTIF_ICON_PROPS,
            title: `Upcoming charge: ${item.merchant}`,
            body: `Expected in 2 days (~${curSym}${item.avgAmount.toLocaleString()}).`,
            channelId: AUTO_LOG_CHANNEL_ID,
            schedule: { at: fireAt, allowWhileIdle: true },
          };
        }),
      });
    }
  } catch (err) {
    console.warn('Recurring charge alert scheduling skipped:', err);
  }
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
