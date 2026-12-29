import Dexie, { type Table } from 'dexie';
import { formatLocalDate } from './utils';

// ── Type definitions ──────────────────────────────────────────────

export interface DBUser {
  id?: string;
  name: string;
  email: string;
  age?: number;
  dob?: string;            // ISO date string
  monthly_budget?: number;
  budget_days?: number;
  last_budget_update?: string;
  vault_balance: number;
  preferred_currency: string;
  user_persona?: string;
  current_streak: number;
  last_logged_date?: string;
  unlocked_badges: string;  // JSON string array
  avatar_url?: string;
  groq_api_key?: string;
  created_at: string;       // ISO datetime
}

export interface DBTransaction {
  id?: string;
  user_id?: string;
  sms_hash?: string;
  date: string;             // ISO date string  YYYY-MM-DD
  merchant_raw: string;
  merchant_clean: string;
  amount: number;
  amount_paise?: number; // Integer paise (e.g. ₹100.50 -> 10050)
  status?: 'confirmed' | 'pending' | 'cancelled'; // Pending payment confirmation status
  currency: string;
  original_amount?: number;
  category: string;
  type?: 'debit' | 'credit';
  source: string;           // 'csv_upload' | 'manual_entry' | 'receipt_scan' | 'auto_stealth' | 'auto_sms'
  created_at: string;
}

export interface DBSubscription {
  id?: string;
  merchant: string;
  amount: number;
  amount_paise?: number; // Integer paise (e.g. ₹100.50 -> 10050)
  status?: 'confirmed' | 'pending' | 'cancelled'; // Pending payment confirmation status
  billing_day: number;
  created_at: string;
}

export interface DBCategoryBudget {
  id?: string;
  category: string;
  amount: number;
  amount_paise?: number; // Integer paise (e.g. ₹100.50 -> 10050)
  status?: 'confirmed' | 'pending' | 'cancelled'; // Pending payment confirmation status
  rollover_balance: number;
  month_updated?: string;   // ISO date – first of month
  created_at: string;
}

export interface DBWishlistItem {
  id?: string;
  name: string;
  price: number;
  priority: string;         // 'high' | 'medium' | 'low'
  is_purchased: string;     // 'true' | 'false'
  image_url?: string;
  link_url?: string;
  created_at: string;
}

export interface DBSplitBill {
  id?: string;
  title: string;
  total_amount: number;
  date: string;
  category: string;
  payer_name: string;
  source_tx_id?: string;
  original_amount?: number;
  user_share?: number;
  created_at: string;
}

export interface DBSplitMember {
  id?: string;
  bill_id: string;
  name: string;
  share_amount: number;
  is_paid: string;          // 'true' | 'false'
  created_at: string;
}

export interface DBDebt {
  id?: string;
  name: string;
  total_amount: number;
  paid_amount: number;
  interest_rate?: number;
  next_emi_date?: string;
  created_at: string;
}

export interface DBInvestment {
  id?: string;
  name: string;
  ticker?: string;
  asset_class: string;
  quantity: number;
  average_buy_price: number;
  invested_amount: number;
  created_at: string;
}

export interface DBGoal {
  id?: string;
  name: string;
  target_amount: number;
  saved_amount: number;
  target_date?: string;
  icon: string;
  created_at: string;
}

// ── Kora AI Companion types ───────────────────────────────────────

export type KoraMoodState =
  | 'idle'
  | 'happy'
  | 'excited'
  | 'thinking'
  | 'speaking'
  | 'listening'
  | 'sleepy'
  | 'focused'
  | 'judging'
  | 'calm'
  | 'proud';

export type KoraPersona = 'bestie' | 'coach' | 'tutor' | 'calm';
export type KoraAiProvider = 'groq' | 'gemini' | 'ollama' | 'offline';
export type KoraMemoryCategory = 'about' | 'goals' | 'preferences' | 'people' | 'notes';
export type KoraTaskPriority = 'high' | 'medium' | 'low';
export type KoraTaskCategory = 'study' | 'code' | 'personal' | 'health' | 'money';

export interface DBChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  mood?: KoraMoodState;
  persona?: KoraPersona;
  provider?: KoraAiProvider;
  actionSummary?: string;
  crisisFlag?: boolean;
  encrypted?: boolean;
  created_at: string;
}

export interface DBMemory {
  id: string;
  category: KoraMemoryCategory;
  content: string;
  pinned: boolean;
  followUpDate?: string;   // YYYY-MM-DD for proactive check-ins
  followUpAsked?: boolean;
  encrypted?: boolean;
  created_at: string;
}

