'use client';

import { db, toLocalDateStr, type DBHabit } from './db';

const ADAPTIVE_STORAGE_KEY = 'heypal_adaptive_profile_v1';
const WEEKDAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];

export const HABIT_PALETTE = [
  '#2A6B4F', // Forest Sage
  '#3B628A', // Slate Blue
  '#6B518A', // Calm Plum
  '#B56338', // Terracotta
  '#1E7585', // Ocean Teal
  '#9E6E2B', // Warm Amber
  '#A84D64', // Dusty Rose
];

export interface HabitPairLink {
  aId: string;
  bId: string;
  aName: string;
  bName: string;
  sharedDays: number;
  pct: number;
}

export interface CrossPillarInsight {
  id: string;
  category: 'sleep_spend' | 'steps_focus' | 'water_mood' | 'screen_sleep' | 'habits_mood' | 'starter';
  headline: string;
  detail: string;
  color: string;
  bg: string;
  border: string;
  sampleDays: number;
}

/**
 * Spots real cross-pillar patterns from the user's logged days across
 * Sleep, Spend, Steps, Focus, Water, Screen Time, Habits, and Mood.
 */
export async function computeCrossPillarInsights(): Promise<CrossPillarInsight[]> {
  const [healthLogs, txs, focusSessions, moods, habits] = await Promise.all([
    db.healthLogs.toArray().catch(() => []),
    db.transactions.toArray().catch(() => []),
    db.focusSessions.toArray().catch(() => []),
    db.moodEntries.toArray().catch(() => []),
    db.habits.toArray().catch(() => []),
  ]);

  // Index per-day metrics
  const spendByDate = new Map<string, number>();
  for (const t of txs) {
    if (t.status === 'cancelled' || t.type === 'credit' || !t.date) continue;
    const amt = t.amount_paise ? Math.abs(t.amount_paise) / 100 : Math.abs(Number(t.amount || 0));
    spendByDate.set(t.date, (spendByDate.get(t.date) || 0) + amt);
  }

  const focusByDate = new Map<string, number>();
  for (const f of focusSessions) {
    if (f.mode !== 'focus') continue;
    const d = toLocalDateStr(new Date(f.completedAt));
    focusByDate.set(d, (focusByDate.get(d) || 0) + (f.durationMin || 0));
  }

  const moodByDate = new Map<string, number[]>();
  for (const m of moods) {
    if (!m.date) continue;
    const arr = moodByDate.get(m.date) || [];
    arr.push(m.score);
    moodByDate.set(m.date, arr);
  }

  const habitCountByDate = new Map<string, number>();
  for (const h of habits) {
    for (const d of h.completedDates || []) {
      habitCountByDate.set(d, (habitCountByDate.get(d) || 0) + 1);
    }
  }

  const avg = (arr: number[]) => (arr.length ? arr.reduce((s, n) => s + n, 0) / arr.length : 0);
  const out: CrossPillarInsight[] = [];

  // 1. Sleep (7h+) vs Daily Spend
  const goodSleepSpend: number[] = [];
  const shortSleepSpend: number[] = [];
  for (const h of healthLogs) {
    if (!h.sleepHours || !spendByDate.has(h.date)) continue;
    if (h.sleepHours >= 7) goodSleepSpend.push(spendByDate.get(h.date)!);
    else shortSleepSpend.push(spendByDate.get(h.date)!);
  }
  if (goodSleepSpend.length >= 2 && shortSleepSpend.length >= 1) {
    const gAvg = avg(goodSleepSpend);
    const sAvg = avg(shortSleepSpend);
    if (sAvg > 0 && Math.abs(gAvg - sAvg) / sAvg >= 0.08) {
      const pct = Math.round(((sAvg - gAvg) / sAvg) * 100);
      if (pct > 0) {
        out.push({
          id: 'sleep_spend',
          category: 'sleep_spend',
          headline: `You spend ${pct}% less on 7h+ sleep days`,
          detail: `Avg spend is lower after full rest (${Math.round(gAvg)} vs ${Math.round(sAvg)} on shorter nights).`,
          color: '#2A6B4F',
          bg: '#EDF5F0',
          border: '#C4DFCF',
          sampleDays: goodSleepSpend.length + shortSleepSpend.length,
        });
      }
    }
  }

  // 2. Steps (6k+) vs Focus Minutes
  const activeFocus: number[] = [];
  const lightFocus: number[] = [];
  for (const h of healthLogs) {
    if (!h.steps || !focusByDate.has(h.date)) continue;
    if (h.steps >= 6000) activeFocus.push(focusByDate.get(h.date)!);
    else lightFocus.push(focusByDate.get(h.date)!);
  }
  if (activeFocus.length >= 2 && lightFocus.length >= 1) {
    const aAvg = avg(activeFocus);
    const lAvg = avg(lightFocus);
    if (lAvg > 0 && aAvg > lAvg * 1.1) {
      const pct = Math.round(((aAvg - lAvg) / lAvg) * 100);
      out.push({
        id: 'steps_focus',
        category: 'steps_focus',
        headline: `Focus jumps ${pct}% on 6k+ step days`,
        detail: `Avg ${Math.round(aAvg)} min focus when you walk 6,000+ steps vs ${Math.round(lAvg)} min on lighter days.`,
        color: '#B56338',
        bg: '#FDF3EC',
        border: '#ECCEB9',
        sampleDays: activeFocus.length + lightFocus.length,
      });
    }
  }

  // 3. Water (2L+) vs Mood
  const hydratedMood: number[] = [];
  const lowWaterMood: number[] = [];
  for (const h of healthLogs) {
    if (!h.waterMl || !moodByDate.has(h.date)) continue;
    const dayMood = avg(moodByDate.get(h.date)!);
    if (h.waterMl >= 2000) hydratedMood.push(dayMood);
    else lowWaterMood.push(dayMood);
  }
  if (hydratedMood.length >= 2 && lowWaterMood.length >= 1) {
    const hAvg = avg(hydratedMood);
    const lAvg = avg(lowWaterMood);
    if (hAvg > lAvg + 0.25) {
      out.push({
        id: 'water_mood',
        category: 'water_mood',
        headline: `Mood averages ${hAvg.toFixed(1)}/5 on 2L+ water days`,
        detail: `That is +${(hAvg - lAvg).toFixed(1)} higher than days under 2 L (${lAvg.toFixed(1)}/5).`,
        color: '#1E7585',
        bg: '#EAF4F6',
        border: '#BFE0E6',
        sampleDays: hydratedMood.length + lowWaterMood.length,
      });
    }
  }

  // 4. Screen Time (<4h) vs Sleep
  const lowScreenSleep: number[] = [];
  const highScreenSleep: number[] = [];
  for (const h of healthLogs) {
    if (!h.screenTimeMin || !h.sleepHours) continue;
    if (h.screenTimeMin < 240) lowScreenSleep.push(h.sleepHours);
    else highScreenSleep.push(h.sleepHours);
  }
  if (lowScreenSleep.length >= 2 && highScreenSleep.length >= 1) {
    const lAvg = avg(lowScreenSleep);
    const hAvg = avg(highScreenSleep);
    if (lAvg > hAvg + 0.3) {
      out.push({
        id: 'screen_sleep',
        category: 'screen_sleep',
        headline: `You sleep ${(lAvg - hAvg).toFixed(1)}h longer under 4h screen time`,
        detail: `${lAvg.toFixed(1)}h avg sleep on lighter phone days vs ${hAvg.toFixed(1)}h on heavier days.`,
        color: '#6B518A',
        bg: '#F4EFFA',
        border: '#D5C6E6',
        sampleDays: lowScreenSleep.length + highScreenSleep.length,
      });
    }
  }

  // 5. Habits vs Mood
  const highHabitMood: number[] = [];
  const lowHabitMood: number[] = [];
  if (habits.length > 0) {
    const threshold = Math.max(1, Math.ceil(habits.length / 2));
    for (const [date, scores] of Array.from(moodByDate.entries())) {
      const done = habitCountByDate.get(date) || 0;
      if (done >= threshold) highHabitMood.push(avg(scores));
      else lowHabitMood.push(avg(scores));
    }
    if (highHabitMood.length >= 2 && lowHabitMood.length >= 1) {
      const hiAvg = avg(highHabitMood);
      const loAvg = avg(lowHabitMood);
      if (hiAvg > loAvg + 0.25) {
        out.push({
          id: 'habits_mood',
          category: 'habits_mood',
          headline: `Higher mood when you finish half your habits`,
          detail: `${hiAvg.toFixed(1)}/5 mood vs ${loAvg.toFixed(1)}/5 on quieter days.`,
          color: '#3B628A',
          bg: '#EEF4FA',
          border: '#C5D8EC',
          sampleDays: highHabitMood.length + lowHabitMood.length,
        });
      }
    }
  }

  if (out.length === 0) {
    out.push({
      id: 'starter_learning',
      category: 'starter',
      headline: 'Cross-pillar patterns unlock automatically',
      detail:
        'Keep using HeyPal for a few days — sleep, steps, spend, mood, and focus correlations appear here privately on-device.',
      color: '#9E6E2B',
      bg: '#FAF3E7',
      border: '#E4D1B4',
      sampleDays: healthLogs.length,
    });
  }

  return out.slice(0, 4);
}

