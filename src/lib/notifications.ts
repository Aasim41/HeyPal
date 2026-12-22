import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { toLocalDateStr } from './db';

export async function requestNotificationPermissions() {
  if (typeof window === 'undefined') return;
  try {
    const { display } = await LocalNotifications.checkPermissions();
    if (display !== 'granted') {
      await LocalNotifications.requestPermissions();
    }
  } catch (e) {
    console.log('Push notifications not available on this platform');
  }
}

export async function scheduleImmediateNotification(title: string, body: string, id: number = 9999) {
  try {
    const { display } = await LocalNotifications.checkPermissions();
    if (display !== 'granted') return;

    const notifId = (Math.abs(id) % 90000) + 10000;
    try {
      await LocalNotifications.cancel({ notifications: [{ id: notifId }] });
    } catch {}

    await LocalNotifications.schedule({
      notifications: [
        {
          title,
          body,
          id: notifId,
          smallIcon: 'ic_stat_icon_config_sample',
        },
      ],
    });
  } catch (e) {
    console.log('Notifications not supported');
  }
}

export async function scheduleSubscriptionReminders(subscriptions: any[], currencyFormat: (amt: number) => string) {
  try {
    if (!Capacitor.isNativePlatform()) return;
    if (!subscriptions || subscriptions.length === 0) return;

    const now = new Date();
    const pendingItems: Array<{ sub: any; notifId: number; reminderDate: Date; cycleKey: string }> = [];

    for (const sub of subscriptions) {
      if (!sub.billing_day || !sub.merchant) continue;

      const idStr = String(sub.id || sub.merchant);
      let hash = 0;
      for (let i = 0; i < idStr.length; i++) {
        hash = (hash * 31 + idStr.charCodeAt(i)) >>> 0;
      }
      const notifId = 100000 + (hash % 800000);

      let targetBillingYear = now.getFullYear();
      let targetBillingMonth = now.getMonth();
      let reminderDate = new Date(targetBillingYear, targetBillingMonth, sub.billing_day - 3, 9, 0, 0);
      if (reminderDate.getTime() <= now.getTime()) {
        targetBillingMonth += 1;
        reminderDate = new Date(targetBillingYear, targetBillingMonth, sub.billing_day - 3, 9, 0, 0);
      }

      const cycleKey = `sub_notif_${notifId}_${reminderDate.toISOString().slice(0, 10)}`;
      if (typeof window !== 'undefined' && localStorage.getItem(cycleKey)) {
        continue;
      }
      pendingItems.push({ sub, notifId, reminderDate, cycleKey });
    }

    if (pendingItems.length === 0) return;

    const { display } = await LocalNotifications.checkPermissions();
    if (display !== 'granted') return;

    const notificationsToCancel = pendingItems.map(p => ({ id: p.notifId }));
    const notificationsToSchedule = pendingItems.map(p => ({
      title: 'Upcoming Subscription 🔔',
      body: `Your ${p.sub.merchant} subscription (${currencyFormat(p.sub.amount)}) bills in 3 days.`,
      id: p.notifId,
      schedule: { at: p.reminderDate },
      smallIcon: 'ic_stat_icon_config_sample',
    }));

    if (typeof window !== 'undefined') {
      for (const p of pendingItems) {
        localStorage.setItem(p.cycleKey, 'scheduled');
      }
    }

    // Cancel old pending alarms for these subscription IDs before scheduling fresh ones
    if (notificationsToCancel.length > 0) {
      try {
        await LocalNotifications.cancel({ notifications: notificationsToCancel });
      } catch {}
    }

    if (notificationsToSchedule.length > 0) {
      await LocalNotifications.schedule({
        notifications: notificationsToSchedule,
      });
    }
  } catch (e) {
    console.log('Notifications not supported', e);
  }
}

