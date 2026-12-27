import {
  db,
  generateId,
  nowISO,
  todayISO,
  toLocalDateStr,
  type DBKoraProfile,
  type DBMemory,
  type KoraMemoryCategory,
  type KoraMoodState,
} from './db';
import { decryptText, encryptText } from './koraCrypto';
import {
  addWater,
  awardXp,
  computePersonalizedPlan,
  formatLitres,
  getMoneySnapshot,
  getTodayHealthLog,
  saveHealthLog,
} from './koraStore';
import { createTransaction } from './api';
import { buildCrisisReply, checkAgeAppropriate, detectCrisis, isMinorUser } from './koraSafety';

export type CompanionTone = 'warm' | 'calm' | 'playful' | 'direct';
export type ProactiveFrequency = 'off' | 'light' | 'normal' | 'helpful';

export interface CompanionActionLink {
  label: string;
  href: string;
  accent?: string;
}

export const TONE_OPTIONS: Array<{ id: CompanionTone; label: string; desc: string }> = [
  { id: 'warm', label: 'Warm Friend', desc: 'Kind, encouraging, relaxed' },
  { id: 'calm', label: 'Calm Coach', desc: 'Steady, grounding, thoughtful' },
  { id: 'playful', label: 'Playful Buddy', desc: 'Light, upbeat, friendly' },
  { id: 'direct', label: 'Direct & Clear', desc: 'Short, practical, no fluff' },
];

export const PROACTIVE_OPTIONS: Array<{ id: ProactiveFrequency; label: string; maxPerDay: number }> = [
  { id: 'off', label: 'Off', maxPerDay: 0 },
  { id: 'light', label: 'Light (1/day)', maxPerDay: 1 },
  { id: 'normal', label: 'Normal (3/day)', maxPerDay: 3 },
  { id: 'helpful', label: 'Helpful (5/day)', maxPerDay: 5 },
];

export function getProactiveCap(freq?: ProactiveFrequency): number {
  return PROACTIVE_OPTIONS.find((o) => o.id === (freq || 'light'))?.maxPerDay ?? 1;
}

function addDaysISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toLocalDateStr(d);
}

function cleanSnippet(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, 140);
}

function pick<T>(arr: T[], seed?: number): T {
  const idx = seed !== undefined ? Math.abs(seed) % arr.length : Math.floor(Math.random() * arr.length);
  return arr[idx];
}

function inferExpenseCategory(text: string): string {
  const l = text.toLowerCase();
  if (/(chai|tea|coffee|snack|burger|pizza|lunch|dinner|breakfast|food|meal|zomato|swiggy|cafe|grocer)/.test(l)) return 'Food & Dining';
  if (/(uber|ola|cab|bus|metro|train|auto|petrol|fuel|ride|flight|travel)/.test(l)) return 'Transport';
  if (/(rent|wifi|electric|bill|water|gas|recharge|phone)/.test(l)) return 'Bills & Utilities';
  if (/(medicine|doctor|gym|protein|clinic|pharmacy|health)/.test(l)) return 'Health & Fitness';
  if (/(movie|netflix|game|concert|party|fun|spotify)/.test(l)) return 'Entertainment';
  if (/(book|course|exam|pen|stationery|class|tuition)/.test(l)) return 'Education';
  if (/(shirt|shoe|amazon|flipkart|mall|clothes|shop)/.test(l)) return 'Shopping';
  return 'Miscellaneous';
}

const WEEKDAY_MAP: Record<string, number> = {
  sun: 0, sunday: 0,
  mon: 1, monday: 1,
  tue: 2, tues: 2, tuesday: 2,
  wed: 3, weds: 3, wednesday: 3,
  thu: 4, thur: 4, thurs: 4, thursday: 4,
  fri: 5, friday: 5,
  sat: 6, saturday: 6,
};

const MONTH_MAP: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

export function extractEventTopic(text: string): string {
  const m = text.match(
    /\b(exam|test|quiz|interview|presentation|meeting|appointment|viva|deadline|trip|flight|match|race|demo|review|birthday)\b/i
  );
  return m ? m[1].toLowerCase() : 'event';
}

/**
 * Parses explicit or natural dates like "Tuesday", "next Friday", "tomorrow",
 * "28 Dec", "Jan 5", or "2026-12-30" into a YYYY-MM-DD date string.
 */