export interface DBMoodEntry {
  id: string;
  score: number;       // 1..5
  energy: number;      // 1..5
  tags: string[];
  note: string;
  date: string;        // YYYY-MM-DD
  created_at: string;
}

export interface DBJournalEntry {
  id: string;
  title: string;
  content: string;
  prompt?: string;
  gratitude?: string;
  moodScore?: number;
  aiReflection?: string;
  date: string;        // YYYY-MM-DD
  created_at: string;
}

export interface DBTask {
  id: string;
  title: string;
  priority: KoraTaskPriority;
  category: KoraTaskCategory;
  dueDate?: string;
  dueTime?: string;      // "17:30"
  leadMinutes?: number;  // 0 (at time), 10, 15, 30
  notifId?: number;
  completed: boolean;
  created_at: string;
}

export interface DBHabit {
  id: string;
  name: string;
  icon: string;
  color: string;
  streak: number;
  bestStreak: number;
  lastDoneDate?: string;
  completedDates: string[];
  reminderTime?: string; // "08:30" — staggered per habit
  notifId?: number;
  created_at: string;
}

export interface DBFocusSession {
  id: string;
  subject: string;
  durationMin: number;
  mode: 'focus' | 'break';
  completedAt: string;
}

export type ReminderCategory =
  | 'water'
  | 'medicine'
  | 'habit'
  | 'bill'
  | 'task'
  | 'sleep'
  | 'custom';

export interface DBReminder {
  id: string;
  title: string;
  timeHHMM?: string;     // "09:30"
  dateISO?: string;      // "YYYY-MM-DD" for 'none' repeat
  remindAt: string;      // ISO datetime
  repeat: 'none' | 'daily' | 'weekdays' | 'weekly';
  advanceMinutes?: number; // Alarm lead time: 0 (at time), 5, 10, 15, 30, 60 min before
  category?: ReminderCategory;
  enabled?: boolean;
  note?: string;
  notifId?: number;
  completed: boolean;
  created_at: string;
}

export interface DBMedicine {
  id: string;
  name: string;
  dosage: string;
  timeHHMM: string;
  frequency: 'daily' | 'twice' | 'weekly';
  pillsLeft: number;
  lowAlertAt: number;
  takenDates: string[];
  notifId?: number;
  note?: string;
  created_at: string;
}

export interface DBCycleLog {
  id: string;
  startDate: string;     // YYYY-MM-DD
  endDate?: string;      // YYYY-MM-DD
  flow: 'light' | 'medium' | 'heavy';
  symptoms: string[];
  note?: string;
  created_at: string;
}

export interface DBRoutineItem {
  id: string;
  period: 'morning' | 'night';
  title: string;
  doneDates: string[];
  created_at: string;
}

export interface DBTimeBlock {
  id: string;
  date: string;          // YYYY-MM-DD
  startHour: number;     // 6..23
  startMinute?: number;  // 0..59
  durationMin: number;   // 30 | 60 | 90 | 120
  title: string;
  category: 'work' | 'study' | 'health' | 'personal' | 'rest';
  done: boolean;
  notifId?: number;
  created_at: string;
}

export interface DBRecurringBill {
  id: string;
  name: string;
  amount: number;
  dueDay: number;        // 1..31
  category: string;
  paidMonths: string[];  // ["2026-12"]
  reminderEnabled: boolean;
  notifId?: number;
  created_at: string;
}

export interface DBHealthLog {
  id: string;
  date: string;          // YYYY-MM-DD (one summary record per day)
  waterMl: number;
  sleepHours: number;
  sleepQuality: number;  // 0..5 (0 = not logged)
  steps: number;
  screenTimeMin?: number;
  sleepSource?: 'auto_schedule' | 'screen_analysis';
  weightKg?: number;
  restingHr?: number;
  symptoms: string[];
  note: string;
  updated_at: string;
}

export type WorkoutType =
  | 'walking'
  | 'running'
  | 'gym'
  | 'cycling'
  | 'yoga'
  | 'sports'
  | 'hiit'
  | 'stretching';

export interface DBWorkout {
  id: string;
  date: string;          // YYYY-MM-DD
  type: WorkoutType;
  title: string;
  durationMin: number;
  caloriesEst: number;
  intensity: 'light' | 'moderate' | 'intense';
  note?: string;
  created_at: string;
}

export type UserGender = 'male' | 'female' | 'other';
export type FitnessGoal = 'lose' | 'maintain' | 'gain';

