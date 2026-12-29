import {
  db,
  generateId,
  nowISO,
  todayISO,
  toLocalDateStr,
  type DBHealthLog,
  type DBKoraProfile,
  type DBWorkout,
  type FitnessGoal,
  type KoraPersona,
  type UserGender,
  type WorkoutType,
} from './db';
import { emitDataUpdated } from './dataEvents';

// ── Unit Helpers (Litres for water, ft/in + cm for height) ────────

export function formatLitres(ml: number): string {
  const safe = Math.max(0, Number(ml) || 0);
  const litres = safe / 1000;
  // Clean display: 2 L, 2.5 L, 0.25 L, 1.75 L
  return `${parseFloat(litres.toFixed(2))} L`;
}

export function litresToMl(litres: number): number {
  return Math.max(0, Math.round((Number(litres) || 0) * 1000));
}

export function cmToFtIn(cm: number): { ft: number; inches: number } {
  const safe = Math.max(90, Math.min(250, Number(cm) || 170));
  const totalInches = Math.round(safe / 2.54);
  return {
    ft: Math.floor(totalInches / 12),
    inches: totalInches % 12,
  };
}

export function ftInToCm(ft: number, inches: number): number {
  const safeFt = Math.max(3, Math.min(8, Math.floor(Number(ft) || 5)));
  const safeIn = Math.max(0, Math.min(11, Math.floor(Number(inches) || 0)));
  return Math.round((safeFt * 12 + safeIn) * 2.54);
}

export function formatHeight(cm?: number): string {
  if (!cm) return '—';
  const { ft, inches } = cmToFtIn(cm);
  return `${ft} ft ${inches} in (${Math.round(cm)} cm)`;
}