function nextScheduledSlot(hour: number, minute: number, now: Date): { at: Date; isToday: boolean } {
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0, 0);
  const isToday = target.getTime() > now.getTime() + 60_000;
  if (!isToday) {
    target.setDate(target.getDate() + 1);
  }
  return { at: target, isToday };
}

export async function scheduleDailyEveningRecap(spentToday: number = 0, dailyAllowance: number = 1000, txCount: number = 0) {
  try {
    if (!Capacitor.isNativePlatform()) return;

    const now = new Date();
    const todayStr = toLocalDateStr(now);
    const morningSlot = nextScheduledSlot(10, 0, now);   // 10:00 AM
    const afternoonSlot = nextScheduledSlot(16, 0, now); // 4:00 PM
    const eveningSlot = nextScheduledSlot(21, 0, now);   // 9:00 PM

    // Check cache BEFORE hitting Capacitor LocalNotifications bridge
    const recapStateKey = [
      'checkins',
      todayStr,
      Math.round(spentToday),
      Math.round(dailyAllowance),
      txCount,
      morningSlot.isToday ? 'm1' : 'm0',
      afternoonSlot.isToday ? 'a1' : 'a0',
      eveningSlot.isToday ? 'e1' : 'e0',
    ].join('_');

    if (typeof window !== 'undefined' && localStorage.getItem('lumina_recap_key') === recapStateKey) {
      return;
    }

    const { display } = await LocalNotifications.checkPermissions();
    if (display !== 'granted') return;

    const roundedAllow = Math.max(0, Math.round(dailyAllowance));
    const roundedSpent = Math.max(0, Math.round(spentToday));

    const morningBody =
      roundedAllow > 0
        ? `Today's spend limit is ₹${roundedAllow}. Log expenses as you go to stay on track.`
        : `Start fresh today and log your expenses as you spend.`;

    let afternoonBody = `Quick afternoon check-in: log any spends so far to keep your budget up to date.`;
    if (afternoonSlot.isToday) {
      if (spentToday === 0) {
        afternoonBody =
          roundedAllow > 0
            ? `No expenses logged yet today. You have ₹${roundedAllow} left for today.`
            : `No expenses logged yet today.`;
      } else if (roundedAllow > 0 && spentToday <= dailyAllowance) {
        afternoonBody = `Spent ₹${roundedSpent} so far (${txCount} ${txCount === 1 ? 'expense' : 'expenses'}). ₹${Math.max(0, Math.round(dailyAllowance - spentToday))} left for today.`;
      } else {
        afternoonBody = `Spent ₹${roundedSpent} so far today (${txCount} ${txCount === 1 ? 'expense' : 'expenses'}). Tap to review.`;
      }
    }

    let eveningBody = `Did you make any purchases today? Check your daily summary.`;
    if (eveningSlot.isToday) {
      if (spentToday === 0) {
        eveningBody =
          roundedAllow > 0
            ? `Zero spend day! You stayed ₹${roundedAllow} under today's limit.`
            : `Zero spend day! Open Lumina to review your budget.`;
      } else if (roundedAllow > 0 && spentToday <= dailyAllowance) {
        const saved = Math.max(0, Math.round(dailyAllowance - spentToday));
        eveningBody = `You spent ₹${roundedSpent} today (${txCount} ${txCount === 1 ? 'expense' : 'expenses'}). ₹${saved} saved under today's limit.`;
      } else if (roundedAllow > 0) {
        const over = Math.round(spentToday - dailyAllowance);
        eveningBody = `Spent ₹${roundedSpent} today (₹${over} over today's limit). Reset fresh tomorrow.`;
      } else {
        eveningBody = `You spent ₹${roundedSpent} today (${txCount} ${txCount === 1 ? 'expense' : 'expenses'}).`;
      }
    }

    // Cancel existing daily check-in slots before rescheduling
    try {
      await LocalNotifications.cancel({ notifications: [{ id: 1004 }, { id: 1005 }, { id: 1006 }] });
    } catch {}

    await LocalNotifications.schedule({
      notifications: [
        {
          title: 'Morning Budget Check',
          body: morningBody,
          id: 1005,
          schedule: { at: morningSlot.at },
          smallIcon: 'ic_stat_icon_config_sample',
        },
        {
          title: 'Afternoon Spend Check-in',
          body: afternoonBody,
          id: 1006,
          schedule: { at: afternoonSlot.at },
          smallIcon: 'ic_stat_icon_config_sample',
        },
        {
          title: '9 PM Daily Spending Recap',
          body: eveningBody,
          id: 1004,
          schedule: { at: eveningSlot.at },
          smallIcon: 'ic_stat_icon_config_sample',
        },
      ],
    });

    if (typeof window !== 'undefined') {
      localStorage.setItem('lumina_recap_key', recapStateKey);
    }
  } catch (e) {
    console.log('Daily check-in notifications not supported or disabled', e);
  }
}