export interface DBKoraProfile {
  id: string;          // singleton 'kora'
  userName: string;
  age?: number;
  gender?: UserGender;
  occupation?: 'student' | 'working' | 'freelancer' | 'business' | 'other';
  // Companion customization & safety/privacy controls
  companionName?: string;
  companionTone?: 'warm' | 'calm' | 'playful' | 'direct';
  memoryEnabled?: boolean;
  encryptionEnabled?: boolean;
  proactiveFrequency?: 'off' | 'light' | 'normal' | 'helpful';
  lastProactiveAt?: string;
  proactiveCountToday?: number;
  proactiveCountDate?: string;
  aiDisclosureAccepted?: boolean;
  // Role-specific personalization fields
  roleFocusLabel?: string;     // Student: exam/major, Job: work shift, Freelancer: specialty, Business: business name
  dailyTargetHours?: number;   // Study hrs / Work hrs / Billable hrs / Focus hrs
  workStartTime?: string;      // Job / Business start time
  workEndTime?: string;        // Job / Business end time
  invoiceReminderDay?: number; // Freelancer monthly invoice reminder day (1..28)
  // Gender-specific health fields
  fitnessGoal?: FitnessGoal;   // Male / Other: lose | maintain | gain
  workoutsEnabled?: boolean;   // Shows dedicated Workout tab & widget when true
  workoutDaysPerWeek?: number; // Target workout days per week (1..7)
  waistCm?: number;            // Male optional/recommended waist-to-height metric
  lastPeriodStartDate?: string;// Female: YYYY-MM-DD for live cycle phase calculation
  primaryGoals: Array<'money' | 'health' | 'focus' | 'wellness'>;
  currency: string;
  monthlyBudget: number;
  wakeTime: string;
  sleepTime: string;
  defaultFocusMin: number;
  dailyReminders: boolean;
  waterRemindersEnabled: boolean;
  waterIntervalHours: number;
  sleepWindDownReminder: boolean;
  periodTrackerEnabled: boolean;
  cycleLengthDays: number;
  restDays: number[];  // 0=Sun .. 6=Sat
  onboardingCompleted: boolean;
  xp: number;
  level: number;
  bond: number;        // 0..100
  streak: number;
  bestStreak: number;
  lastActiveDate?: string;
  streakFreezes: number;
  palette: string;
  aura: string;
  accessory: string;
  eyeStyle?: string;   // pill | dots | arcs | wink | spark | calm
  cheekStyle?: string; // none | blush | freckles | dots
  backdrop?: string;   // none | coffee_desk | window | terrace | night_lamp | garden
  biometricLockEnabled?: boolean;
  lastClosedDate?: string; // YYYY-MM-DD when 60-sec "Close the Day" ritual was saved
  persona: KoraPersona;
  aiProvider: KoraAiProvider;
  groqApiKey: string;
  groqModel: string;
  geminiApiKey: string;
  geminiModel: string;
  ollamaUrl: string;
  ollamaModel: string;
  voiceEnabled: boolean;
  ttsEnabled: boolean;
  // Health goals
  waterGoalMl: number;
  stepGoal: number;
  sleepGoalHours: number;
  heightCm?: number;
  weightGoalKg?: number;
  activityLevel?: 'sedentary' | 'light' | 'moderate' | 'active';
  unlockedBadges: string[];
  unlockedItems: string[];
  highScoreOrb: number;
  highScoreMemory: number;
  triviaWins: number;
  wordsSolved: number;
  totalFocusMin: number;
  totalChats: number;
  totalCheckIns: number;
  totalJournals: number;
  totalTasksDone: number;
  totalPetCount: number;
  totalGamesPlayed: number;
  totalWorkouts: number;
  updated_at: string;
}

// ── Database class ────────────────────────────────────────────────

class SmartExpenseDB extends Dexie {
  users!: Table<DBUser, string>;
  transactions!: Table<DBTransaction, string>;
  subscriptions!: Table<DBSubscription, string>;
  categoryBudgets!: Table<DBCategoryBudget, string>;
  wishlistItems!: Table<DBWishlistItem, string>;
  splitBills!: Table<DBSplitBill, string>;
  splitMembers!: Table<DBSplitMember, string>;
  debts!: Table<DBDebt, string>;
  investments!: Table<DBInvestment, string>;
  goals!: Table<DBGoal, string>;