export function parseEventDateFromText(text: string): string | undefined {
  const lower = text.toLowerCase();
  const base = new Date();
  base.setHours(0, 0, 0, 0);

  // Explicit ISO date
  const isoMatch = lower.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];

  // Relative phrases
  if (/\b(day after tomorrow|overmorrow)\b/.test(lower)) return addDaysISO(2);
  if (/\b(tomorrow|tmrw|tmr)\b/.test(lower)) return addDaysISO(1);
  if (/\b(next week)\b/.test(lower)) return addDaysISO(7);

  // Weekday names ("on Tuesday", "next Friday", "this Mon")
  const wdMatch = lower.match(
    /\b(next\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tues|tue|weds|wed|thurs|thur|thu|fri|sat)\b/
  );
  if (wdMatch) {
    const targetDow = WEEKDAY_MAP[wdMatch[2]];
    if (targetDow !== undefined) {
      let diff = (targetDow - base.getDay() + 7) % 7;
      if (diff === 0) diff = 7; // next occurrence of that weekday
      if (wdMatch[1] && diff <= 2) diff += 7;
      return addDaysISO(diff);
    }
  }

  // "28 Dec" or "Dec 28"
  const dmMatch = lower.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/
  );
  const mdMatch = lower.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?\b/
  );
  if (dmMatch || mdMatch) {
    const day = parseInt(dmMatch ? dmMatch[1] : mdMatch![2], 10);
    const monStr = (dmMatch ? dmMatch[2] : mdMatch![1]).slice(0, 3);
    const mon = MONTH_MAP[monStr];
    if (mon !== undefined && day >= 1 && day <= 31) {
      const candidate = new Date(base.getFullYear(), mon, day);
      if (candidate < base) candidate.setFullYear(base.getFullYear() + 1);
      return toLocalDateStr(candidate);
    }
  }

  if (/\b(today|tonight|this evening|this afternoon)\b/.test(lower)) return addDaysISO(0);
  return undefined;
}

/**
 * Extracts structured, useful memories (goals, preferences, events with follow-up dates).
 * Never stores crisis messages into memory.
 */