export async function scheduleRecurringNotifications() {
  try {
    const { display } = await LocalNotifications.checkPermissions();
    if (display !== 'granted') return;

    // Clear existing recurring so we don't duplicate
    await LocalNotifications.cancel({ notifications: [{ id: 1001 }, { id: 1002 }, { id: 1003 }] });

    // 1. Daily Reminder (8:00 PM)
    const dailyDate = new Date();
    dailyDate.setHours(20, 0, 0, 0);
    if (new Date() > dailyDate) dailyDate.setDate(dailyDate.getDate() + 1);

    // 2. Weekly Summary (Sunday 10:00 AM)
    const weeklyDate = new Date();
    weeklyDate.setDate(weeklyDate.getDate() + ((7 - weeklyDate.getDay()) % 7)); // Next Sunday
    weeklyDate.setHours(10, 0, 0, 0);
    if (new Date() > weeklyDate) weeklyDate.setDate(weeklyDate.getDate() + 7);

    // 3. Monthly Review (1st of month 10:00 AM)
    const monthlyDate = new Date();
    monthlyDate.setMonth(monthlyDate.getMonth() + 1, 1);
    monthlyDate.setHours(10, 0, 0, 0);

    await LocalNotifications.schedule({
      notifications: [
        {
          title: 'Daily Check-in',
          body: 'Did you make any purchases today? Log them to stay on track!',
          id: 1001,
          schedule: { at: dailyDate, repeats: true, every: 'day' },
        },
        {
          title: 'Weekly Summary Ready',
          body: 'Check out your spending trends for the past week.',
          id: 1002,
          schedule: { at: weeklyDate, repeats: true, every: 'week' },
        },
        {
          title: 'New Month, Fresh Budget!',
          body: "It's the 1st of the month! Time to review your envelope budgets.",
          id: 1003,
          schedule: { at: monthlyDate, repeats: true, every: 'month' },
        }
      ],
    });
  } catch (e) {
    console.log('Notifications not supported');
  }
}

export async function checkBudgetsAndNotify() {
  try {
    const { getCategoryBudgets } = await import('./api');
    const budgets = await getCategoryBudgets();
    
    for (const b of budgets) {
      const totalLimit = b.amount + (b.rollover_balance || 0);
      if (totalLimit <= 0) continue;
      
      const percent = (b.spent_this_month / totalLimit) * 100;
      const key = `notified_${b.category}_${new Date().getMonth()}`;
      
      if (percent >= 100 && localStorage.getItem(key) !== '100') {
        localStorage.setItem(key, '100');
        await scheduleImmediateNotification('Budget Exceeded! ⚠️', `You have exceeded your ${b.category} budget.`);
      } else if (percent >= 80 && percent < 100 && !localStorage.getItem(key)) {
        localStorage.setItem(key, '80');
        await scheduleImmediateNotification('Budget Warning ⚠️', `You have used ${percent.toFixed(0)}% of your ${b.category} budget.`);
      }
    }
  } catch (e) {
    console.error('Failed to check budgets for notifications', e);
  }
}