export function formatTime12h(hhmm?: string): string {
  const [hStr, mStr] = (hhmm || '09:00').split(':');
  const h = Math.max(0, Math.min(23, parseInt(hStr, 10) || 0));
  const m = Math.max(0, Math.min(59, parseInt(mStr, 10) || 0));
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

// ── Flat Light Brown & Cream Palettes ─────────────────────────────

export interface KoraPalette {
  id: string;
  name: string;
  unlockLevel: number;
  fill: string;
  border: string;
  feature: string;
  accent: string;
  surface: string;
}

export const KORA_PALETTES: KoraPalette[] = [
  {
    id: 'latte',
    name: 'Warm Coffee',
    unlockLevel: 1,
    fill: '#8C6246',
    border: '#6E4B34',
    feature: '#FAF6F1',
    accent: '#7A543B',
    surface: '#F4EBE2',
  },
  {
    id: 'caramel',
    name: 'Cinnamon',
    unlockLevel: 1,
    fill: '#B58463',
    border: '#8F6447',
    feature: '#FAF6F1',
    accent: '#946D52',
    surface: '#F7EFE7',
  },
  {
    id: 'matcha',
    name: 'Sage Tea',
    unlockLevel: 2,
    fill: '#66876E',
    border: '#4C6B53',
    feature: '#FAF8F5',
    accent: '#4F6F58',
    surface: '#ECF2ED',
  },
  {
    id: 'roast',
    name: 'Mocha',
    unlockLevel: 3,
    fill: '#7A543B',
    border: '#5C3D29',
    feature: '#FAF6F1',
    accent: '#7A543B',
    surface: '#F2E8DE',
  },
  {
    id: 'oat',
    name: 'Oat Milk',
    unlockLevel: 4,
    fill: '#EFE4D6',
    border: '#CBB8A3',
    feature: '#3F2C21',
    accent: '#8C6A50',
    surface: '#F7F1EA',
  },
  {
    id: 'cocoa',
    name: 'Cocoa',
    unlockLevel: 5,
    fill: '#6E4C43',
    border: '#50352E',
    feature: '#FAF6F1',
    accent: '#6E4C43',
    surface: '#F2E9E6',
  },
  {
    id: 'forest',
    name: 'Forest Pine',
    unlockLevel: 1,
    fill: '#2A6B4F',
    border: '#1D4D38',
    feature: '#FAF6F1',
    accent: '#2A6B4F',
    surface: '#E6F1EB',
  },
  {
    id: 'teal',
    name: 'Ocean Teal',
    unlockLevel: 2,
    fill: '#1E7585',
    border: '#155460',
    feature: '#FAF6F1',
    accent: '#1E7585',
    surface: '#E6F4F7',
  },
  {
    id: 'plum',
    name: 'Soft Plum',
    unlockLevel: 3,
    fill: '#6B518A',
    border: '#4E3966',
    feature: '#FAF6F1',
    accent: '#6B518A',
    surface: '#F1ECF7',
  },
  {
    id: 'terra',
    name: 'Terracotta',
    unlockLevel: 4,
    fill: '#B56338',
    border: '#894826',
    feature: '#FAF6F1',
    accent: '#B56338',
    surface: '#FBF0E9',
  },
  {
    id: 'rose',
    name: 'Dusty Rose',
    unlockLevel: 5,
    fill: '#A84D64',
    border: '#7C3648',
    feature: '#FAF6F1',
    accent: '#A84D64',
    surface: '#FBF0F3',
  },
  {
    id: 'amber',
    name: 'Warm Amber',
    unlockLevel: 6,
    fill: '#C88A38',
    border: '#996725',
    feature: '#FAF6F1',
    accent: '#B37728',
    surface: '#FCF4E6',
  },
];

export const KORA_FRAMES = [
  { id: 'square', name: 'Rounded', unlockLevel: 1 },
  { id: 'double', name: 'Framed', unlockLevel: 1 },
  { id: 'circle', name: 'Circle', unlockLevel: 1 },
  { id: 'dashed', name: 'Stitched', unlockLevel: 2 },
  { id: 'pebble', name: 'Pebble', unlockLevel: 2 },
  { id: 'minimal', name: 'Clean', unlockLevel: 3 },
  { id: 'offset', name: 'Offset', unlockLevel: 4 },
  { id: 'hex', name: 'Hex', unlockLevel: 5 },
];

export const KORA_ACCESSORIES = [
  { id: 'none', name: 'None', unlockLevel: 1 },
  { id: 'glasses', name: 'Glasses', unlockLevel: 1 },
  { id: 'leaf', name: 'Leaf', unlockLevel: 2 },
  { id: 'beanie', name: 'Beanie', unlockLevel: 2 },
  { id: 'headphones', name: 'Audio', unlockLevel: 3 },
  { id: 'shades', name: 'Shades', unlockLevel: 3 },
  { id: 'bow', name: 'Bow', unlockLevel: 3 },
  { id: 'scarf', name: 'Scarf', unlockLevel: 4 },
  { id: 'crown', name: 'Crown', unlockLevel: 4 },
  { id: 'bandana', name: 'Bandana', unlockLevel: 4 },
  { id: 'cap', name: 'Cap', unlockLevel: 5 },
  { id: 'star_pin', name: 'Star Pin', unlockLevel: 6 },
];

export const KORA_EYE_STYLES = [
  { id: 'pill', name: 'Pill', unlockLevel: 1 },
  { id: 'dots', name: 'Dots', unlockLevel: 1 },
  { id: 'arcs', name: 'Happy', unlockLevel: 1 },
  { id: 'wink', name: 'Wink', unlockLevel: 2 },
  { id: 'spark', name: 'Star', unlockLevel: 3 },
  { id: 'calm', name: 'Zen', unlockLevel: 2 },
];

export const KORA_CHEEK_STYLES = [
  { id: 'none', name: 'None', unlockLevel: 1 },
  { id: 'blush', name: 'Blush', unlockLevel: 1 },
  { id: 'freckles', name: 'Freckles', unlockLevel: 2 },
  { id: 'dots', name: 'Spots', unlockLevel: 3 },
];

export interface KoraBackdropItem {
  id: string;
  name: string;
  unlockLevel: number;
  bg: string;
  border: string;
}

export const KORA_BACKDROPS: KoraBackdropItem[] = [
  { id: 'none', name: 'Plain', unlockLevel: 1, bg: '#FAF6F1', border: '#E5D8C9' },
  { id: 'coffee_desk', name: 'Coffee Desk', unlockLevel: 1, bg: '#F2E7D8', border: '#DCC8B0' },
  { id: 'window', name: 'Window', unlockLevel: 2, bg: '#EAF1F4', border: '#C6D7E0' },
  { id: 'terrace', name: 'Terrace', unlockLevel: 3, bg: '#F5EADE', border: '#DFC7AE' },
  { id: 'night_lamp', name: 'Night Lamp', unlockLevel: 4, bg: '#23202A', border: '#3A3447' },
  { id: 'garden', name: 'Garden', unlockLevel: 5, bg: '#E7F1E8', border: '#C0D7C3' },
];

export interface KoraBadge {
  id: string;
  name: string;
  desc: string;
  iconKey:
    | 'droplets'
    | 'footprints'
    | 'moon'
    | 'dumbbell'
    | 'target'
    | 'check'
    | 'wallet'
    | 'book'
    | 'smile'
    | 'brain'
    | 'trophy'
    | 'flame'
    | 'award'
    | 'heart';
  check: (p: DBKoraProfile, ctx: BadgeContext) => boolean;
}

export interface BadgeContext {
  memoriesCount: number;
  txCount: number;
  habitsCount: number;
  todayWaterMl: number;
  todaySteps: number;
  todaySleep: number;
}

export const KORA_BADGES: KoraBadge[] = [
  { id: 'hydration_hero', name: 'Hydrated', desc: 'Reach your daily water goal', iconKey: 'droplets', check: (p, c) => c.todayWaterMl >= p.waterGoalMl },
  { id: 'step_crusher', name: 'Active Day', desc: 'Reach your daily step goal', iconKey: 'footprints', check: (p, c) => c.todaySteps >= p.stepGoal },
  { id: 'sleep_champ', name: 'Well Rested', desc: 'Meet your sleep goal', iconKey: 'moon', check: (p, c) => c.todaySleep >= Math.max(6.5, (p.sleepGoalHours || 8) - 0.5) },
  { id: 'workout_warrior', name: 'Consistent Mover', desc: 'Log 3 workout sessions', iconKey: 'dumbbell', check: (p) => p.totalWorkouts >= 3 },
  { id: 'deep_focus', name: 'Deep Focus', desc: 'Finish 25+ minutes of focus', iconKey: 'target', check: (p) => p.totalFocusMin >= 25 },
  { id: 'task_crusher', name: 'Task Finisher', desc: 'Complete 5 tasks', iconKey: 'check', check: (p) => p.totalTasksDone >= 5 },
  { id: 'money_wise', name: 'Budget Tracker', desc: 'Log 5 or more expenses', iconKey: 'wallet', check: (_, c) => c.txCount >= 5 },
  { id: 'mood_mapper', name: 'Self Aware', desc: 'Log 3 mood check-ins', iconKey: 'smile', check: (p) => p.totalCheckIns >= 3 },
  { id: 'journaler', name: 'Daily Writer', desc: 'Write 2 journal entries', iconKey: 'book', check: (p) => p.totalJournals >= 2 },
  { id: 'memory_keeper', name: 'Organized Mind', desc: 'Save 3 personal notes', iconKey: 'brain', check: (_, c) => c.memoriesCount >= 3 },
  { id: 'game_champ', name: 'Quick Reflex', desc: 'Score 10+ in Tap Target', iconKey: 'award', check: (p) => p.highScoreOrb >= 10 },
  { id: 'trivia_buff', name: 'Quiz Winner', desc: 'Win 3 quiz rounds', iconKey: 'trophy', check: (p) => p.triviaWins >= 3 },
  { id: 'streak_3', name: '3-Day Streak', desc: 'Open HeyPal 3 days in a row', iconKey: 'flame', check: (p) => p.bestStreak >= 3 },
  { id: 'streak_7', name: '7-Day Streak', desc: 'Open HeyPal 7 days in a row', iconKey: 'heart', check: (p) => p.bestStreak >= 7 },
];

export const WORKOUT_CATALOG: Record<WorkoutType, { label: string; calPerMin: number }> = {
  walking: { label: 'Walk', calPerMin: 4 },
  running: { label: 'Run', calPerMin: 10 },
  gym: { label: 'Gym', calPerMin: 7 },
  cycling: { label: 'Cycle', calPerMin: 8 },
  yoga: { label: 'Yoga', calPerMin: 3.5 },
  sports: { label: 'Sports', calPerMin: 9 },
  hiit: { label: 'HIIT', calPerMin: 12 },
  stretching: { label: 'Stretch', calPerMin: 2.5 },
};

// ── Level math ────────────────────────────────────────────────────

export function computeLevelFromXp(xp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progress: number;
} {
  let level = 1;
  let remaining = Math.max(0, Math.floor(xp));
  let req = 120;
  while (remaining >= req) {
    remaining -= req;
    level += 1;
    req = 120 + (level - 1) * 80;
  }
  return {
    level,
    currentLevelXp: remaining,
    nextLevelXp: req,
    progress: req > 0 ? Math.min(1, remaining / req) : 0,
  };
}

export function getPaletteById(id?: string): KoraPalette {
  return KORA_PALETTES.find((p) => p.id === id) || KORA_PALETTES[0];
}

// ── Personalized Health Targets (Age + Gender + Weight + Activity) ─

// ── Full Personalized Calculation Engine (Mifflin-St Jeor + Cycle Phase) ──

export interface PersonalizedPlan {
  bmr: number;
  tdee: number;
  calorieTarget: number;
  proteinGrams: number;
  waterGoalMl: number;
  stepGoal: number;
  sleepGoalHours: number;
  bmi: number | null;
  bmiLabel: string;
  waistToHeight: number | null;
  cyclePhase: {
    phase: 'Menstrual' | 'Follicular' | 'Ovulatory' | 'Luteal';
    dayOfCycle: number;
    daysUntilNext: number;
    tip: string;
  } | null;
}

export function computeCyclePhase(
  lastStartISO?: string,
  cycleLength = 28
): PersonalizedPlan['cyclePhase'] {
  if (!lastStartISO) return null;
  const parts = lastStartISO.slice(0, 10).split('-').map((n) => parseInt(n, 10));
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return null;
  const start = new Date(parts[0], parts[1] - 1, parts[2]).getTime();
  const now = new Date();
  const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const len = Math.max(20, Math.min(45, cycleLength || 28));
  const diffDays = Math.floor((todayMid - start) / 86400000);
  const dayOfCycle = ((diffDays % len) + len) % len + 1;
  const daysUntilNext = len - dayOfCycle + 1;

  if (dayOfCycle <= 5) {
    return {
      phase: 'Menstrual',
      dayOfCycle,
      daysUntilNext,
      tip: 'Prioritize warm fluids, iron-rich foods, light stretching, and extra rest.',
    };
  }
  if (dayOfCycle <= Math.round(len * 0.46)) {
    return {
      phase: 'Follicular',
      dayOfCycle,
      daysUntilNext,
      tip: 'Energy tends to climb — great window for harder workouts and deep focus.',
    };
  }
  if (dayOfCycle <= Math.round(len * 0.58)) {
    return {
      phase: 'Ovulatory',
      dayOfCycle,
      daysUntilNext,
      tip: 'Peak stamina for most people. Stay hydrated and protect sleep quality.',
    };
  }
  return {
    phase: 'Luteal',
    dayOfCycle,
    daysUntilNext,
    tip: 'Steady pace, balanced meals, and calming evening wind-down help energy stay even.',
  };
}

export function computePersonalizedPlan(input: {
  age?: number;
  gender?: UserGender;
  heightCm?: number;
  weightKg?: number;
  activityLevel?: 'sedentary' | 'light' | 'moderate' | 'active';
  fitnessGoal?: FitnessGoal;
  workoutsEnabled?: boolean;
  workoutDaysPerWeek?: number;
  waistCm?: number;
  lastPeriodStartDate?: string;
  cycleLengthDays?: number;
}): PersonalizedPlan {
  const age = Math.max(10, Math.min(100, input.age || 25));
  const gender: UserGender = input.gender || 'other';
  const heightCm = Math.max(100, Math.min(250, input.heightCm || 170));
  const weightKg = Math.max(25, Math.min(250, input.weightKg || 68));
  const act = input.activityLevel || 'moderate';
  const goal: FitnessGoal = input.fitnessGoal || 'maintain';

  // Mifflin-St Jeor BMR equation
  const genderConst = gender === 'male' ? 5 : gender === 'female' ? -161 : -78;
  const bmr = Math.round(10 * weightKg + 6.25 * heightCm - 5 * age + genderConst);

  const actMult =
    act === 'active' ? 1.725 : act === 'moderate' ? 1.55 : act === 'light' ? 1.375 : 1.2;
  const tdee = Math.round(bmr * actMult);

  const goalDelta = goal === 'lose' ? -400 : goal === 'gain' ? 300 : 0;
  const minCal = gender === 'female' ? 1200 : 1400;
  const calorieTarget = Math.max(minCal, Math.round((tdee + goalDelta) / 10) * 10);

  // Protein g/day based on weight + goal + activity
  const protFactor =
    goal === 'gain' ? 1.8 : goal === 'lose' ? 1.6 : act === 'active' ? 1.6 : 1.2;
  const proteinGrams = Math.round(weightKg * protFactor);

  // Water, Steps, Sleep
  const recs = getRecommendedHealthTargets({ weightKg, activityLevel: act, age, gender });

  // BMI
  const hM = heightCm / 100;
  const bmi = Number((weightKg / (hM * hM)).toFixed(1));
  const bmiLabel =
    bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Healthy range' : bmi < 30 ? 'Above range' : 'High range';

  // Waist-to-height ratio (when provided)
  const waistToHeight =
    input.waistCm && input.waistCm >= 40 && input.waistCm <= 200
      ? Number((input.waistCm / heightCm).toFixed(2))
      : null;

  const cyclePhase =
    gender === 'female'
      ? computeCyclePhase(input.lastPeriodStartDate, input.cycleLengthDays || 28)
      : null;

  return {
    bmr,
    tdee,
    calorieTarget,
    proteinGrams,
    waterGoalMl: recs.waterGoalMl,
    stepGoal: recs.stepGoal,
    sleepGoalHours: recs.sleepGoalHours,
    bmi: Number.isFinite(bmi) ? bmi : null,
    bmiLabel,
    waistToHeight,
    cyclePhase,
  };
}

export function getRecommendedHealthTargets(input: {
  weightKg?: number;
  activityLevel?: 'sedentary' | 'light' | 'moderate' | 'active';
  age?: number;
  gender?: UserGender;
}): { waterGoalMl: number; stepGoal: number; sleepGoalHours: number } {
  const w = input.weightKg && input.weightKg >= 25 ? input.weightKg : 68;
  const age = input.age && input.age >= 10 ? input.age : 25;
  const gender = input.gender || 'other';

  // Water target based on weight, gender, activity, and age
  const perKg = age >= 60 ? 30 : age < 18 ? 35 : 33;
  const genderOffset = gender === 'male' ? 350 : gender === 'female' ? 50 : 200;
  const actBonus =
    input.activityLevel === 'active'
      ? 600
      : input.activityLevel === 'moderate'
      ? 350
      : input.activityLevel === 'light'
      ? 150
      : 0;
  const rawWater = w * perKg + genderOffset + actBonus;
  const waterGoalMl = Math.min(4500, Math.max(1800, Math.round(rawWater / 100) * 100));

  // Step target accounts for both age bracket and weekly activity
  const baseSteps =
    input.activityLevel === 'active'
      ? 11000
      : input.activityLevel === 'moderate'
      ? 9000
      : input.activityLevel === 'light'
      ? 7500
      : 6000;
  const ageStepDelta = age < 18 ? 1000 : age >= 60 ? -1500 : age >= 45 ? -500 : 0;
  const stepGoal = Math.max(4000, Math.min(14000, baseSteps + ageStepDelta));

  // Recommended sleep by age group
  const sleepGoalHours = age < 18 ? 9 : age <= 25 ? 8 : age >= 65 ? 7 : 7.5;

  return { waterGoalMl, stepGoal, sleepGoalHours };
}

function makeDefaultProfile(userName = ''): DBKoraProfile {
  return {
    id: 'kora',
    userName,
    age: undefined,
    gender: undefined,
    occupation: 'student',
    primaryGoals: ['money', 'health', 'focus', 'wellness'],
    currency: 'INR',
    monthlyBudget: 10000,
    wakeTime: '07:00',
    sleepTime: '23:00',
    defaultFocusMin: 25,
    dailyReminders: true,
    waterRemindersEnabled: true,
    waterIntervalHours: 2,
    sleepWindDownReminder: true,
    periodTrackerEnabled: false,
    cycleLengthDays: 28,
    restDays: [0],
    onboardingCompleted: false,
    xp: 0,
    level: 1,
    bond: 10,
    streak: 1,
    bestStreak: 1,
    lastActiveDate: todayISO(),
    streakFreezes: 1,
    palette: 'latte',
    aura: 'square',
    accessory: 'none',
    persona: 'bestie',
    aiProvider: 'offline',
    groqApiKey: '',
    groqModel: '',
    geminiApiKey: '',
    geminiModel: '',
    ollamaUrl: '',
    ollamaModel: '',
    voiceEnabled: false,
    ttsEnabled: false,
    waterGoalMl: 2500,
    stepGoal: 8000,
    sleepGoalHours: 8,
    heightCm: 170,
    weightGoalKg: undefined,
    activityLevel: 'moderate',
    unlockedBadges: [],
    unlockedItems: ['latte', 'caramel', 'square', 'double', 'none', 'glasses'],
    highScoreOrb: 0,
    highScoreMemory: 0,
    triviaWins: 0,
    wordsSolved: 0,
    totalFocusMin: 0,
    totalChats: 0,
    totalCheckIns: 0,
    totalJournals: 0,
    totalTasksDone: 0,
    totalPetCount: 0,
    totalGamesPlayed: 0,
    totalWorkouts: 0,
    updated_at: nowISO(),
  };
}

function parseLocalDate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map((n) => parseInt(n, 10));
  return new Date(y, (m || 1) - 1, d || 1);
}