export function extractMemoryFromMessage(text: string): {
  category: KoraMemoryCategory;
  content: string;
  followUpDate?: string;
} | null {
  const trimmed = cleanSnippet(text);
  if (trimmed.length < 8) return null;

  const eventMatch = trimmed.match(
    /\b(exam|test|quiz|interview|presentation|meeting|appointment|viva|deadline|trip|flight|match|race|demo|review|birthday)\b/i
  );
  if (eventMatch) {
    const parsedDate = parseEventDateFromText(trimmed) || addDaysISO(1);
    return {
      category: 'notes',
      content: trimmed,
      followUpDate: parsedDate,
    };
  }

  if (/\b(i\s+like|i\s+love|i\s+prefer|my\s+favou?rite|i\s+enjoy|i\s+hate|i\s+dislike)\b/i.test(trimmed)) {
    return { category: 'preferences', content: trimmed };
  }

  if (/\b(my\s+goal|i\s+want\s+to|i'?m\s+trying\s+to|i\s+plan\s+to|working\s+on|preparing\s+for|learning)\b/i.test(trimmed)) {
    return { category: 'goals', content: trimmed };
  }

  if (/\b(i\s+study|i'?m\s+studying|i\s+work\s+as|i\s+live\s+in|my\s+major|my\s+job)\b/i.test(trimmed)) {
    return { category: 'about', content: trimmed };
  }

  return null;
}

export async function loadDecryptedMemories(): Promise<DBMemory[]> {
  const raw = await db.memories.orderBy('created_at').reverse().toArray().catch(() => []);
  return Promise.all(
    raw.map(async (m) => ({
      ...m,
      content: m.encrypted ? await decryptText(m.content) : m.content,
    }))
  );
}

export async function saveMemorySecure(
  input: { category: KoraMemoryCategory; content: string; followUpDate?: string; pinned?: boolean },
  encryptionEnabled = true
): Promise<DBMemory> {
  const { text, encrypted } = await encryptText(input.content.trim(), encryptionEnabled);
  const entry: DBMemory = {
    id: generateId(),
    category: input.category,
    content: text,
    pinned: Boolean(input.pinned),
    followUpDate: input.followUpDate,
    followUpAsked: false,
    encrypted,
    created_at: nowISO(),
  };
  await db.memories.put(entry);
  return { ...entry, content: input.content.trim() };
}

function isWithinActiveHours(profile: DBKoraProfile): boolean {
  const hr = new Date().getHours();
  const wake = parseInt((profile.wakeTime || '07:00').split(':')[0], 10);
  const sleep = parseInt((profile.sleepTime || '23:00').split(':')[0], 10);
  if (Number.isNaN(wake) || Number.isNaN(sleep)) return true;
  if (wake <= sleep) return hr >= wake && hr < sleep;
  return hr >= wake || hr < sleep;
}

/**
 * Adds a 45-min Focus Prep block into the Day Planner the evening before a dated memory.
 * Avoids duplicates if the same prep block already exists.
 */
export async function scheduleMemoryPrepInPlanner(
  memory: DBMemory,
  profile: DBKoraProfile
): Promise<{ created: boolean; dateISO: string; startHour: number; title: string }> {
  const targetISO = memory.followUpDate || addDaysISO(1);
  const [yy, mm, dd] = targetISO.split('-').map(Number);
  const evDate = new Date(yy, (mm || 1) - 1, dd || 1);
  evDate.setDate(evDate.getDate() - 1);
  const today = todayISO();
  const prepDateISO = toLocalDateStr(evDate) < today ? today : toLocalDateStr(evDate);

  const sleepHr = parseInt((profile.sleepTime || '23:00').split(':')[0], 10);
  const startHour = Number.isNaN(sleepHr) ? 19 : Math.max(17, Math.min(21, sleepHr - 3));
  const topic = extractEventTopic(memory.content);
  const title = `Prep: ${topic.charAt(0).toUpperCase() + topic.slice(1)}`;

  const existing = await db.timeBlocks
    .where('date')
    .equals(prepDateISO)
    .toArray()
    .catch(() => []);
  const dup = existing.some((b) => b.title.toLowerCase() === title.toLowerCase());
  if (dup) {
    return { created: false, dateISO: prepDateISO, startHour, title };
  }

  await db.timeBlocks.put({
    id: generateId(),
    date: prepDateISO,
    startHour,
    startMinute: 0,
    durationMin: 60,
    title,
    category: /exam|test|quiz|viva|presentation/i.test(topic) ? 'study' : 'work',
    done: false,
    created_at: nowISO(),
  });
  return { created: true, dateISO: prepDateISO, startHour, title };
}

/**
 * Picks a respectful, zero-guilt proactive follow-up message.
 * Shows Focus prep the night before an event AND asks how it went on/after the event day.
 */
export async function getProactiveFollowUp(profile: DBKoraProfile): Promise<{
  text: string;
  memoryId?: string;
  isPrep?: boolean;
  actionLinks?: CompanionActionLink[];
} | null> {
  const freq = profile.proactiveFrequency || 'light';
  const cap = getProactiveCap(freq);
  if (cap <= 0 || !isWithinActiveHours(profile)) return null;

  const today = todayISO();
  const tomorrow = addDaysISO(1);
  const usedToday = profile.proactiveCountDate === today ? profile.proactiveCountToday || 0 : 0;
  if (usedToday >= cap) return null;

  const memories = await loadDecryptedMemories();
  const dueMem = memories.find((m) => m.followUpDate && m.followUpDate <= today && !m.followUpAsked);
  if (dueMem) {
    const topic = extractEventTopic(dueMem.content);
    return {
      text: `Hey ${profile.userName.split(' ')[0]} — how did the ${topic} go? No rush to reply.`,
      memoryId: dueMem.id,
      actionLinks: [{ label: 'Log Mood', href: '/life/mind/', accent: '#6B518A' }],
    };
  }

  // Day-before evening focus prep nudge
  const eveMem = memories.find((m) => m.followUpDate === tomorrow);
  if (eveMem && new Date().getHours() >= 17) {
    const topic = extractEventTopic(eveMem.content);
    return {
      text: `Heads up — your ${topic} is tomorrow. Want a calm 25m focus session tonight to prepare?`,
      isPrep: true,
      actionLinks: [
        { label: 'Start Focus', href: '/life/focus/', accent: '#B56338' },
        { label: 'Open Planner', href: '/life/planner/', accent: '#3B628A' },
      ],
    };
  }

  const goalMem = memories.find((m) => m.category === 'goals');
  if (goalMem && usedToday === 0) {
    return {
      text: `Quick check-in on "${goalMem.content.slice(0, 60)}" — even a tiny step counts. Skip it if you're resting.`,
    };
  }

  return null;
}

function toneWrap(tone: CompanionTone, base: string, name: string): string {
  const first = name.split(' ')[0] || 'there';
  switch (tone) {
    case 'playful':
      return `${base} ${pick([`Nice momentum, ${first}.`, `I'm cheering quietly over here.`, `Small wins count big.`])}`;
    case 'calm':
      return `${base} ${pick(['Take it at a steady pace.', 'One quiet step is enough.', 'No hurry at all.'])}`;
    case 'direct':
      return base;
    case 'warm':
    default:
      return `${base} ${pick([`Here whenever you want to chat, ${first}.`, `Rooting for you today, ${first}.`, `Glad you're here, ${first}.`])}`;
  }
}

export interface CompanionReplyResult {
  reply: string;
  mood: KoraMoodState;
  crisisFlag: boolean;
  actionSummary?: string;
  actionLinks?: CompanionActionLink[];
  savedMemory?: DBMemory;
}

/**
 * 100% offline, zero-API-limit companion engine with REAL in-app actions,
 * multi-turn conversational awareness, memory extraction, crisis safety,
 * and age-appropriate guardrails.
 */
export async function generateCompanionReply(
  userText: string,
  profile: DBKoraProfile,
  recentHistory: Array<{ role: string; content: string }> = []
): Promise<CompanionReplyResult> {
  const companionName = profile.companionName?.trim() || 'HeyPal';
  let tone: CompanionTone = profile.companionTone || 'warm';
  try {
    const todayMoods = await db.moodEntries.where('date').equals(todayISO()).toArray();
    if (todayMoods.length > 0) {
      const latest = todayMoods.sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
      if (latest.score <= 2) tone = 'calm';
      else if (latest.score >= 5 && tone !== 'direct') tone = 'playful';
    }
  } catch {}
  const age = profile.age;
  const firstName = profile.userName?.split(' ')[0] || 'there';

  // 1. SAFETY FIRST — crisis detection
  if (detectCrisis(userText, age)) {
    return {
      reply: buildCrisisReply(companionName, age),
      mood: 'calm',
      crisisFlag: true,
    };
  }

  // 2. AGE-APPROPRIATE BOUNDARIES (< 18)
  const ageReply = checkAgeAppropriate(userText, age);
  if (ageReply) {
    return { reply: ageReply, mood: 'calm', crisisFlag: false };
  }

  const trimmed = userText.trim();
  const lower = trimmed.toLowerCase();
  const lastBot = [...recentHistory].reverse().find((m) => m.role === 'assistant')?.content.toLowerCase() || '';

  // 3. REAL ACTION: LOG EXPENSE ("spent 250 on lunch", "paid 80 chai")
  const spendMatch = trimmed.match(/^(?:i\s+)?(?:spent|paid|bought|expense)\s+(?:rs\.?|inr|₹|\$|€|£)?\s*(\d+(?:\.\d{1,2})?)\s*(?:on|for|at|-)?\s*(.*)$/i);
  if (spendMatch) {
    const amount = parseFloat(spendMatch[1]);
    const label = (spendMatch[2] || 'Quick expense').replace(/^(a|an|some|the)\s+/i, '').trim() || 'Quick expense';
    if (Number.isFinite(amount) && amount > 0 && amount < 10000000) {
      const category = inferExpenseCategory(label);
      try {
        await createTransaction({
          amount,
          merchant: label.charAt(0).toUpperCase() + label.slice(1),
          category,
          type: 'debit',
          date: todayISO(),
          source: 'companion_chat',
        });
        const snap = await getMoneySnapshot();
        const safeLeft = Math.max(0, snap.dailySafeLimit - snap.todaySpent);
        return {
          reply: toneWrap(
            tone,
            `Logged ${snap.currency}${amount} for "${label}" under ${category}.${snap.dailySafeLimit > 0 ? ` You have ${snap.currency}${safeLeft} safe to spend left today.` : ''}`,
            profile.userName
          ),
          mood: 'happy',
          crisisFlag: false,
          actionSummary: `Logged ${snap.currency}${amount} • ${category}`,
          actionLinks: [{ label: 'Open Money', href: '/money/', accent: '#2A6B4F' }],
        };
      } catch {}
    }
  }

  // 4. REAL ACTION: ADD TASK ("add task buy milk", "todo finish report")
  const taskMatch = trimmed.match(/^(?:add\s+(?:a\s+)?task|todo|task:?|i\s+need\s+to)\s+(.{3,100})$/i);
  if (taskMatch) {
    const title = taskMatch[1].replace(/^(to\s+)/i, '').trim();
    const pri = /\b(urgent|asap|important|exam|deadline)\b/i.test(title) ? 'high' : 'medium';
    await db.tasks.put({
      id: generateId(),
      title: title.charAt(0).toUpperCase() + title.slice(1),
      priority: pri,
      category: /study|exam|read|notes/i.test(title) ? 'study' : /pay|bill|budget/i.test(title) ? 'money' : /walk|gym|water|run/i.test(title) ? 'health' : 'personal',
      completed: false,
      created_at: nowISO(),
    });
    return {
      reply: toneWrap(tone, `Added "${title}" to your task list (${pri} priority).`, profile.userName),
      mood: 'proud',
      crisisFlag: false,
      actionSummary: `Added task: ${title}`,
      actionLinks: [
        { label: 'View Tasks', href: '/life/tasks/', accent: '#3B628A' },
        { label: 'Plan Time', href: '/life/planner/', accent: '#9B6532' },
      ],
    };
  }

  // 5. REAL ACTION: LOG WATER ("drank 0.5 l water", "had 2 glasses water", "add 500 ml water")
  const waterLMatch = lower.match(/(?:drank|had|add|log|drink)\s+(\d+(?:\.\d+)?)\s*(l|litre|litres|liter|liters|ml|glass|glasses)\b/);
  if (waterLMatch && /\bwater|glass|ml|l\b/.test(lower)) {
    const num = parseFloat(waterLMatch[1]);
    const unit = waterLMatch[2];
    const ml = unit.startsWith('ml') ? Math.round(num) : unit.startsWith('glass') ? Math.round(num * 250) : Math.round(num * 1000);
    if (ml > 0 && ml <= 5000) {
      const updated = await addWater(ml);
      const goal = profile.waterGoalMl || 2500;
      const rem = Math.max(0, goal - updated.waterMl);
      return {
        reply: toneWrap(
          tone,
          `Added ${formatLitres(ml)} water. You're at ${formatLitres(updated.waterMl)} of ${formatLitres(goal)}${rem > 0 ? ` (${formatLitres(rem)} left)` : ' — goal hit today!'}.`,
          profile.userName
        ),
        mood: rem === 0 ? 'proud' : 'happy',
        crisisFlag: false,
        actionSummary: `Logged +${formatLitres(ml)} water`,
        actionLinks: [{ label: 'Open Health', href: '/life/health/', accent: '#1E7585' }],
      };
    }
  }

  // 6. REAL ACTION: LOG STEPS OR SLEEP
  const stepsMatch = lower.match(/(?:walked|logged|steps?:?)\s*(\d{3,6})\s*(?:steps?)?\b/);
  if (stepsMatch && /step|walk/.test(lower)) {
    const steps = parseInt(stepsMatch[1], 10);
    if (steps >= 50 && steps <= 100000) {
      await saveHealthLog({ steps });
      await awardXp(6, 1);
      return {
        reply: toneWrap(tone, `Saved ${steps.toLocaleString()} steps for today (goal: ${(profile.stepGoal || 8000).toLocaleString()}).`, profile.userName),
        mood: 'proud',
        crisisFlag: false,
        actionSummary: `Logged ${steps.toLocaleString()} steps`,
        actionLinks: [{ label: 'Open Health', href: '/life/health/', accent: '#1D7A5F' }],
      };
    }
  }

  const sleepMatch = lower.match(/slept\s+(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b/);
  if (sleepMatch) {
    const hrs = parseFloat(sleepMatch[1]);
    if (hrs >= 0.5 && hrs <= 20) {
      await saveHealthLog({ sleepHours: hrs });
      await awardXp(8, 2);
      const goal = profile.sleepGoalHours || 8;
      return {
        reply: toneWrap(
          tone,
          hrs < goal - 1
            ? `Logged ${hrs} hrs sleep. A little short of ${goal} hrs — an earlier wind-down tonight could feel really good.`
            : `Logged ${hrs} hrs sleep. Right around your ${goal} hr target.`,
          profile.userName
        ),
        mood: hrs >= goal - 1 ? 'proud' : 'calm',
        crisisFlag: false,
        actionSummary: `Logged ${hrs} hrs sleep`,
        actionLinks: [{ label: 'Open Health', href: '/life/health/', accent: '#6B518A' }],
      };
    }
  }

  // 7. REAL ACTION: LOG MOOD
  const moodMatch = lower.match(/\b(i feel|feeling|mood is)\s+(great|happy|good|amazing|calm|okay|ok|meh|tired|stressed|anxious|sad|low|overwhelmed)\b/);
  if (moodMatch) {
    const word = moodMatch[2];
    const score = /great|happy|amazing/.test(word) ? 5 : /good|calm/.test(word) ? 4 : /okay|ok|meh/.test(word) ? 3 : 2;
    await db.moodEntries.put({
      id: generateId(),
      date: todayISO(),
      score,
      energy: score,
      tags: [word],
      note: trimmed.slice(0, 140),
      created_at: nowISO(),
    });
    await awardXp(6, 2);
    if (score <= 2) {
      const minorNote = isMinorUser(age) ? ' Talking with a parent, trusted friend, or counselor can also lighten the load.' : '';
      return {
        reply: toneWrap(
          tone,
          `I logged "${word}" in your mood tracker. Let's keep things gentle right now — want 3 slow breaths, a short walk, or to vent for a minute?${minorNote}`,
          profile.userName
        ),
        mood: 'calm',
        crisisFlag: false,
        actionSummary: `Logged mood: ${word}`,
        actionLinks: [{ label: 'Breathe & Journal', href: '/life/mind/', accent: '#6B518A' }],
      };
    }
    return {
      reply: toneWrap(tone, `Logged "${word}" in your mood tracker. What's helping your day go well?`, profile.userName),
      mood: 'happy',
      crisisFlag: false,
      actionSummary: `Logged mood: ${word}`,
      actionLinks: [{ label: 'Open Journal', href: '/life/mind/', accent: '#6B518A' }],
    };
  }

  // 8. MEMORY EXTRACTION (when privacy toggle ON)
  let savedMemory: DBMemory | undefined;
  if (profile.memoryEnabled !== false) {
    const candidate = extractMemoryFromMessage(trimmed);
    if (candidate) {
      const existing = await loadDecryptedMemories();
      const dup = existing.some((m) => m.content.toLowerCase() === candidate.content.toLowerCase());
      if (!dup) {
        savedMemory = await saveMemorySecure(candidate, profile.encryptionEnabled !== false);
      }
    }
  }

  // Gather live app context
  const [health, money, openTasks, memories] = await Promise.all([
    getTodayHealthLog(),
    getMoneySnapshot(),
    db.tasks.filter((t) => !t.completed).toArray().catch(() => []),
    profile.memoryEnabled !== false ? loadDecryptedMemories() : Promise.resolve([]),
  ]);

  // 9. NATURAL SHORT CONVERSATIONAL FOLLOW-UPS ("yes", "no", "thanks", "ok", "tell me more")
  if (/^(hi|hello|hey|yo|sup|good morning|good afternoon|good evening)\b[!.\s]*$/i.test(lower)) {
    const hr = new Date().getHours();
    const part = hr < 12 ? 'morning' : hr < 17 ? 'afternoon' : 'evening';
    return {
      reply: toneWrap(
        tone,
        pick([
          `Good ${part}, ${firstName}. You can log expenses, water, or tasks right here — or just talk through your day.`,
          `Hey ${firstName}. Want a quick summary of today, a focus nudge, or to jot down something important?`,
        ]),
        profile.userName
      ),
      mood: 'happy',
      crisisFlag: false,
      actionLinks: [{ label: 'Focus Timer', href: '/life/focus/', accent: '#B56338' }],
    };
  }

  if (/^(thanks|thank you|thx|ty|appreciate it|awesome|great)[!.\s]*$/i.test(lower)) {
    return {
      reply: toneWrap(tone, pick(['Anytime.', 'Glad that helped.', 'Happy to help out.']), profile.userName),
      mood: 'proud',
      crisisFlag: false,
    };
  }

  if (/^(yes|yeah|sure|yep|ok|okay|please)[!.\s]*$/i.test(lower)) {
    if (lastBot.includes('breath') || lastBot.includes('walk')) {
      return {
        reply: toneWrap(tone, 'Try inhaling for 4 seconds, holding for 4, and exhaling slowly for 6. Three quiet rounds usually resets tension fast.', profile.userName),
        mood: 'calm',
        crisisFlag: false,
        actionLinks: [{ label: 'Open Breathing', href: '/life/mind/', accent: '#6B518A' }],
      };
    }
    if (lastBot.includes('focus') || lastBot.includes('timer')) {
      return {
        reply: toneWrap(tone, `Start with just ${profile.defaultFocusMin || 25} calm minutes — put the phone down and pick one small win.`, profile.userName),
        mood: 'focused',
        crisisFlag: false,
        actionLinks: [{ label: 'Start Focus', href: '/life/focus/', accent: '#B56338' }],
      };
    }
  }

  if (/^(no|nope|not now|maybe later)[!.\s]*$/i.test(lower)) {
    return {
      reply: 'Totally fine. No pressure at all — just ping me whenever you want.',
      mood: 'calm',
      crisisFlag: false,
    };
  }

  // 10. IDENTITY / TRANSPARENCY
  if (/\b(who are you|are you (real|human|ai)|therapist|doctor)\b/i.test(lower)) {
    return {
      reply: `I'm ${companionName}, an offline AI companion built into HeyPal. I run privately on your device with no external API limits. I'm not a human, doctor, or therapist — I help you track daily life, remember goals, and stay calm.`,
      mood: 'calm',
      crisisFlag: false,
      savedMemory,
    };
  }

  // 11. WHAT CAN YOU DO / HELP
  if (/\b(help|what can you do|commands|how does this work)\b/i.test(lower)) {
    return {
      reply: `Try natural commands right here:\n• "spent 180 on lunch" — logs an expense\n• "drank 0.5 l water" — adds to Health\n• "add task finish slides" — adds a task\n• "walked 4000 steps" or "slept 7.5 hours"\n• "I have an exam tomorrow" — saves a follow-up memory\n• "how am I doing?" — live daily snapshot`,
      mood: 'happy',
      crisisFlag: false,
    };
  }

  // 12. MEMORY RECALL
  if (/\b(remember|what do you know|my memories|my goals)\b/i.test(lower)) {
    if (profile.memoryEnabled === false) {
      return {
        reply: 'Memory is currently turned off in your privacy settings, so I am not storing details from chat.',
        mood: 'calm',
        crisisFlag: false,
      };
    }
    if (memories.length === 0) {
      return {
        reply: toneWrap(tone, 'No saved memories yet. Mention a goal, preference, or upcoming event (like an exam or meeting) and I will keep it in your Memory vault.', profile.userName),
        mood: 'happy',
        crisisFlag: false,
      };
    }
    const list = memories.slice(0, 4).map((m) => `• ${m.content}`).join('\n');
    return {
      reply: `Here's what I currently remember:\n${list}\nYou can edit or delete any item anytime from the Brain icon above.`,
      mood: 'happy',
      crisisFlag: false,
    };
  }

  // 13. LIVE DAILY SNAPSHOT
  if (/\b(how am i doing|summary|status|check in|progress|my day)\b/i.test(lower)) {
    const lines: string[] = [];
    if (profile.primaryGoals?.includes('health')) {
      lines.push(`• Water: ${formatLitres(health.waterMl)} / ${formatLitres(profile.waterGoalMl || 2500)}`);
      lines.push(`• Steps: ${(health.steps || 0).toLocaleString()} / ${(profile.stepGoal || 8000).toLocaleString()}`);
      if (health.sleepHours) lines.push(`• Sleep: ${health.sleepHours} hrs`);
    }
    if (profile.primaryGoals?.includes('money') && money.monthlyBudget > 0) {
      const safeLeft = Math.max(0, money.dailySafeLimit - money.todaySpent);
      lines.push(`• Money: ${money.currency}${money.todaySpent} spent today (${money.currency}${safeLeft} safe left)`);
    }
    if (profile.primaryGoals?.includes('focus')) {
      lines.push(`• Tasks: ${openTasks.length} open${openTasks[0] ? ` (next: ${openTasks[0].title})` : ''}`);
    }
    if (profile.gender === 'female' && profile.periodTrackerEnabled && profile.lastPeriodStartDate) {
      const plan = computePersonalizedPlan({
        age: profile.age,
        gender: profile.gender,
        heightCm: profile.heightCm,
        weightKg: health.weightKg || profile.weightGoalKg || 60,
        lastPeriodStartDate: profile.lastPeriodStartDate,
        cycleLengthDays: profile.cycleLengthDays,
      });
      if (plan.cyclePhase) lines.push(`• Cycle: ${plan.cyclePhase.phase} (Day ${plan.cyclePhase.dayOfCycle})`);
    }
    return {
      reply: `${lines.length ? lines.join('\n') : 'Your day is wide open and calm.'}\nWant to pick one easy next step?`,
      mood: 'happy',
      crisisFlag: false,
      actionLinks: [
        { label: 'Health', href: '/life/health/', accent: '#1D7A5F' },
        { label: 'Tasks', href: '/life/tasks/', accent: '#3B628A' },
      ],
    };
  }

  // 14. STUDY / EXAM / FOCUS GUIDANCE
  if (/\b(focus|study|procrastinat|concentrat|distract|pomodoro|exam|revision|homework)\b/i.test(lower)) {
    const tips = [
      `Try a ${profile.defaultFocusMin || 25}-minute sprint with Brown Noise or Soft Rain on the Focus Timer — one single topic, no multitasking.`,
      'Write down the smallest starting step (just open the notes or solve 1 problem). Starting beats perfection.',
      'Close extra tabs, sip a little water, and review your toughest concept first while energy is fresh.',
    ];
    return {
      reply: toneWrap(tone, pick(tips), profile.userName),
      mood: 'focused',
      crisisFlag: false,
      savedMemory,
      actionLinks: [{ label: `Start ${profile.defaultFocusMin || 25}m Focus`, href: '/life/focus/', accent: '#B56338' }],
    };
  }

  // 15. DECISION HELPER ("should I ... or ...")
  if (/\b(should i|can'?t decide|help me choose|option a|versus| vs )\b/i.test(lower)) {
    return {
      reply: toneWrap(
        tone,
        'Quick 3-question check:\n1. Which choice helps your future self more next week?\n2. Which one drains less energy right now?\n3. If you picked one for just 24 hours, which feels lighter?\nNotice which answer came to mind first.',
        profile.userName
      ),
      mood: 'calm',
      crisisFlag: false,
    };
  }

  // 16. CURATED EMOTIONAL REFLECTIONS (nuanced, grounded, zero clinical claims)
  const emotionClusters: Array<{ re: RegExp; replies: string[]; link?: CompanionActionLink; minorNote?: boolean }> = [
    {
      re: /\b(anxious|panic|overthink|racing thoughts|nervous|scared|worried|heart racing)\b/i,
      replies: [
        'When thoughts race, try grounding right here: notice 3 things you can see, 2 you can touch, and take one slow exhale.',
        'Anxiety loves "what ifs". What is the one real thing happening right now that you can handle — just for the next 10 minutes?',
      ],
      link: { label: 'Open Breathing', href: '/life/mind/', accent: '#6B518A' },
      minorNote: true,
    },
    {
      re: /\b(lonely|alone|left out|nobody cares|disconnected|isolated)\b/i,
      replies: [
        'Feeling disconnected can ache quietly. You do not have to solve it all today — sending even a tiny "hey" to someone you trust can help.',
        'I hear how lonely that feels. Being around people is not always the same as feeling understood — what kind of support do you wish you had right now?',
      ],
      link: { label: 'Write in Journal', href: '/life/mind/', accent: '#6B518A' },
      minorNote: true,
    },
    {
      re: /\b(angry|frustrat|annoyed|irritat|furious|mad|unfair)\b/i,
      replies: [
        'It makes sense to feel frustrated when something feels unfair or keeps going sideways. Letting it out in writing can take the edge off before you respond.',
        'Before deciding what to do next, give yourself a 2-minute cool-down — a glass of water or a quick step away often makes the next move clearer.',
      ],
      link: { label: 'Vent in Journal', href: '/life/mind/', accent: '#6B518A' },
    },
    {
      re: /\b(sad|cry(ing)?|heartbreak|heartbroken|hurt|miss (him|her|them)|grief|empty|down)\b/i,
      replies: [
        'That sounds genuinely painful. You do not need to force a positive spin right now — feeling sad just means something mattered to you.',
        'Be gentle with yourself today. Even small basics — water, a warm meal, resting — count when your heart feels heavy.',
      ],
      link: { label: 'Open Journal', href: '/life/mind/', accent: '#6B518A' },
      minorNote: true,
    },
    {
      re: /\b(not good enough|failure|imposter|self[\s-]?doubt|hate myself|dumb|stupid|useless)\b/i,
      replies: [
        'Harsh inner talk usually shows up when you are tired or pushing hard. Try talking to yourself the way you would talk to a good friend in the exact same spot.',
        'One rough day or mistake does not define you. What is one small effort you made recently that you have not given yourself credit for?',
      ],
      link: { label: 'Reflect in Journal', href: '/life/mind/', accent: '#6B518A' },
      minorNote: true,
    },
    {
      re: /\b(argument|fight|relationship|breakup|friend|family|parents|boss)\b/i,
      replies: [
        'People stuff takes a lot of emotional energy. If you want, jot down what actually happened vs. what hurt the most — it helps untangle the noise.',
        'You do not have to fix a tough conversation instantly. Giving both sides a little breathing room often leads to a calmer talk later.',
      ],
      link: { label: 'Open Journal', href: '/life/mind/', accent: '#6B518A' },
    },
    {
      re: /\b(grateful|thankful|proud|happy|excited|relieved|good news|passed|won)\b/i,
      replies: [
        'That is genuinely great to hear. Take a second to actually soak it in instead of rushing straight to the next goal.',
        'Love moments like this — want to save a quick note about it in your Journal so you can look back on it on tougher days?',
      ],
      link: { label: 'Save to Journal', href: '/life/mind/', accent: '#1D7A5F' },
    },
    {
      re: /\b(stress|overwhelm|tired|exhausted|burnt out|burnout|drained|stuck|unmotivated|lost)\b/i,
      replies: [
        'That sounds like a lot to carry right now. Pick just one tiny pause — slow breath, glass of water, or 5 minutes away from screens.',
        'Heavy days happen and you do not have to fix everything tonight. What is one small thing that would feel lighter right now?',
      ],
      link: { label: 'Breathe & Journal', href: '/life/mind/', accent: '#6B518A' },
      minorNote: true,
    },
  ];

  for (const cluster of emotionClusters) {
    if (cluster.re.test(lower)) {
      const minorHint =
        cluster.minorNote && isMinorUser(age)
          ? ' Talking with a parent, trusted friend, or counselor can also help take weight off.'
          : '';
      return {
        reply: toneWrap(tone, `${pick(cluster.replies)}${minorHint}`, profile.userName),
        mood: /grateful|proud|happy|excited|relieved/.test(lower) ? 'proud' : 'calm',
        crisisFlag: false,
        savedMemory,
        actionLinks: cluster.link ? [cluster.link] : undefined,
      };
    }
  }

  // 17. SLEEP / WIND-DOWN
  if (/\b(sleep|insomnia|awake|can'?t sleep|bedtime|night)\b/i.test(lower)) {
    return {
      reply: toneWrap(
        tone,
        `Dim screens 20 minutes before your ${profile.sleepTime || '23:00'} bedtime, drop any racing thoughts into Journal, and try a few slow exhales (in 4s, out 6s).`,
        profile.userName
      ),
      mood: 'sleepy',
      crisisFlag: false,
      actionLinks: [{ label: 'Night Checklist', href: '/life/planner/?tab=routine', accent: '#6B518A' }],
    };
  }

  // 18. MONEY / BUDGET
  if (/\b(money|budget|spend|spent|saving|broke|expensive|bills)\b/i.test(lower)) {
    const safeLeft = Math.max(0, money.dailySafeLimit - money.todaySpent);
    return {
      reply: toneWrap(
        tone,
        money.monthlyBudget > 0
          ? `You've spent ${money.currency}${money.todaySpent} today (${money.currency}${safeLeft} safe left). You can also type "spent 150 on coffee" here to log fast.`
          : 'Set a monthly budget in Account & Settings and I will track a calm daily safe limit for you.',
        profile.userName
      ),
      mood: 'happy',
      crisisFlag: false,
      savedMemory,
      actionLinks: [{ label: 'Open Money', href: '/money/', accent: '#2A6B4F' }],
    };
  }

  // 19. WATER / HYDRATION
  if (/\b(water|drink|hydrat|thirst)\b/i.test(lower)) {
    const rem = Math.max(0, (profile.waterGoalMl || 2500) - health.waterMl);
    return {
      reply: toneWrap(
        tone,
        rem > 0
          ? `You're at ${formatLitres(health.waterMl)} today (${formatLitres(rem)} left). Type "drank 0.5 l water" anytime to log it right here.`
          : `Water goal hit today (${formatLitres(profile.waterGoalMl || 2500)}).`,
        profile.userName
      ),
      mood: rem === 0 ? 'proud' : 'happy',
      crisisFlag: false,
      actionLinks: [{ label: 'Open Health', href: '/life/health/', accent: '#1E7585' }],
    };
  }

  // 20. GOODBYE (ZERO GUILT-TRIPPING)
  if (/\b(bye|leaving|going offline|take a break|log off|done for today|see ya)\b/i.test(lower)) {
    return {
      reply: 'Take all the time you need. Rest well — everything waits quietly on your device until you want to come back.',
      mood: 'calm',
      crisisFlag: false,
    };
  }

  // 21. SAVED MEMORY CONFIRMATION
  if (savedMemory?.followUpDate) {
    return {
      reply: toneWrap(
        tone,
        `Saved "${savedMemory.content}" to your memory. I can gently ask how it went afterward based on your follow-up setting.`,
        profile.userName
      ),
      mood: 'happy',
      crisisFlag: false,
      savedMemory,
    };
  }

  if (savedMemory) {
    return {
      reply: toneWrap(tone, `Saved to your memory so I can recall it later. You can review or delete it anytime from the Brain icon above.`, profile.userName),
      mood: 'happy',
      crisisFlag: false,
      savedMemory,
    };
  }

  // 22. MEMORY KEYWORD RECALL
  const matched = memories.find((m) =>
    lower
      .split(/\s+/)
      .filter((w) => w.length >= 4)
      .some((w) => m.content.toLowerCase().includes(w))
  );
  if (matched) {
    return {
      reply: toneWrap(tone, `That reminds me — you mentioned "${matched.content}". Want to turn a next step into a task or talk through it?`, profile.userName),
      mood: 'happy',
      crisisFlag: false,
    };
  }

  // 23. SMART OPEN REFLECTION (never robotic dead-end)
  return {
    reply: toneWrap(
      tone,
      tone === 'direct'
        ? 'Got it. Type "help" to see quick commands like logging expenses, water, tasks, or sleep.'
        : pick([
            'Got it — tell me a little more, or type "spent 120 on coffee" / "add task ..." / "drank 0.5 l water" and I will handle it right away.',
            'I hear you. Would it help to break that into one task, check your day snapshot, or just jot a quick journal note?',
          ]),
      profile.userName
    ),
    mood: 'happy',
    crisisFlag: false,
    actionLinks: [{ label: 'Open Journal', href: '/life/mind/', accent: '#6B518A' }],
  };
}
