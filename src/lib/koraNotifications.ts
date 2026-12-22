'use client';

import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { db, todayISO, type DBKoraProfile, type DBMedicine, type DBRecurringBill, type DBReminder } from './db';

export const KORA_CHANNEL_ID = 'kora_reminders';
const WATER_ID_BASE = 8100;
const SLEEP_WIND_DOWN_ID = 8200;

export function makeNumericId(seed?: number): number {
  if (seed && Number.isFinite(seed) && seed > 0) return Math.floor(seed);
  // Keep space of 5 consecutive IDs for Mon-Fri weekday repeats (max < 2^31)
  return Math.floor(10000 + Math.random() * 180000) * 10;
}

export async function ensureKoraNotificationChannel(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.createChannel({
      id: KORA_CHANNEL_ID,
      name: 'HeyPal Reminders',
      description: 'Water nudges, medicines, habits, bills, and custom reminders',
      importance: 4, // HIGH — wakes screen & makes sound reliably
      visibility: 1, // PUBLIC
      sound: 'default',
      vibration: true,
    });
  } catch (err) {
    console.warn('Could not create notification channel:', err);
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

export async function requestKoraNotificationPermission(): Promise<boolean> {
  try {
    if (Capacitor.isNativePlatform()) {
      await ensureKoraNotificationChannel();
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

export function computeNextTriggerDate(rem: {
  timeHHMM?: string;
  dateISO?: string;
  repeat: 'none' | 'daily' | 'weekdays' | 'weekly';
}): Date {
  const [hh, mm] = (rem.timeHHMM || '09:00').split(':').map((n) => parseInt(n, 10));
  const hour = Math.max(0, Math.min(23, Number.isFinite(hh) ? hh : 9));
  const minute = Math.max(0, Math.min(59, Number.isFinite(mm) ? mm : 0));

  if (rem.repeat === 'none' && rem.dateISO) {
    const [y, m, d] = rem.dateISO.split('-').map((n) => parseInt(n, 10));
    if (y && m && d) {
      const target = new Date(y, m - 1, d, hour, minute, 0, 0);
      if (target.getTime() > Date.now() + 5000) return target;
    }
  }

  const next = new Date();
  next.setHours(hour, minute, 0, 0);
  if (next.getTime() <= Date.now() + 5000) {
    next.setDate(next.getDate() + 1);
  }
  if (rem.repeat === 'weekdays') {
    while (next.getDay() === 0 || next.getDay() === 6) {
      next.setDate(next.getDate() + 1);
    }
  }
  return next;
}

export async function cancelNotificationById(id?: number): Promise<void> {
  if (!id || !Capacitor.isNativePlatform()) return;
  try {
    // Cancel base id plus up to 4 weekday sub-ids
    const ids = [id, id + 1, id + 2, id + 3, id + 4].map((n) => ({ id: n }));
    await LocalNotifications.cancel({ notifications: ids });
  } catch {}
}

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
    await cancelNotificationById(notifId);

    const [hh, mm] = (rem.timeHHMM || '09:00').split(':').map((n) => parseInt(n, 10));
    const hour = Math.max(0, Math.min(23, Number.isFinite(hh) ? hh : 9));
    const minute = Math.max(0, Math.min(59, Number.isFinite(mm) ? mm : 0));
    const at = computeNextTriggerDate({
      timeHHMM: rem.timeHHMM,
      dateISO: rem.dateISO,
      repeat: rem.repeat,
    });

    const base = {
      title: rem.title,
      body: rem.note?.trim() || 'Reminder from HeyPal',
      channelId: KORA_CHANNEL_ID,
      extra: { reminderId: rem.id, category: rem.category || 'custom' },
    };

    if (rem.repeat === 'daily') {
      await LocalNotifications.schedule({
        notifications: [
          {
            ...base,
            id: notifId,
            schedule: { on: { hour, minute }, repeats: true, allowWhileIdle: true },
          },
        ],
      });
    } else if (rem.repeat === 'weekly') {
      await LocalNotifications.schedule({
        notifications: [
          {
            ...base,
            id: notifId,
            schedule: {
              on: { weekday: at.getDay() + 1, hour, minute },
              repeats: true,
              allowWhileIdle: true,
            },
          },
        ],
      });
    } else if (rem.repeat === 'weekdays') {
      // Schedule real repeating alerts for Monday (2) through Friday (6)
      await LocalNotifications.schedule({
        notifications: [2, 3, 4, 5, 6].map((weekday, idx) => ({
          ...base,
          id: notifId + idx,
          schedule: {
            on: { weekday, hour, minute },
            repeats: true,
            allowWhileIdle: true,
          },
        })),
      });
    } else {
      await LocalNotifications.schedule({
        notifications: [
          {
            ...base,
            id: notifId,
            schedule: { at, allowWhileIdle: true },
          },
        ],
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
      const cancels = Array.from({ length: 12 }, (_, i) => ({ id: WATER_ID_BASE + i }));
      await LocalNotifications.cancel({ notifications: cancels });
    } catch {}
  }

  if (!profile.waterRemindersEnabled) return 0;

  const [wh, wm] = (profile.wakeTime || '07:00').split(':').map((n) => parseInt(n, 10));
  const [sh, sm] = (profile.sleepTime || '23:00').split(':').map((n) => parseInt(n, 10));
  const safeWh = Math.max(0, Math.min(23, Number.isFinite(wh) ? wh : 7));
  const safeWm = Math.max(0, Math.min(59, Number.isFinite(wm) ? wm : 0));
  const safeSh = Math.max(0, Math.min(23, Number.isFinite(sh) ? sh : 23));
  const safeSm = Math.max(0, Math.min(59, Number.isFinite(sm) ? sm : 0));

  const startMin = safeWh * 60 + safeWm + 45;
  let endMin = safeSh * 60 + safeSm - 45;
  if (endMin <= startMin) endMin = startMin + 12 * 60;

  const intervalMin = Math.max(60, Math.round((profile.waterIntervalHours || 2) * 60));
  const times: Array<{ hour: number; minute: number }> = [];
  for (let t = startMin; t <= endMin && times.length < 10; t += intervalMin) {
    times.push({ hour: Math.floor(t / 60) % 24, minute: t % 60 });
  }

  if (Capacitor.isNativePlatform() && times.length > 0) {
    const granted = await requestKoraNotificationPermission();
    if (granted) {
      await ensureKoraNotificationChannel();
      await LocalNotifications.schedule({
        notifications: times.map((slot, idx) => ({
          id: WATER_ID_BASE + idx,
          title: 'Time for water',
          body: `Take a sip toward your ${profile.waterGoalMl} ml daily goal.`,
          channelId: KORA_CHANNEL_ID,
          schedule: { on: { hour: slot.hour, minute: slot.minute }, repeats: true, allowWhileIdle: true },
        })),
      });
    }
  }
  return times.length;
}

export async function scheduleSleepWindDown(profile: DBKoraProfile): Promise<void> {
  await cancelNotificationById(SLEEP_WIND_DOWN_ID);
  if (!profile.sleepWindDownReminder || !Capacitor.isNativePlatform()) return;

  const granted = await requestKoraNotificationPermission();
  if (!granted) return;

  const [sh, sm] = (profile.sleepTime || '23:00').split(':').map((n) => parseInt(n, 10));
  const safeSh = Math.max(0, Math.min(23, Number.isFinite(sh) ? sh : 23));
  const safeSm = Math.max(0, Math.min(59, Number.isFinite(sm) ? sm : 0));
  const total = (safeSh * 60 + safeSm - 30 + 1440) % 1440;
  try {
    await ensureKoraNotificationChannel();
    await LocalNotifications.schedule({
      notifications: [
        {
          id: SLEEP_WIND_DOWN_ID,
          title: 'Wind down for sleep',
          body: `Bedtime is ${profile.sleepTime || '23:00'}. Set your phone aside and rest well.`,
          channelId: KORA_CHANNEL_ID,
          schedule: { on: { hour: Math.floor(total / 60), minute: total % 60 }, repeats: true, allowWhileIdle: true },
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

  const [hh, mm] = (med.timeHHMM || '09:00').split(':').map((n) => parseInt(n, 10));
  const hour = Math.max(0, Math.min(23, Number.isFinite(hh) ? hh : 9));
  const minute = Math.max(0, Math.min(59, Number.isFinite(mm) ? mm : 0));

  try {
    await ensureKoraNotificationChannel();
    await cancelNotificationById(notifId);
    await LocalNotifications.schedule({
      notifications: [
        {
          id: notifId,
          title: `Medicine: ${med.name}`,
          body: `${med.dosage || 'Scheduled dose'}${med.pillsLeft <= med.lowAlertAt ? ' — low stock, refill soon' : ''}`,
          channelId: KORA_CHANNEL_ID,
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
  let target = new Date(
    now.getFullYear(),
    now.getMonth(),
    Math.min(daysThisMonth, Math.max(1, bill.dueDay)),
    9,
    0,
    0
  );
  if (target.getTime() <= now.getTime()) {
    const nextMonthDays = new Date(now.getFullYear(), now.getMonth() + 2, 0).getDate();
    target = new Date(
      now.getFullYear(),
      now.getMonth() + 1,
      Math.min(nextMonthDays, Math.max(1, bill.dueDay)),
      9,
      0,
      0
    );
  }
  try {
    await ensureKoraNotificationChannel();
    await cancelNotificationById(notifId);
    await LocalNotifications.schedule({
      notifications: [
        {
          id: notifId,
          title: `Bill due: ${bill.name}`,
          body: `Amount: ${bill.amount}. Mark it paid in Bills.`,
          channelId: KORA_CHANNEL_ID,
          schedule: { at: target, allowWhileIdle: true },
        },
      ],
    });
  } catch {}
  return notifId;
}

/**
 * Re-syncs all enabled alerts on app launch / resume so schedules stay accurate
 * across app updates, timezone shifts, and device restarts.
 */
export async function rescheduleAllKoraNotifications(profile: DBKoraProfile): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const state = await getKoraNotificationPermissionState();
  if (state !== 'granted') return;

  await ensureKoraNotificationChannel();
  const [reminders, medicines, bills] = await Promise.all([
    db.reminders.toArray().catch(() => []),
    db.medicines.toArray().catch(() => []),
    db.recurringBills.toArray().catch(() => []),
  ]);

  await scheduleSmartWaterReminders(profile);
  await scheduleSleepWindDown(profile);
  for (const r of reminders) {
    if (r.enabled !== false) await scheduleUserReminder(r);
  }
  for (const m of medicines) {
    await scheduleMedicineReminder(m);
  }
  for (const b of bills) {
    if (b.reminderEnabled) await scheduleBillReminder(b);
  }
}

/**
 * Web/PWA fallback ticker: fires due reminders if the app is open in a browser
 * (native Android uses AlarmManager via Capacitor LocalNotifications even when closed).
 */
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
    if (r.enabled === false || r.timeHHMM !== hhmm) continue;
    const key = `rem:${r.id}:${today}:${hhmm}`;
    if (firedKeys.has(key)) continue;
    const matchDay =
      r.repeat === 'daily' ||
      (r.repeat === 'weekdays' && dow >= 1 && dow <= 5) ||
      (r.repeat === 'none' && r.dateISO === today) ||
      (r.repeat === 'weekly' && new Date(r.remindAt).getDay() === dow);
    if (!matchDay) continue;
    firedKeys.add(key);
    due.push({ title: r.title, body: r.note || 'Scheduled reminder' });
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
