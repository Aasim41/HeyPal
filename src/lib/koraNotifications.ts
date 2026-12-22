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
import { addWater, awardXp, formatLitres, saveHealthLog } from './koraStore';
import { syncKoraWidgetSnapshot } from './koraWidgetBridge';

export const ALARM_CHANNEL_ID = 'heypal_alarms';
export const AUTO_LOG_CHANNEL_ID = 'heypal_auto_logs';

const WATER_ID_BASE = 8100;
const SLEEP_WIND_DOWN_ID = 8200;
const AUTO_MOOD_ID_BASE = 8300;
const AUTO_STEPS_ID_BASE = 8400;
const AUTO_SLEEP_CHECK_ID = 8500;

let actionTypesRegistered = false;

export function makeNumericId(seed?: number): number {
  if (seed && Number.isFinite(seed) && seed > 0) return Math.floor(seed);
  return Math.floor(10000 + Math.random() * 180000) * 10;
}

export async function ensureKoraNotificationChannel(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.createChannel({
      id: ALARM_CHANNEL_ID,
      name: 'HeyPal Alarms & Reminders',
      description: 'Alarm-style reminders and medicine doses ringing at or before their exact time',
      importance: 5, // MAX — pops over lock/screen with sound & vibration
      visibility: 1,
      sound: 'default',
      vibration: true,
    });
    await LocalNotifications.createChannel({
      id: AUTO_LOG_CHANNEL_ID,
      name: 'HeyPal Quick Check-Ins',
      description: 'Automatic water, mood, steps & sleep check-ins with one-tap log buttons',
      importance: 4,
      visibility: 1,
      sound: 'default',
      vibration: true,
    });
  } catch (err) {
    console.warn('Could not create notification channels:', err);
  }
}