export interface AdaptiveSnapshot {
  updatedAt: string;
  completionRatePct: number;
  totalGoalsMet: number;
  strengthPct: number;
  weeklySeries: number[]; // 12–26 weekly strength % points for smooth SVG area chart
  twoWeekDeltaPct: number;
  bestDayLabel: string;
  topSpendDayLabel: string | null;
  sleepMoodHint: string | null;
  preferredHourLabel: string;
  habitLinks: HabitPairLink[];
  insights: string[];
  topCompanionHint: string;
}

/**
 * Picks a smart, staggered daily reminder time for a habit based on its name & existing habit times
 * so registered habits never notify all at once.
 */
export function suggestHabitReminderTime(name: string, existingTimes: string[]): string {
  const lower = name.toLowerCase();
  const used = new Set(existingTimes.filter(Boolean));

  const candidates =
    /\b(wake|rise|bed|morning|brush|water|stretch|meditat|pray)\b/.test(lower)
      ? ['07:30', '08:15', '09:00', '09:45']
      : /\b(study|read|focus|work|code|learn|class|exam|task)\b/.test(lower)
      ? ['10:30', '11:30', '14:00', '16:30']
      : /\b(gym|run|walk|workout|exercise|yoga|cycle|sport)\b/.test(lower)
      ? ['17:30', '18:15', '07:00', '19:00']
      : /\b(journal|skin|night|sleep|diary|gratitude|book)\b/.test(lower)
      ? ['20:30', '21:15', '21:45', '20:00']
      : ['09:15', '11:00', '13:30', '15:30', '17:00', '18:45', '20:15'];

  const fallbackPool = ['08:00', '09:30', '11:15', '13:00', '14:45', '16:15', '18:00', '19:30', '21:00'];

  for (const t of [...candidates, ...fallbackPool]) {
    if (!used.has(t)) return t;
  }
  return '12:00';
}