function localDaysBetween(fromISO: string, toISO: string): number {
  return Math.round((parseLocalDate(toISO).getTime() - parseLocalDate(fromISO).getTime()) / 86400000);
}

export function isOnboardingDoneSync(): boolean {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem('kora_onboarding_done') === 'true';
}

export async function ensureKoraProfile(): Promise<DBKoraProfile> {
  const existing = await db.koraProfile.get('kora');
  const users = await db.users.toArray().catch(() => []);
  const luminaUser = users[0];

  if (!existing) {
    const profile = makeDefaultProfile(luminaUser?.name || '');
    if (luminaUser?.monthly_budget) profile.monthlyBudget = luminaUser.monthly_budget;
    if (luminaUser?.preferred_currency) profile.currency = luminaUser.preferred_currency;
    if (luminaUser?.age) profile.age = luminaUser.age;
    if (isOnboardingDoneSync()) profile.onboardingCompleted = true;
    await db.koraProfile.put(profile);
    return profile;
  }

  const merged: DBKoraProfile = {
    ...makeDefaultProfile(existing.userName || luminaUser?.name || ''),
    ...existing,
  };
  if (isOnboardingDoneSync()) merged.onboardingCompleted = true;
  if (!Array.isArray(merged.primaryGoals) || merged.primaryGoals.length === 0) {
    merged.primaryGoals = ['money', 'health', 'focus', 'wellness'];
  }
  if (!KORA_PALETTES.some((p) => p.id === merged.palette)) merged.palette = 'latte';
  if (!KORA_FRAMES.some((f) => f.id === merged.aura)) merged.aura = 'square';
  if (!KORA_ACCESSORIES.some((a) => a.id === merged.accessory)) merged.accessory = 'none';

  // Mirror goals to localStorage for instant BottomNav rendering without flicker
  if (typeof window !== 'undefined' && merged.onboardingCompleted) {
    localStorage.setItem('kora_onboarding_done', 'true');
    localStorage.setItem('kora_goals', JSON.stringify(merged.primaryGoals));
    localStorage.setItem('kora_workouts_enabled', merged.workoutsEnabled ? '1' : '0');
    localStorage.setItem('lumina_logged_in', 'true');
  }

  const today = todayISO();
  if (merged.lastActiveDate !== today) {
    const gap = merged.lastActiveDate ? localDaysBetween(merged.lastActiveDate, today) : 1;
    const restSet = new Set(Array.isArray(merged.restDays) ? merged.restDays : []);

    let allMissedWereRest = gap > 1 && gap <= 4;
    if (allMissedWereRest && merged.lastActiveDate) {
      const start = parseLocalDate(merged.lastActiveDate);
      for (let i = 1; i < gap; i++) {
        const probe = new Date(start);
        probe.setDate(start.getDate() + i);
        if (!restSet.has(probe.getDay())) {
          allMissedWereRest = false;
          break;
        }
      }
    }

    if (gap === 1 || allMissedWereRest) {
      merged.streak = (merged.streak || 0) + 1;
    } else if (gap > 1 && merged.streakFreezes > 0) {
      merged.streakFreezes -= 1;
    } else if (gap > 1) {
      merged.streak = 1;
    }
    merged.bestStreak = Math.max(merged.bestStreak || 1, merged.streak);
    merged.lastActiveDate = today;
    merged.updated_at = nowISO();
    await db.koraProfile.put(merged);
  }
  return merged;
}