/**
 * Registers real Android notification action buttons so users complete logs
 * right from the notification shade WITHOUT opening the app UI.
 */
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
          id: 'ACTION_STEPS',
          actions: [
            { id: 'steps_1000', title: '+1,000 Steps' },
            { id: 'steps_done', title: 'Done' },
          ],
        },
        {
          id: 'ACTION_SLEEP',
          actions: [
            { id: 'sleep_7', title: '7 hrs' },
            { id: 'sleep_8', title: '8 hrs' },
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

/**
 * Handles one-tap notification action buttons directly into IndexedDB.
 */
export async function handleLocalNotificationAction(event: ActionPerformed): Promise<string | null> {
  const actionId = event.actionId;
  const extra = (event.notification?.extra || {}) as Record<string, any>;
  const today = todayISO();

  try {
    if (actionId === 'water_250' || actionId === 'water_500') {
      const ml = actionId === 'water_500' ? 500 : 250;
      const next = await addWater(ml);
      await syncKoraWidgetSnapshot();
      return `Logged +${formatLitres(ml)} water (${formatLitres(next.waterMl)} today)`;
    }

    if (actionId === 'med_taken' && extra.medicineId) {
      const med = await db.medicines.get(extra.medicineId);
      if (med && !med.takenDates?.includes(today)) {
        await db.medicines.update(med.id, {
          takenDates: [...(med.takenDates || []), today],
          pillsLeft: Math.max(0, med.pillsLeft - 1),
        });
      }
      return med ? `Marked ${med.name} taken` : 'Medicine marked taken';
    }

    if (actionId === 'med_snooze' && extra.medicineId) {
      const med = await db.medicines.get(extra.medicineId);
      if (med && Capacitor.isNativePlatform()) {
        await LocalNotifications.schedule({
          notifications: [
            {
              id: makeNumericId(),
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
      return `Mood logged: ${tag}`;
    }

    if (actionId === 'steps_1000') {
      const cur = await db.healthLogs.get(`health_${today}`);
      await saveHealthLog({ steps: (cur?.steps || 0) + 1000 });
      await awardXp(5, 1);
      return 'Added +1,000 steps';
    }

    if (actionId === 'sleep_7' || actionId === 'sleep_8') {
      const hrs = actionId === 'sleep_8' ? 8 : 7;
      await saveHealthLog({ sleepHours: hrs });
      await awardXp(8, 2);
      return `Logged ${hrs} hrs sleep`;
    }

    if (actionId === 'rem_done' && extra.reminderId) {
      await db.reminders.update(extra.reminderId, { completed: true });
      return 'Reminder marked done';
    }

    if (actionId === 'rem_snooze' && extra.reminderId) {
      const rem = await db.reminders.get(extra.reminderId);
      if (rem && Capacitor.isNativePlatform()) {
        await LocalNotifications.schedule({
          notifications: [
            {
              id: makeNumericId(),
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

export async function requestKoraNotificationPermission(): Promise<boolean> {
  try {
    if (Capacitor.isNativePlatform()) {
      await ensureKoraNotificationChannel();
      await registerHeyPalActionTypes();
      const status = await LocalNotifications.requestPermissions();
      return status.display === 'granted';
    }
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'granted') return true;
      const perm = await Notification.requestPermission();
      return perm === 'granted';
    }
  } catch {}
  return false;
}

function subtractMinutes(hhmm: string, advanceMinutes: number): { hour: number; minute: number } {
  const [hh, mm] = (hhmm || '09:00').split(':').map((n) => parseInt(n, 10));
  const safeH = Math.max(0, Math.min(23, Number.isFinite(hh) ? hh : 9));
  const safeM = Math.max(0, Math.min(59, Number.isFinite(mm) ? mm : 0));
  const total = ((safeH * 60 + safeM - Math.max(0, advanceMinutes)) % 1440 + 1440) % 1440;
  return { hour: Math.floor(total / 60), minute: total % 60 };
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
  } catch {}
}

/**
 * Alarm-style reminder: rings ONCE sharply AT or BEFORE the scheduled time (advanceMinutes).
 * Never spams throughout the day.
 */
export async function scheduleUserReminder(rem: DBReminder): Promise<number> {
  const notifId = rem.notifId || makeNumericId();
  if (rem.enabled === false) {
    await cancelNotificationById(notifId);
    return notifId;
  }
  if (!Capacitor.isNativePlatform()) return notifId;

  const granted = await requestKoraNotificationPermission();
  if (!granted) return notifId;

  try {
    await ensureKoraNotificationChannel();
    await registerHeyPalActionTypes();
    await cancelNotificationById(notifId);

    const adv = Math.max(0, rem.advanceMinutes || 0);
    const { hour, minute } = subtractMinutes(rem.timeHHMM || '09:00', adv);
    const at = computeNextTriggerDate(rem);

    const bodyText =
      adv > 0
        ? `Starts in ${adv} min (${rem.timeHHMM})${rem.note ? ` — ${rem.note}` : ''}`
        : rem.note?.trim() || 'Alarm from HeyPal';

    const base = {
      title: rem.title,
      body: bodyText,
      channelId: ALARM_CHANNEL_ID,
      actionTypeId: 'ACTION_ALARM',
      extra: { reminderId: rem.id, category: rem.category || 'custom' },
    };

    if (rem.repeat === 'daily') {
      await LocalNotifications.schedule({
        notifications: [{ ...base, id: notifId, schedule: { on: { hour, minute }, repeats: true, allowWhileIdle: true } }],
      });
    } else if (rem.repeat === 'weekly') {
      await LocalNotifications.schedule({
        notifications: [{ ...base, id: notifId, schedule: { on: { weekday: at.getDay() + 1, hour, minute }, repeats: true, allowWhileIdle: true } }],
      });
    } else if (rem.repeat === 'weekdays') {
      await LocalNotifications.schedule({
        notifications: [2, 3, 4, 5, 6].map((weekday, idx) => ({
          ...base,
          id: notifId + idx,
          schedule: { on: { weekday, hour, minute }, repeats: true, allowWhileIdle: true },
        })),
      });
    } else {
      await LocalNotifications.schedule({
        notifications: [{ ...base, id: notifId, schedule: { at, allowWhileIdle: true } }],
      });
    }
  } catch (err) {
    console.warn('scheduleUserReminder failed:', err);
  }
  return notifId;
}

export async function scheduleSmartWaterReminders(profile: DBKoraProfile): Promise<number> {
  if (Capacitor.isNativePlatform()) {
    try {
      await LocalNotifications.cancel({
        notifications: Array.from({ length: 12 }, (_, i) => ({ id: WATER_ID_BASE + i })),
      });
    } catch {}
  }
  if (!profile.waterRemindersEnabled) return 0;

  const [wh, wm] = (profile.wakeTime || '07:00').split(':').map((n) => parseInt(n, 10));
  const [sh, sm] = (profile.sleepTime || '23:00').split(':').map((n) => parseInt(n, 10));
  const startMin = (Number.isFinite(wh) ? wh : 7) * 60 + (Number.isFinite(wm) ? wm : 0) + 60;
  let endMin = (Number.isFinite(sh) ? sh : 23) * 60 + (Number.isFinite(sm) ? sm : 0) - 60;
  if (endMin <= startMin) endMin = startMin + 10 * 60;

  const intervalMin = Math.max(90, Math.round((profile.waterIntervalHours || 2.5) * 60));
  const times: Array<{ hour: number; minute: number }> = [];
  for (let t = startMin; t <= endMin && times.length < 7; t += intervalMin) {
    times.push({ hour: Math.floor(t / 60) % 24, minute: t % 60 });
  }

  if (Capacitor.isNativePlatform() && times.length > 0) {
    const granted = await requestKoraNotificationPermission();
    if (granted) {
      await ensureKoraNotificationChannel();
      await registerHeyPalActionTypes();
      await LocalNotifications.schedule({
        notifications: times.map((slot, idx) => ({
          id: WATER_ID_BASE + idx,
          title: 'Quick water check-in',
          body: `Tap below to log toward your ${formatLitres(profile.waterGoalMl || 2500)} goal.`,
          channelId: AUTO_LOG_CHANNEL_ID,
          actionTypeId: 'ACTION_WATER',
          schedule: { on: { hour: slot.hour, minute: slot.minute }, repeats: true, allowWhileIdle: true },
        })),
      });
    }
  }
  return times.length;
}

/**
 * Automatic daily check-ins (mood 3x/day, steps 1x/day, morning sleep check)
 * with direct one-tap logging buttons — zero manual setup required!
 */
export async function scheduleAutoDailyCheckIns(profile: DBKoraProfile): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const granted = await requestKoraNotificationPermission();
  if (!granted) return;

  try {
    await LocalNotifications.cancel({
      notifications: [
        { id: AUTO_MOOD_ID_BASE },
        { id: AUTO_MOOD_ID_BASE + 1 },
        { id: AUTO_MOOD_ID_BASE + 2 },
        { id: AUTO_STEPS_ID_BASE },
        { id: AUTO_SLEEP_CHECK_ID },
      ],
    });
  } catch {}

  await ensureKoraNotificationChannel();
  await registerHeyPalActionTypes();

  const [wh, wm] = (profile.wakeTime || '07:00').split(':').map((n) => parseInt(n, 10));
  const [sh, sm] = (profile.sleepTime || '23:00').split(':').map((n) => parseInt(n, 10));
  const wakeMin = (Number.isFinite(wh) ? wh : 7) * 60 + (Number.isFinite(wm) ? wm : 0);
  const sleepMin = (Number.isFinite(sh) ? sh : 23) * 60 + (Number.isFinite(sm) ? sm : 0);
  const span = sleepMin > wakeMin ? sleepMin - wakeMin : 960;

  const atMin = (m: number) => ({
    hour: Math.floor(((m % 1440) + 1440) % 1440 / 60),
    minute: ((m % 1440) + 1440) % 60,
  });

  const goals = profile.primaryGoals || ['health', 'focus', 'wellness'];
  const batch: any[] = [];

  if (goals.includes('wellness')) {
    const slots = [
      { id: AUTO_MOOD_ID_BASE, label: 'Morning check-in', time: atMin(wakeMin + Math.round(span * 0.15)) },
      { id: AUTO_MOOD_ID_BASE + 1, label: 'Afternoon check-in', time: atMin(wakeMin + Math.round(span * 0.5)) },
      { id: AUTO_MOOD_ID_BASE + 2, label: 'Evening check-in', time: atMin(wakeMin + Math.round(span * 0.82)) },
    ];
    for (const s of slots) {
      batch.push({
        id: s.id,
        title: s.label,
        body: 'Tap to log how you feel without opening HeyPal.',
        channelId: AUTO_LOG_CHANNEL_ID,
        actionTypeId: 'ACTION_MOOD',
        schedule: { on: s.time, repeats: true, allowWhileIdle: true },
      });
    }
  }

  if (goals.includes('health')) {
    batch.push({
      id: AUTO_SLEEP_CHECK_ID,
      title: 'How was your sleep?',
      body: 'Quick one-tap sleep log for today.',
      channelId: AUTO_LOG_CHANNEL_ID,
      actionTypeId: 'ACTION_SLEEP',
      schedule: { on: atMin(wakeMin + 25), repeats: true, allowWhileIdle: true },
    });
    batch.push({
      id: AUTO_STEPS_ID_BASE,
      title: 'Afternoon walk check-in',
      body: 'Add steps right from this notification.',
      channelId: AUTO_LOG_CHANNEL_ID,
      actionTypeId: 'ACTION_STEPS',
      schedule: { on: atMin(wakeMin + Math.round(span * 0.65)), repeats: true, allowWhileIdle: true },
    });
  }

  if (batch.length > 0) {
    try {
      await LocalNotifications.schedule({ notifications: batch });
    } catch {}
  }
}

export async function scheduleSleepWindDown(profile: DBKoraProfile): Promise<void> {
  await cancelNotificationById(SLEEP_WIND_DOWN_ID);
  if (!profile.sleepWindDownReminder || !Capacitor.isNativePlatform()) return;

  const granted = await requestKoraNotificationPermission();
  if (!granted) return;

  const t = subtractMinutes(profile.sleepTime || '23:00', 30);
  try {
    await ensureKoraNotificationChannel();
    await LocalNotifications.schedule({
      notifications: [
        {
          id: SLEEP_WIND_DOWN_ID,
          title: 'Wind down for sleep',
          body: `Bedtime is ${profile.sleepTime || '23:00'}. Set your phone aside and rest well.`,
          channelId: AUTO_LOG_CHANNEL_ID,
          schedule: { on: t, repeats: true, allowWhileIdle: true },
        },
      ],
    });
  } catch {}
}

export async function scheduleMedicineReminder(med: DBMedicine): Promise<number> {
  const notifId = med.notifId || makeNumericId();
  if (!Capacitor.isNativePlatform()) return notifId;
  const granted = await requestKoraNotificationPermission();
  if (!granted) return notifId;

  const { hour, minute } = subtractMinutes(med.timeHHMM || '09:00', 0);
  try {
    await ensureKoraNotificationChannel();
    await registerHeyPalActionTypes();
    await cancelNotificationById(notifId);
    await LocalNotifications.schedule({
      notifications: [
        {
          id: notifId,
          title: `Medicine: ${med.name}`,
          body: `${med.dosage || 'Scheduled dose'}${med.pillsLeft <= med.lowAlertAt ? ' — low stock, refill soon' : ''}`,
          channelId: ALARM_CHANNEL_ID,
          actionTypeId: 'ACTION_MEDICINE',
          extra: { medicineId: med.id },
          schedule: { on: { hour, minute }, repeats: true, allowWhileIdle: true },
        },
      ],
    });
  } catch {}
  return notifId;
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
          title: `Bill due: ${bill.name}`,
          body: `Amount: ${bill.amount}.`,
          channelId: ALARM_CHANNEL_ID,
          schedule: { at: target, allowWhileIdle: true },
        },
      ],
    });
  } catch {}
  return notifId;
}

export async function rescheduleAllKoraNotifications(profile: DBKoraProfile): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const state = await getKoraNotificationPermissionState();
  if (state !== 'granted') return;

  await ensureKoraNotificationChannel();
  await registerHeyPalActionTypes();
  const [reminders, medicines, bills] = await Promise.all([
    db.reminders.toArray().catch(() => []),
    db.medicines.toArray().catch(() => []),
    db.recurringBills.toArray().catch(() => []),
  ]);

  await scheduleSmartWaterReminders(profile);
  await scheduleAutoDailyCheckIns(profile);
  await scheduleSleepWindDown(profile);
  for (const r of reminders) {
    if (r.enabled !== false) await scheduleUserReminder(r);
  }
  for (const m of medicines) await scheduleMedicineReminder(m);
  for (const b of bills) {
    if (b.reminderEnabled) await scheduleBillReminder(b);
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
      body: r.advanceMinutes ? `Starts in ${r.advanceMinutes} min (${r.timeHHMM})` : r.note || 'Alarm reminder',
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
        new Notification(d.title, { body: d.body });
      } catch {}
    }
  }
  return due;
}