export function getHabitColor(habit: DBHabit, idx: number): string {
  // Always ensure starter habits that previously shared legacy '#7A543B' get distinct vibrant colors
  if (!habit.color || !habit.color.startsWith('#') || habit.color.toUpperCase() === '#7A543B') {
    return HABIT_PALETTE[idx % HABIT_PALETTE.length];
  }
  return habit.color;
}

/**
 * Pure on-device adaptive learning engine.
 * Reads the user's real history across habits, health, mood, focus, journal, and spending
 * to compute personalized habit strength, co-completion links, best days, and behavioral insights.
 */
export async function computeAdaptiveSnapshot(): Promise<AdaptiveSnapshot> {
  const [habits, healthLogs, moods, txs, focus] = await Promise.all([
    db.habits.toArray().catch(() => []),
    db.healthLogs.toArray().catch(() => []),
    db.moodEntries.toArray().catch(() => []),
    db.transactions.toArray().catch(() => []),
    db.focusSessions.toArray().catch(() => []),
  ]);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Build date -> set of completed habit IDs
  const dayHabitMap = new Map<string, Set<string>>();
  let totalGoalsMet = 0;
  const weekdayCounts = [0, 0, 0, 0, 0, 0, 0];

  for (const h of habits) {
    for (const d of h.completedDates || []) {
      totalGoalsMet += 1;
      const set = dayHabitMap.get(d) || new Set<string>();
      set.add(h.id);
      dayHabitMap.set(d, set);
      const [yy, mm, dd] = d.split('-').map(Number);
      if (yy && mm && dd) {
        weekdayCounts[new Date(yy, mm - 1, dd).getDay()] += 1;
      }
    }
  }

  // Last 28 days completion rate
  let possible28 = habits.length * 28;
  let hits28 = 0;
  let hitsRecent14 = 0;
  let hitsPrev14 = 0;

  for (let i = 0; i < 28; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const iso = toLocalDateStr(d);
    const count = dayHabitMap.get(iso)?.size || 0;
    hits28 += count;
    if (i < 14) hitsRecent14 += count;
    else hitsPrev14 += count;
  }

  const completionRatePct = possible28 > 0 ? Math.min(100, Math.round((hits28 / possible28) * 100)) : 0;
  const twoWeekDeltaPct =
    hitsPrev14 > 0 ? Math.round(((hitsRecent14 - hitsPrev14) / hitsPrev14) * 100) : hitsRecent14 > 0 ? 100 : 0;

  // Exponentially weighted Strength % over 26 weekly points (matching reference screenshot chart)
  const weeklySeries: number[] = [];
  let runningStrength = 0;
  for (let w = 15; w >= 0; w--) {
    let weekHits = 0;
    const weekPossible = Math.max(1, habits.length * 7);
    for (let day = 0; day < 7; day++) {
      const d = new Date(today);
      d.setDate(today.getDate() - (w * 7 + day));
      weekHits += dayHabitMap.get(toLocalDateStr(d))?.size || 0;
    }
    const weekRate = habits.length > 0 ? (weekHits / weekPossible) * 100 : 0;
    runningStrength = runningStrength * 0.65 + weekRate * 0.35;
    weeklySeries.push(Math.round(Math.min(100, runningStrength)));
  }
  const strengthPct = weeklySeries[weeklySeries.length - 1] || 0;

  // Best day of week
  let bestDayIdx = 0;
  for (let i = 1; i < 7; i++) {
    if (weekdayCounts[i] > weekdayCounts[bestDayIdx]) bestDayIdx = i;
  }
  const bestDayLabel = weekdayCounts[bestDayIdx] > 0 ? WEEKDAYS[bestDayIdx] : 'Building data';

  // "Done Together" habit co-completion links (last 90 days)
  const habitLinks: HabitPairLink[] = [];
  const last90Days: string[] = [];
  for (let i = 0; i < 90; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    last90Days.push(toLocalDateStr(d));
  }

  for (let i = 0; i < habits.length; i++) {
    for (let j = i + 1; j < habits.length; j++) {
      const a = habits[i];
      const b = habits[j];
      let sharedDays = 0;
      let unionDays = 0;
      for (const iso of last90Days) {
        const s = dayHabitMap.get(iso);
        const hasA = s?.has(a.id) || false;
        const hasB = s?.has(b.id) || false;
        if (hasA && hasB) sharedDays += 1;
        if (hasA || hasB) unionDays += 1;
      }
      if (sharedDays > 0 && unionDays > 0) {
        habitLinks.push({
          aId: a.id,
          bId: b.id,
          aName: a.name,
          bName: b.name,
          sharedDays,
          pct: Math.round((sharedDays / unionDays) * 100),
        });
      }
    }
  }
  habitLinks.sort((a, b) => b.pct - a.pct);

  // Sleep vs Mood correlation
  const sleepByDate = new Map(healthLogs.map((h) => [h.date, h.sleepHours || 0]));
  const goodSleepMoods: number[] = [];
  const shortSleepMoods: number[] = [];
  for (const m of moods) {
    const sl = sleepByDate.get(m.date);
    if (!sl) continue;
    if (sl >= 7) goodSleepMoods.push(m.score);
    else shortSleepMoods.push(m.score);
  }
  let sleepMoodHint: string | null = null;
  if (goodSleepMoods.length >= 2 && shortSleepMoods.length >= 1) {
    const gAvg = goodSleepMoods.reduce((s, n) => s + n, 0) / goodSleepMoods.length;
    const sAvg = shortSleepMoods.reduce((s, n) => s + n, 0) / shortSleepMoods.length;
    if (gAvg > sAvg + 0.25) {
      sleepMoodHint = `Your mood averages ${gAvg.toFixed(1)}/5 after 7h+ sleep vs ${sAvg.toFixed(1)}/5 on shorter nights.`;
    }
  }

  // Top spending weekday
  const spendByDow = [0, 0, 0, 0, 0, 0, 0];
  for (const tx of txs) {
    if (tx.status === 'cancelled' || tx.type === 'credit' || !tx.date) continue;
    const [yy, mm, dd] = tx.date.split('-').map(Number);
    if (!yy || !mm || !dd) continue;
    const amt = tx.amount_paise ? Math.abs(tx.amount_paise) / 100 : Math.abs(Number(tx.amount || 0));
    spendByDow[new Date(yy, mm - 1, dd).getDay()] += amt;
  }
  let topSpendIdx = 0;
  for (let i = 1; i < 7; i++) {
    if (spendByDow[i] > spendByDow[topSpendIdx]) topSpendIdx = i;
  }
  const topSpendDayLabel = spendByDow[topSpendIdx] > 0 ? WEEKDAYS[topSpendIdx] : null;

  // Learned preferred active hour from mood & focus timestamps
  const hours: number[] = [];
  for (const m of moods) hours.push(new Date(m.created_at).getHours());
  for (const f of focus) hours.push(new Date(f.completedAt).getHours());
  const avgHour = hours.length ? Math.round(hours.reduce((s, n) => s + n, 0) / hours.length) : 10;
  const preferredHourLabel = `${avgHour % 12 === 0 ? 12 : avgHour % 12}:00 ${avgHour >= 12 ? 'PM' : 'AM'}`;

  // Human-readable adaptive insights
  const insights: string[] = [];
  if (twoWeekDeltaPct > 5 && hitsRecent14 > 0) {
    insights.push(`You're logging ${twoWeekDeltaPct}% more than two weeks ago.`);
  } else if (completionRatePct >= 80 && habits.length > 0) {
    insights.push(`${completionRatePct}% consistent over 28 days — strong momentum.`);
  }
  if (weekdayCounts[bestDayIdx] > 0) {
    insights.push(`Your strongest day is ${bestDayLabel} (${weekdayCounts[bestDayIdx]} check-offs).`);
  }
  if (habitLinks[0]) {
    insights.push(`${habitLinks[0].aName} and ${habitLinks[0].bName} happen together ${habitLinks[0].pct}% of days.`);
  }
  if (sleepMoodHint) insights.push(sleepMoodHint);
  if (topSpendDayLabel) insights.push(`Your highest spending day is usually ${topSpendDayLabel}.`);
  if (insights.length === 0) {
    insights.push('Keep logging for a few days — HeyPal learns your rhythms automatically on this device.');
  }

  const snap: AdaptiveSnapshot = {
    updatedAt: new Date().toISOString(),
    completionRatePct,
    totalGoalsMet,
    strengthPct,
    weeklySeries,
    twoWeekDeltaPct,
    bestDayLabel,
    topSpendDayLabel,
    sleepMoodHint,
    preferredHourLabel,
    habitLinks: habitLinks.slice(0, 8),
    insights: insights.slice(0, 5),
    topCompanionHint: insights[0],
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(ADAPTIVE_STORAGE_KEY, JSON.stringify(snap));
    } catch {}
  }

  return snap;
}