export async function updateKoraProfile(patch: Partial<DBKoraProfile>): Promise<DBKoraProfile> {
  const cur = await ensureKoraProfile();
  const next: DBKoraProfile = {
    ...cur,
    ...patch,
    id: 'kora',
    updated_at: nowISO(),
  };
  if (next.gender !== 'female') {
    next.periodTrackerEnabled = false;
    next.lastPeriodStartDate = undefined;
  }
  next.level = computeLevelFromXp(next.xp).level;
  await db.koraProfile.put(next);

  if (typeof window !== 'undefined' && (patch.primaryGoals || patch.workoutsEnabled !== undefined)) {
    if (patch.primaryGoals) localStorage.setItem('kora_goals', JSON.stringify(next.primaryGoals));
    if (patch.workoutsEnabled !== undefined) {
      localStorage.setItem('kora_workouts_enabled', next.workoutsEnabled ? '1' : '0');
    }
    window.dispatchEvent(new CustomEvent('kora_profile_updated'));
  }

  if (
    patch.userName !== undefined ||
    patch.monthlyBudget !== undefined ||
    patch.currency !== undefined ||
    patch.age !== undefined
  ) {
    try {
      const users = await db.users.toArray();
      if (users[0]?.id) {
        await db.users.update(users[0].id, {
          name: next.userName || users[0].name,
          monthly_budget: next.monthlyBudget,
          preferred_currency: next.currency,
          age: next.age,
        });
      }
    } catch {}
  }

  return next;
}

