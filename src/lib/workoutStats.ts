import { toLocalDateStr, type DBWorkout, type WorkoutType } from './db';

export interface WorkoutTemplateExercise {
  name: string;
  sets: string;
  restSec: number;
}

export interface WorkoutTemplate {
  id: string;
  name: string;
  type: WorkoutType;
  durationMin: number;
  intensity: 'light' | 'moderate' | 'intense';
  focus: string;
  exercises: WorkoutTemplateExercise[];
}

export const WORKOUT_TEMPLATES: WorkoutTemplate[] = [
  {
    id: 'push',
    name: 'Push Day',
    type: 'gym',
    durationMin: 45,
    intensity: 'intense',
    focus: 'Chest, Shoulders & Triceps',
    exercises: [
      { name: 'Bench / Push-Ups', sets: '3 × 10–12', restSec: 90 },
      { name: 'Overhead Press', sets: '3 × 10', restSec: 90 },
      { name: 'Incline Dumbbell Press', sets: '3 × 12', restSec: 60 },
      { name: 'Lateral Raises', sets: '3 × 15', restSec: 45 },
      { name: 'Tricep Dips / Pushdown', sets: '3 × 12', restSec: 60 },
    ],
  },
  {
    id: 'pull',
    name: 'Pull Day',
    type: 'gym',
    durationMin: 45,
    intensity: 'intense',
    focus: 'Back & Biceps',
    exercises: [
      { name: 'Pull-Ups / Lat Pulldown', sets: '3 × 8–12', restSec: 90 },
      { name: 'Seated / Bent Row', sets: '3 × 10', restSec: 90 },
      { name: 'Face Pulls', sets: '3 × 15', restSec: 60 },
      { name: 'Bicep Curls', sets: '3 × 12', restSec: 60 },
      { name: 'Hammer Curls', sets: '2 × 12', restSec: 45 },
    ],
  },
  {
    id: 'legs',
    name: 'Leg Day',
    type: 'gym',
    durationMin: 50,
    intensity: 'intense',
    focus: 'Quads, Hamstrings & Glutes',
    exercises: [
      { name: 'Squats', sets: '4 × 8–10', restSec: 120 },
      { name: 'Romanian Deadlift', sets: '3 × 10', restSec: 90 },
      { name: 'Walking Lunges', sets: '3 × 12/leg', restSec: 60 },
      { name: 'Leg Curl / Glute Bridge', sets: '3 × 12', restSec: 60 },
      { name: 'Calf Raises', sets: '3 × 15', restSec: 45 },
    ],
  },
  {
    id: 'hiit',
    name: 'Full Body HIIT',
    type: 'hiit',
    durationMin: 20,
    intensity: 'intense',
    focus: 'Cardio & Conditioning',
    exercises: [
      { name: 'Jumping Jacks', sets: '40s work', restSec: 20 },
      { name: 'Mountain Climbers', sets: '40s work', restSec: 20 },
      { name: 'Bodyweight Squats', sets: '40s work', restSec: 20 },
      { name: 'Burpees', sets: '30s work', restSec: 30 },
      { name: 'High Knees', sets: '40s work', restSec: 20 },
    ],
  },
  {
    id: 'core',
    name: 'Core 15m',
    type: 'stretching',
    durationMin: 15,
    intensity: 'moderate',
    focus: 'Abs & Stability',
    exercises: [
      { name: 'Forearm Plank', sets: '3 × 45s', restSec: 30 },
      { name: 'Dead Bug', sets: '3 × 10/side', restSec: 30 },
      { name: 'Russian Twists', sets: '3 × 16', restSec: 30 },
      { name: 'Leg Raises', sets: '3 × 12', restSec: 45 },
    ],
  },
  {
    id: 'stretch',
    name: 'Mobility Flow',
    type: 'yoga',
    durationMin: 20,
    intensity: 'light',
    focus: 'Recovery & Flexibility',
    exercises: [
      { name: 'Cat-Cow', sets: '60s slow', restSec: 15 },
      { name: 'World’s Greatest Stretch', sets: '5/side', restSec: 15 },
      { name: 'Downward Dog', sets: '2 × 45s', restSec: 15 },
      { name: 'Child’s Pose', sets: '60s relax', restSec: 0 },
    ],
  },
];

const MET_BASE: Record<WorkoutType, number> = {
  walking: 3.8,
  running: 9.2,
  gym: 6.2,
  cycling: 7.5,
  yoga: 3.0,
  sports: 8.0,
  hiit: 10.5,
  stretching: 2.5,
};

const INTENSITY_MULT: Record<'light' | 'moderate' | 'intense', number> = {
  light: 0.85,
  moderate: 1.0,
  intense: 1.25,
};

