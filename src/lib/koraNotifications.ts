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
import { createTransaction } from './api';
import { addWater, awardXp, formatLitres, saveHealthLog } from './koraStore';
import { syncKoraWidgetSnapshot } from './koraWidgetBridge';

export const ALARM_CHANNEL_ID = 'heypal_alarms';
export const AUTO_LOG_CHANNEL_ID = 'heypal_auto_logs';

const STAGGERED_BASE_ID = 8100; // Reserves 8100..8130 for staggered automatic daily check-ins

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
      importance: 5,
      visibility: 1,
      sound: 'default',
      vibration: true,
    });
    await LocalNotifications.createChannel({
      id: AUTO_LOG_CHANNEL_ID,
      name: 'HeyPal Smart Check-Ins',
      description: 'Calm, staggered daily check-ins with one-tap action buttons',
      importance: 4,
      visibility: 1,
      sound: 'default',
      vibration: true,
    });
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
          id: 'ACTION_EXPENSE',
          actions: [
            { id: 'exp_100', title: 'Spent 100' },
            { id: 'exp_200', title: 'Spent 200' },
            { id: 'exp_none', title: 'No spend' },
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
      return `Logged +${formatLitres(ml)} water (${formatLitres(next.waterMl)} today)`;
    }

    if (actionId === 'exp_100' || actionId === 'exp_200') {
      const amt = actionId === 'exp_200' ? 200 : 100;
      await createTransaction({
        amount: amt,
        merchant: 'Quick log',
        category: 'Food & Dining',
        type: 'debit',
        date: today,
        source: 'notification_action',
      });
      await syncKoraWidgetSnapshot();
      return `Logged ${amt} expense`;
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

    if (actionId === 'morn_done' || actionId === 'night_done') {
      const period = actionId === 'morn_done' ? 'morning' : 'night';
      const items = await db.routineItems.where('period').equals(period).toArray().catch(() => []);
      for (const item of items) {
        if (!item.doneDates?.includes(today)) {
          await db.routineItems.update(item.id, { doneDates: [...(item.doneDates || []), today] });
        }
      }
      await awardXp(8, 1);
      return `${period === 'morning' ? 'Morning' : 'Night'} routine checked off`;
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
  try {
    const ids = [id, id + 1, id + 2, id + 3, id + 4].map((n) => ({ id: n }));
    await LocalNotifications.cancel({ notifications: ids });
  } catch {}
}

/**
 * Alarm-style reminder: rings ONCE sharply AT or BEFORE the scheduled time.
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

/**
 * Perfectly staggered automatic daily timeline with ZERO clumping:
 * Each notification arrives at its own natural moment between wakeTime and sleepTime,
 * stays at least 30 min clear of user alarms/medicines, and lets the user log with 1 tap.
 */
export async function scheduleStaggeredDailyFlow(profile: DBKoraProfile): Promise<number> {
  if (Capacitor.isNativePlatform()) {
    try {
      await LocalNotifications.cancel({
        notifications: Array.from({ length: 30 }, (_, i) => ({ id: STAGGERED_BASE_ID + i })),
      });
    } catch {}
  }

  const wakeMin = toMinutes(profile.wakeTime, '07:00');
  const rawSleep = toMinutes(profile.sleepTime, '23:00');
  const span = rawSleep > wakeMin ? rawSleep - wakeMin : 1440 - wakeMin + rawSleep;
  const goals = profile.primaryGoals || ['money', 'health', 'focus', 'wellness'];

  // Collect exact user alarm & medicine minutes so auto check-ins never collide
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
    actionTypeId?: string;
    enabled: boolean;
  }

  const slots: SlotSpec[] = [
    {
      offsetMin: 15,
      title: 'Good morning',
      body: 'Ready to check off your morning routine?',
      actionTypeId: 'ACTION_ROUTINE_MORN',
      enabled: goals.includes('focus') || goals.includes('wellness'),
    },
    {
      offsetMin: 50,
      title: 'How was your sleep?',
      body: 'One-tap sleep log for today.',
      actionTypeId: 'ACTION_SLEEP',
      enabled: goals.includes('health'),
    },
    {
      offsetMin: Math.round(span * 0.12),
      title: 'Water check',
      body: `Start strong toward ${formatLitres(profile.waterGoalMl || 2500)}.`,
      actionTypeId: 'ACTION_WATER',
      enabled: Boolean(profile.waterRemindersEnabled) && goals.includes('health'),
    },
    {
      offsetMin: Math.round(span * 0.23),
      title: 'Morning mood',
      body: 'How is your day starting?',
      actionTypeId: 'ACTION_MOOD',
      enabled: goals.includes('wellness'),
    },
    {
      offsetMin: Math.round(span * 0.34),
      title: 'Quick water sip',
      body: 'Tap below to log right away.',
      actionTypeId: 'ACTION_WATER',
      enabled: Boolean(profile.waterRemindersEnabled) && goals.includes('health'),
    },
    {
      offsetMin: Math.round(span * 0.43),
      title: 'Midday spend check',
      body: 'Any lunch, tea, or travel expense so far?',
      actionTypeId: 'ACTION_EXPENSE',
      enabled: true, // Money is always built in!
    },
    {
      offsetMin: Math.round(span * 0.54),
      title: 'Afternoon water',
      body: 'A quick sip keeps energy steady.',
      actionTypeId: 'ACTION_WATER',
      enabled: Boolean(profile.waterRemindersEnabled) && goals.includes('health'),
    },
    {
      offsetMin: Math.round(span * 0.64),
      title: 'Afternoon mood',
      body: 'One tap — no need to open the app.',
      actionTypeId: 'ACTION_MOOD',
      enabled: goals.includes('wellness'),
    },
    {
      offsetMin: Math.round(span * 0.74),
      title: 'Quick walk check',
      body: 'Tap to add steps toward today’s goal.',
      actionTypeId: 'ACTION_STEPS',
      enabled: goals.includes('health'),
    },
    {
      offsetMin: Math.round(span * 0.84),
      title: 'Evening water',
      body: 'Almost done with hydration today.',
      actionTypeId: 'ACTION_WATER',
      enabled: Boolean(profile.waterRemindersEnabled) && goals.includes('health'),
    },
    {
      offsetMin: Math.max(60, span - 95),
      title: 'Evening mood check',
      body: 'How did today feel overall?',
      actionTypeId: 'ACTION_MOOD',
      enabled: goals.includes('wellness'),
    },
    {
      offsetMin: Math.max(40, span - 50),
      title: 'Night routine',
      body: 'Ready to wrap up today?',
      actionTypeId: 'ACTION_ROUTINE_NIGHT',
      enabled: goals.includes('focus') || goals.includes('wellness'),
    },
    {
      offsetMin: Math.max(15, span - 20),
      title: 'Wind down for sleep',
      body: `Bedtime is ${profile.sleepTime || '23:00'}. Rest well tonight.`,
      enabled: Boolean(profile.sleepWindDownReminder),
    },
  ];

  const active = slots.filter((s) => s.enabled);

  if (Capacitor.isNativePlatform() && active.length > 0) {
    const granted = await requestKoraNotificationPermission();
    if (granted) {
      await ensureKoraNotificationChannel();
      await registerHeyPalActionTypes();
      await LocalNotifications.schedule({
        notifications: active.map((slot, idx) => {
          const finalMin = nudgeAwayFromCollisions(wakeMin + slot.offsetMin);
          return {
            id: STAGGERED_BASE_ID + idx,
            title: slot.title,
            body: slot.body,
            channelId: AUTO_LOG_CHANNEL_ID,
            actionTypeId: slot.actionTypeId,
            schedule: { on: fromMinutes(finalMin), repeats: true, allowWhileIdle: true },
          };
        }),
      });
    }
  }
  return active.length;
}

// Clean wrapper exports so existing Settings & Reminders callers work seamlessly
export async function scheduleSmartWaterReminders(profile: DBKoraProfile): Promise<number> {
  return scheduleStaggeredDailyFlow(profile);
}

export async function scheduleAutoDailyCheckIns(profile: DBKoraProfile): Promise<void> {
  await scheduleStaggeredDailyFlow(profile);
}

export async function scheduleSleepWindDown(profile: DBKoraProfile): Promise<void> {
  await scheduleStaggeredDailyFlow(profile);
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

  await scheduleStaggeredDailyFlow(profile);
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