export interface CompleteOnboardingPayload {
  userName: string;
  age: number;
  gender: UserGender;
  occupation: 'student' | 'working' | 'freelancer' | 'business' | 'other';
  roleFocusLabel?: string;
  dailyTargetHours?: number;
  workStartTime?: string;
  workEndTime?: string;
  invoiceReminderDay?: number;
  fitnessGoal?: FitnessGoal;
  workoutsEnabled?: boolean;
  workoutDaysPerWeek?: number;
  waistCm?: number;
  lastPeriodStartDate?: string;
  cycleLengthDays?: number;
  primaryGoals: Array<'money' | 'health' | 'focus' | 'wellness'>;
  currency: string;
  monthlyBudget: number;
  heightCm: number;
  currentWeightKg: number;
  weightGoalKg: number;
  activityLevel: 'sedentary' | 'light' | 'moderate' | 'active';
  waterGoalMl: number;
  stepGoal: number;
  sleepGoalHours: number;
  wakeTime: string;
  sleepTime: string;
  defaultFocusMin: number;
  dailyReminders: boolean;
  periodTrackerEnabled: boolean;
  persona: KoraPersona;
  starterHabits: string[];
}

export async function completeOnboarding(payload: CompleteOnboardingPayload): Promise<DBKoraProfile> {
  const cleanName = payload.userName.trim();
  const cur = await ensureKoraProfile();

  const profile: DBKoraProfile = {
    ...cur,
    userName: cleanName,
    age: payload.age,
    gender: payload.gender,
    occupation: payload.occupation,
    roleFocusLabel: payload.roleFocusLabel?.trim() || undefined,
    dailyTargetHours: payload.dailyTargetHours,
    workStartTime: payload.workStartTime,
    workEndTime: payload.workEndTime,
    invoiceReminderDay: payload.invoiceReminderDay,
    fitnessGoal: payload.fitnessGoal || 'maintain',
    workoutsEnabled: Boolean(payload.workoutsEnabled),
    workoutDaysPerWeek: payload.workoutDaysPerWeek ? Math.max(1, Math.min(7, payload.workoutDaysPerWeek)) : 4,
    waistCm: payload.waistCm,
    lastPeriodStartDate: payload.gender === 'female' ? payload.lastPeriodStartDate : undefined,
    cycleLengthDays: payload.cycleLengthDays || 28,
    primaryGoals: payload.primaryGoals,
    currency: payload.currency,
    monthlyBudget: Math.max(0, Math.round(payload.monthlyBudget || 0)),
    heightCm: Math.max(100, Math.min(250, Math.round(payload.heightCm || 170))),
    weightGoalKg: payload.weightGoalKg,
    activityLevel: payload.activityLevel,
    waterGoalMl: Math.max(500, Math.round(payload.waterGoalMl || 2500)),
    stepGoal: Math.max(1000, Math.round(payload.stepGoal || 8000)),
    sleepGoalHours: Math.max(4, Math.min(12, payload.sleepGoalHours || 8)),
    wakeTime: payload.wakeTime,
    sleepTime: payload.sleepTime,
    defaultFocusMin: Math.max(5, Math.min(120, payload.defaultFocusMin || 25)),
    dailyReminders: payload.dailyReminders,
    waterRemindersEnabled: payload.dailyReminders,
    sleepWindDownReminder: payload.dailyReminders,
    periodTrackerEnabled: payload.gender === 'female' ? payload.periodTrackerEnabled : false,
    persona: payload.persona,
    onboardingCompleted: true,
    updated_at: nowISO(),
  };

  await db.koraProfile.put(profile);

  if (payload.currentWeightKg > 20) {
    await saveHealthLog({ weightKg: payload.currentWeightKg });
  }

  const existingHabits = await db.habits.toArray().catch(() => []);
  const existingNames = new Set(existingHabits.map((h) => h.name.toLowerCase()));
const STARTER_HABIT_COLORS = ['#2A6B4F', '#3B628A', '#6B518A', '#B56338', '#1E7585', '#9E6E2B', '#A84D64'];
  let colorIdx = existingHabits.length;
  for (const hName of payload.starterHabits) {
    const clean = hName.trim();
    if (!clean || existingNames.has(clean.toLowerCase())) continue;
    await db.habits.put({
      id: generateId(),
      name: clean,
      icon: 'check',
      color: STARTER_HABIT_COLORS[colorIdx % STARTER_HABIT_COLORS.length],
      streak: 0,
      bestStreak: 0,
      completedDates: [],
      created_at: nowISO(),
    });
    colorIdx += 1;
  }

  const users = await db.users.toArray().catch(() => []);
  const userId = users[0]?.id || generateId();
  const userRecord = {
    id: userId,
    name: cleanName,
    email: users[0]?.email || 'local@heypal.app',
    age: payload.age,
    monthly_budget: profile.monthlyBudget,
    budget_days: 30,
    last_budget_update: todayISO(),
    vault_balance: users[0]?.vault_balance || 0,
    preferred_currency: profile.currency,
    user_persona: payload.occupation,
    current_streak: users[0]?.current_streak || 1,
    last_logged_date: users[0]?.last_logged_date || todayISO(),
    unlocked_badges: users[0]?.unlocked_badges || '[]',
    created_at: users[0]?.created_at || nowISO(),
  };
  await db.users.put(userRecord);

  // Set synchronous flags so navbar & redirects never bounce back to onboarding
  if (typeof window !== 'undefined') {
    localStorage.setItem('kora_onboarding_done', 'true');
    localStorage.setItem('kora_goals', JSON.stringify(profile.primaryGoals));
    localStorage.setItem('kora_workouts_enabled', profile.workoutsEnabled ? '1' : '0');
    localStorage.setItem('lumina_logged_in', 'true');
    localStorage.setItem(
      'lumina_user',
      JSON.stringify({
        id: userId,
        email: userRecord.email,
        name: cleanName,
        user_persona: payload.occupation,
        monthly_budget: profile.monthlyBudget,
        preferred_currency: profile.currency,
      })
    );
    window.dispatchEvent(new CustomEvent('kora_profile_updated'));
  }

  return profile;
}