export function estimateWorkoutCalories(
  type: WorkoutType,
  durationMin: number,
  intensity: 'light' | 'moderate' | 'intense',
  weightKg: number = 68
): number {
  const safeMin = Math.max(0, Number(durationMin) || 0);
  const safeKg = Math.max(30, Math.min(200, Number(weightKg) || 68));
  const met = (MET_BASE[type] || 5) * (INTENSITY_MULT[intensity] || 1);
  // Standard kcal formula: MET * 3.5 * kg / 200 * minutes
  return Math.round(((met * 3.5 * safeKg) / 200) * safeMin);
}

export interface WeekDot {
  date: string;
  label: string;
  done: boolean;
  isToday: boolean;
  minutes: number;
}

export interface WeeklyWorkoutStats {
  doneDays: number;
  targetDays: number;
  pct: number;
  totalMin: number;
  totalCalories: number;
  todayMin: number;
  todayCalories: number;
  streakDays: number;
  weekDots: WeekDot[];
}

function addDaysISO(baseIso: string, delta: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + delta);
  return toLocalDateStr(dt);
}

export function computeWeeklyWorkoutStats(
  workouts: DBWorkout[],
  targetDaysPerWeek: number = 4,
  todayIso: string = toLocalDateStr(new Date())
): WeeklyWorkoutStats {
  const safeTarget = Math.max(1, Math.min(7, Math.round(targetDaysPerWeek || 4)));
  const byDate = new Map<string, { min: number; cal: number; level: number }>();

  for (const w of workouts) {
    if (!w.date) continue;
    const prev = byDate.get(w.date) || { min: 0, cal: 0, level: 0 };
    const lvl = w.intensity === 'intense' ? 3 : w.intensity === 'moderate' ? 2 : 1;
    byDate.set(w.date, {
      min: prev.min + Math.max(0, w.durationMin || 0),
      cal: prev.cal + Math.max(0, w.caloriesEst || 0),
      level: Math.max(prev.level, lvl),
    });
  }

  // Monday-based current week
  const [ty, tm, td] = todayIso.split('-').map(Number);
  const todayObj = new Date(ty, (tm || 1) - 1, td || 1);
  const dow = todayObj.getDay(); // 0=Sun..6=Sat
  const daysSinceMon = dow === 0 ? 6 : dow - 1;
  const labels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

  let doneDays = 0;
  let totalMin = 0;
  let totalCalories = 0;
  const weekDots: WeekDot[] = [];

  for (let i = 0; i < 7; i++) {
    const iso = addDaysISO(todayIso, i - daysSinceMon);
    const rec = byDate.get(iso);
    const done = Boolean(rec && rec.min > 0);
    if (done) {
      doneDays += 1;
      totalMin += rec!.min;
      totalCalories += rec!.cal;
    }
    weekDots.push({
      date: iso,
      label: labels[i],
      done,
      isToday: iso === todayIso,
      minutes: rec?.min || 0,
    });
  }

  // Streak: consecutive workout days ending today (or yesterday if today not logged yet)
  let streakDays = 0;
  let cursor = byDate.has(todayIso) ? todayIso : addDaysISO(todayIso, -1);
  while (byDate.has(cursor) && (byDate.get(cursor)?.min || 0) > 0) {
    streakDays += 1;
    cursor = addDaysISO(cursor, -1);
    if (streakDays > 365) break;
  }

  const todayRec = byDate.get(todayIso);
  return {
    doneDays,
    targetDays: safeTarget,
    pct: Math.min(100, Math.round((doneDays / safeTarget) * 100)),
    totalMin,
    totalCalories,
    todayMin: todayRec?.min || 0,
    todayCalories: todayRec?.cal || 0,
    streakDays,
    weekDots,
  };
}

export interface HeatmapCell {
  date: string;
  level: 0 | 1 | 2 | 3;
  minutes: number;
}

export function buildWorkoutHeatmap(
  workouts: DBWorkout[],
  days: number = 70,
  todayIso: string = toLocalDateStr(new Date())
): HeatmapCell[] {
  const byDate = new Map<string, { min: number; level: number }>();
  for (const w of workouts) {
    if (!w.date) continue;
    const prev = byDate.get(w.date) || { min: 0, level: 0 };
    const lvl = w.intensity === 'intense' ? 3 : w.intensity === 'moderate' ? 2 : 1;
    byDate.set(w.date, {
      min: prev.min + Math.max(0, w.durationMin || 0),
      level: Math.max(prev.level, lvl),
    });
  }

  const cells: HeatmapCell[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const iso = addDaysISO(todayIso, -i);
    const rec = byDate.get(iso);
    const level = rec ? (Math.min(3, Math.max(1, rec.level)) as 1 | 2 | 3) : 0;
    cells.push({
      date: iso,
      level,
      minutes: rec?.min || 0,
    });
  }
  return cells;
}