  // Kora AI Companion tables
  chatMessages!: Table<DBChatMessage, string>;
  memories!: Table<DBMemory, string>;
  moodEntries!: Table<DBMoodEntry, string>;
  journalEntries!: Table<DBJournalEntry, string>;
  tasks!: Table<DBTask, string>;
  habits!: Table<DBHabit, string>;
  focusSessions!: Table<DBFocusSession, string>;
  reminders!: Table<DBReminder, string>;
  healthLogs!: Table<DBHealthLog, string>;
  workouts!: Table<DBWorkout, string>;
  medicines!: Table<DBMedicine, string>;
  cycleLogs!: Table<DBCycleLog, string>;
  routineItems!: Table<DBRoutineItem, string>;
  timeBlocks!: Table<DBTimeBlock, string>;
  recurringBills!: Table<DBRecurringBill, string>;
  koraProfile!: Table<DBKoraProfile, string>;

  constructor() {
    super('SmartExpenseDB');

    this.version(1).stores({
      users:           'id',
      transactions:    'id, date, category, merchant_clean, source',
      subscriptions:   'id',
      categoryBudgets: 'id, category',
      wishlistItems:   'id',
      splitBills:      'id',
      splitMembers:    'id, bill_id',
      debts:           'id',
      investments:     'id',
      goals:           'id',
    });

    this.version(2).stores({
      transactions:    'id, date, category, merchant_clean, source, sms_hash',
      goals:           'id, created_at',
    });

    this.version(3).stores({
      transactions:    'id, date, category, merchant_clean, source, sms_hash, type',
    });

    this.version(4).stores({
      transactions:    'id, date, category, merchant_clean, source, sms_hash, type, status',
    });

    this.version(5).stores({
      chatMessages:    'id, created_at, role',
      memories:        'id, category, pinned, created_at',
      moodEntries:     'id, date, created_at',
      journalEntries:  'id, date, created_at',
      tasks:           'id, completed, priority, category, dueDate, created_at',
      habits:          'id, created_at',
      focusSessions:   'id, completedAt, mode',
      reminders:       'id, completed, remindAt, created_at',
      koraProfile:     'id',
    });

    this.version(6).stores({
      healthLogs:      'id, date, updated_at',
      workouts:        'id, date, type, created_at',
    });

    this.version(7).stores({
      medicines:       'id, timeHHMM, created_at',
      cycleLogs:       'id, startDate, created_at',
      routineItems:    'id, period, created_at',
      timeBlocks:      'id, date, startHour, created_at',
      recurringBills:  'id, dueDay, created_at',
    });
  }
}

// Singleton instance
export const db = new SmartExpenseDB();

// ── Helpers ───────────────────────────────────────────────────────

export function generateId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  // Fallback UUID v4
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function toLocalDateStr(d: Date = new Date()): string {
  return formatLocalDate(d);
}

export function nowISO(): string {
  return new Date().toISOString();
}

export function todayISO(): string {
  return formatLocalDate(new Date());
}

export function toPaise(rupees: number): number {
  return Math.round(Number(rupees || 0) * 100);
}

export function fromPaise(paise: number): number {
  return Math.round(Number(paise || 0)) / 100;
}

export function calcRoundUpPaise(amount: number): number {
  const paise = toPaise(Math.abs(Number(amount) || 0));
  if (paise <= 0) return 0;
  const remainder = paise % 1000; // ₹10 = 1000 paise
  return remainder === 0 ? 0 : 1000 - remainder;
}

export function calcEligibleRoundUpPaise(amount: number): number {
  const paise = toPaise(Math.abs(Number(amount) || 0));
  // Skip micro/test transactions below ₹10 so a ₹1 payment doesn't trigger a ₹9 (900%) round-up
  if (paise < 1000) return 0;
  return calcRoundUpPaise(amount);
}

/**
 * Computes a subtle, spend-proportional daily stealth savings range (in ₹).
 * Stays ₹0 below ₹25 spent today, scales gently (~1%–2.5% of spend), and caps at ₹30.
 */
export function calcStealthRange(spentRupees: number): { min: number; max: number } {
  if (!Number.isFinite(spentRupees) || spentRupees < 25) return { min: 0, max: 0 };
  const min = Math.min(15, Math.max(1, Math.floor(spentRupees * 0.01)));
  const max = Math.min(30, Math.max(min, Math.round(spentRupees * 0.025)));
  return { min, max };
}

export function splitPaiseEqually(totalRupees: number, count: number): number[] {
  if (count <= 0) return [];
  const totalPaise = toPaise(totalRupees);
  const base = Math.floor(totalPaise / count);
  let remainder = totalPaise % count;

  const result: number[] = [];
  for (let i = 0; i < count; i++) {
    const sharePaise = base + (remainder > 0 ? 1 : 0);
    if (remainder > 0) remainder--;
    result.push(fromPaise(sharePaise));
  }
  return result;
}