export async function awardXp(
  xpDelta: number,
  bondDelta = 1,
  statPatch: Partial<DBKoraProfile> = {}
): Promise<{
  profile: DBKoraProfile;
  leveledUp: boolean;
  newBadges: KoraBadge[];
}> {
  const cur = await ensureKoraProfile();
  const prevLevel = computeLevelFromXp(cur.xp).level;
  const nextXp = Math.max(0, cur.xp + Math.round(xpDelta));
  const nextLevel = computeLevelFromXp(nextXp).level;
  const leveledUp = nextLevel > prevLevel;

  const updated: DBKoraProfile = {
    ...cur,
    ...statPatch,
    xp: nextXp,
    level: nextLevel,
    bond: Math.min(100, Math.max(0, (cur.bond || 0) + bondDelta)),
    streakFreezes: leveledUp ? (cur.streakFreezes || 0) + 1 : cur.streakFreezes,
    lastActiveDate: todayISO(),
    updated_at: nowISO(),
  };

  const unlocked = new Set(updated.unlockedItems || []);
  for (const p of KORA_PALETTES) if (nextLevel >= p.unlockLevel) unlocked.add(p.id);
  for (const f of KORA_FRAMES) if (nextLevel >= f.unlockLevel) unlocked.add(f.id);
  for (const ac of KORA_ACCESSORIES) if (nextLevel >= ac.unlockLevel) unlocked.add(ac.id);
  updated.unlockedItems = Array.from(unlocked);

  const [memoriesCount, txCount, habitsCount, todayHealth] = await Promise.all([
    db.memories.count().catch(() => 0),
    db.transactions.count().catch(() => 0),
    db.habits.count().catch(() => 0),
    getTodayHealthLog(),
  ]);
  const ctx: BadgeContext = {
    memoriesCount,
    txCount,
    habitsCount,
    todayWaterMl: todayHealth.waterMl,
    todaySteps: todayHealth.steps,
    todaySleep: todayHealth.sleepHours,
  };
  const badgeSet = new Set(updated.unlockedBadges || []);
  const newBadges: KoraBadge[] = [];
  for (const b of KORA_BADGES) {
    if (!badgeSet.has(b.id) && b.check(updated, ctx)) {
      badgeSet.add(b.id);
      newBadges.push(b);
    }
  }
  updated.unlockedBadges = Array.from(badgeSet);

  await db.koraProfile.put(updated);
  return { profile: updated, leveledUp, newBadges };
}

// ── Health Log helpers ────────────────────────────────────────────

export async function getTodayHealthLog(date = todayISO()): Promise<DBHealthLog> {
  const existing = await db.healthLogs.where('date').equals(date).first();
  if (existing) return existing;
  return {
    id: `health_${date}`,
    date,
    waterMl: 0,
    sleepHours: 0,
    sleepQuality: 0,
    steps: 0,
    symptoms: [],
    note: '',
    updated_at: nowISO(),
  };
}

export async function saveHealthLog(patch: Partial<DBHealthLog>, date = todayISO()): Promise<DBHealthLog> {
  const cur = await getTodayHealthLog(date);
  const next: DBHealthLog = {
    ...cur,
    ...patch,
    id: cur.id || `health_${date}`,
    date,
    updated_at: nowISO(),
  };
  await db.healthLogs.put(next);
  emitDataUpdated('health');
  return next;
}

export async function addWater(amountMl: number, date = todayISO()): Promise<DBHealthLog> {
  const cur = await getTodayHealthLog(date);
  const next = await saveHealthLog({ waterMl: Math.max(0, cur.waterMl + amountMl) }, date);
  if (amountMl > 0) await awardXp(6, 1);
  return next;
}

const LAST_NIGHT_ACTIVITY_KEY = 'heypal_last_night_iso';

function parseClockMinutes(hhmm?: string, fallback = '23:00'): number {
  const [hh, mm] = (hhmm || fallback).split(':').map((n) => parseInt(n, 10));
  const h = Math.max(0, Math.min(23, Number.isFinite(hh) ? hh : 23));
  const m = Math.max(0, Math.min(59, Number.isFinite(mm) ? mm : 0));
  return h * 60 + m;
}

/**
 * Automatically tracks and records today's sleep without any manual input or logging prompts.
 * Uses the user's last evening activity timestamp (when valid and within 3–13h before morning)
 * or falls back cleanly to their configured bedtime → wake schedule.
 */
export async function autoRecordTodaySleep(profile: DBKoraProfile, date = todayISO()): Promise<DBHealthLog> {
  const now = new Date();
  const sleepMin = parseClockMinutes(profile.sleepTime, '23:00');
  const wakeMin = parseClockMinutes(profile.wakeTime, '07:00');
  const nowMin = now.getHours() * 60 + now.getMinutes();

  // Save late-evening / pre-bed activity marker for next morning's automatic calculation
  if (typeof window !== 'undefined') {
    try {
      const nearBed = sleepMin >= 18 * 60 ? nowMin >= sleepMin - 90 || nowMin < 3 * 60 : nowMin >= sleepMin - 90 && nowMin <= sleepMin + 120;
      if (nearBed) {
        window.localStorage.setItem(LAST_NIGHT_ACTIVITY_KEY, now.toISOString());
      }
    } catch {}
  }

  const cur = await getTodayHealthLog(date);
  if (cur.sleepHours && cur.sleepHours > 0) return cur;

  // Compute planned bedtime → wake duration (handles overnight wrap cleanly)
  const plannedDiffMin = wakeMin >= sleepMin ? wakeMin - sleepMin : 1440 - sleepMin + wakeMin;
  let computedHrs = Math.round((plannedDiffMin / 60) * 2) / 2;

  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(LAST_NIGHT_ACTIVITY_KEY);
      if (raw) {
        const lastMs = new Date(raw).getTime();
        const elapsedHrs = (now.getTime() - lastMs) / 3600000;
        if (Number.isFinite(lastMs) && elapsedHrs >= 3 && elapsedHrs <= 13 && nowMin >= Math.max(4 * 60, wakeMin - 90)) {
          computedHrs = Math.round(elapsedHrs * 2) / 2;
          window.localStorage.removeItem(LAST_NIGHT_ACTIVITY_KEY);
        }
      }
    } catch {}
  }

  const clampedHrs = Math.max(4, Math.min(12, computedHrs || profile.sleepGoalHours || 8));
  const goal = profile.sleepGoalHours || 8;
  const quality = clampedHrs >= goal - 0.5 ? 5 : clampedHrs >= goal - 1.5 ? 4 : 3;

  // Record automatically once morning arrives (or immediately if no sleep exists yet for today)
  return saveHealthLog({ sleepHours: clampedHrs, sleepQuality: quality }, date);
}

export function estimateCaloriesFromSteps(steps: number, weightKg = 68): number {
  const safeSteps = Math.max(0, Number(steps) || 0);
  const weightFactor = Math.max(0.6, Math.min(1.9, (weightKg || 68) / 68));
  return Math.round(safeSteps * 0.04 * weightFactor);
}

export async function logWorkout(input: {
  type: WorkoutType;
  title?: string;
  durationMin: number;
  intensity: 'light' | 'moderate' | 'intense';
  note?: string;
  date?: string;
}): Promise<DBWorkout> {
  const meta = WORKOUT_CATALOG[input.type];
  const mult = input.intensity === 'intense' ? 1.25 : input.intensity === 'light' ? 0.78 : 1;
  const caloriesEst = Math.round(meta.calPerMin * input.durationMin * mult);
  const entry: DBWorkout = {
    id: generateId(),
    date: input.date || todayISO(),
    type: input.type,
    title: input.title?.trim() || `${meta.label} Session`,
    durationMin: Math.max(1, Math.round(input.durationMin)),
    caloriesEst,
    intensity: input.intensity,
    note: input.note?.trim(),
    created_at: nowISO(),
  };
  await db.workouts.put(entry);
  emitDataUpdated('health');
  const cur = await ensureKoraProfile();
  await awardXp(Math.min(60, 15 + Math.round(input.durationMin / 2)), 3, {
    totalWorkouts: (cur.totalWorkouts || 0) + 1,
  });
  return entry;
}

export function currencySymbol(code?: string): string {
  switch ((code || 'INR').toUpperCase()) {
    case 'USD': return '$';
    case 'EUR': return '€';
    case 'GBP': return '£';
    case 'AED': return 'AED ';
    case 'INR':
    case '₹':
    default: return '₹';
  }
}

export interface MoneySnapshot {
  todaySpent: number;
  monthSpent: number;
  monthlyBudget: number;
  dailySafeLimit: number;
  topCategory: string;
  topCategoryAmount: number;
  txCount: number;
  goalsCount: number;
  debtsTotal: number;
  upcomingBills: number;
  currency: string;
}

let _moneySnapCache: { data: MoneySnapshot; ts: number; day: string } | null = null;
let _moneySnapListenersAttached = false;

export function invalidateMoneySnapshotCache(): void {
  _moneySnapCache = null;
}

function ensureMoneyCacheInvalidator(): void {
  if (_moneySnapListenersAttached || typeof window === 'undefined') return;
  _moneySnapListenersAttached = true;
  window.addEventListener('heypal:data-updated', invalidateMoneySnapshotCache);
  window.addEventListener('lumina_refresh_data', invalidateMoneySnapshotCache);
  window.addEventListener('kora_profile_updated', invalidateMoneySnapshotCache);
}

export async function getMoneySnapshot(): Promise<MoneySnapshot> {
  ensureMoneyCacheInvalidator();
  const today = todayISO();
  if (_moneySnapCache && _moneySnapCache.day === today && Date.now() - _moneySnapCache.ts < 1500) {
    return _moneySnapCache.data;
  }
  const monthPrefix = today.slice(0, 7);
  const [users, txs, goals, debts, subs, koraProf] = await Promise.all([
    db.users.toArray().catch(() => []),
    db.transactions.toArray().catch(() => []),
    db.goals.toArray().catch(() => []),
    db.debts.toArray().catch(() => []),
    db.subscriptions.toArray().catch(() => []),
    db.koraProfile.get('kora').catch(() => undefined),
  ]);

  const user = users[0];
  const monthlyBudget = Number(user?.monthly_budget || koraProf?.monthlyBudget || 0);
  const currency = currencySymbol(user?.preferred_currency || koraProf?.currency || 'INR');

  let todaySpentPaise = 0;
  let monthSpentPaise = 0;
  const catTotalsPaise: Record<string, number> = {};

  for (const tx of txs) {
    if (tx.status === 'cancelled' || tx.type === 'credit') continue;
    const paise =
      tx.amount_paise && Number.isFinite(tx.amount_paise)
        ? Math.abs(Math.round(tx.amount_paise))
        : Math.round(Math.abs(Number(tx.amount || 0)) * 100);
    if (tx.date === today) todaySpentPaise += paise;
    if (tx.date?.startsWith(monthPrefix)) {
      monthSpentPaise += paise;
      const cat = tx.category || 'Other';
      catTotalsPaise[cat] = (catTotalsPaise[cat] || 0) + paise;
    }
  }

  let topCategory = 'None yet';
  let topCategoryPaise = 0;
  for (const [k, v] of Object.entries(catTotalsPaise)) {
    if (v > topCategoryPaise) {
      topCategory = k;
      topCategoryPaise = v;
    }
  }

  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeftIncludingToday = Math.max(1, daysInMonth - now.getDate() + 1);
  const budgetPaise = Math.round(monthlyBudget * 100);
  const spentBeforeTodayPaise = Math.max(0, monthSpentPaise - todaySpentPaise);
  const dailySafePaise =
    budgetPaise > 0
      ? Math.max(0, Math.round((budgetPaise - spentBeforeTodayPaise) / daysLeftIncludingToday))
      : 0;

  const debtsPaise = debts.reduce((s, d) => {
    const rem = Math.max(0, Math.round(Number(d.total_amount || 0) * 100) - Math.round(Number(d.paid_amount || 0) * 100));
    return s + rem;
  }, 0);
  const upcomingBillsPaise = subs.reduce((s, b) => s + Math.round(Number(b.amount || 0) * 100), 0);

  const snap: MoneySnapshot = {
    todaySpent: Math.round(todaySpentPaise / 100),
    monthSpent: Math.round(monthSpentPaise / 100),
    monthlyBudget: Math.round(budgetPaise / 100),
    dailySafeLimit: Math.round(dailySafePaise / 100),
    topCategory,
    topCategoryAmount: Math.round(topCategoryPaise / 100),
    txCount: txs.length,
    goalsCount: goals.length,
    debtsTotal: Math.round(debtsPaise / 100),
    upcomingBills: Math.round(upcomingBillsPaise / 100),
    currency,
  };
  _moneySnapCache = { data: snap, ts: Date.now(), day: today };
  return snap;
}

export async function exportKoraBackupJson(): Promise<string> {
  const [
    profile, users, transactions, subscriptions, categoryBudgets, goals, debts,
    splitBills, splitMembers, healthLogs, workouts, medicines, cycleLogs,
    routineItems, timeBlocks, recurringBills, moodEntries, journalEntries,
    tasks, habits, focusSessions, reminders, memories,
  ] = await Promise.all([
    db.koraProfile.toArray(), db.users.toArray(), db.transactions.toArray(),
    db.subscriptions.toArray(), db.categoryBudgets.toArray(), db.goals.toArray(),
    db.debts.toArray(), db.splitBills.toArray(), db.splitMembers.toArray(),
    db.healthLogs.toArray(), db.workouts.toArray(), db.medicines.toArray(),
    db.cycleLogs.toArray(), db.routineItems.toArray(), db.timeBlocks.toArray(),
    db.recurringBills.toArray(), db.moodEntries.toArray(), db.journalEntries.toArray(),
    db.tasks.toArray(), db.habits.toArray(), db.focusSessions.toArray(),
    db.reminders.toArray(), db.memories.toArray(),
  ]);
  return JSON.stringify(
    {
      app: 'HeyPal',
      version: 7,
      exportedAt: nowISO(),
      profile, users, transactions, subscriptions, categoryBudgets, goals, debts,
      splitBills, splitMembers, healthLogs, workouts, medicines, cycleLogs,
      routineItems, timeBlocks, recurringBills, moodEntries, journalEntries,
      tasks, habits, focusSessions, reminders, memories,
    },
    null,
    2
  );
}

// Re-export so callers have one import
export { toLocalDateStr };
