import { toLocalDateStr, type DBWorkout, type WorkoutType } from './db';

export type MuscleGroupId = 'chest' | 'shoulders' | 'arms' | 'core' | 'back' | 'glutes' | 'legs';

export interface MuscleGroupMeta {
  id: MuscleGroupId;
  label: string;
  view: 'front' | 'back' | 'both';
  recommendedExercises: Array<{ name: string; sets: string; restSec: number }>;
  defaultTemplateId: string;
}

export const MUSCLE_GROUPS: MuscleGroupMeta[] = [
  {
    id: 'chest',
    label: 'Chest',
    view: 'front',
    defaultTemplateId: 'push',
    recommendedExercises: [
      { name: 'Push-Ups', sets: '3 × 15', restSec: 60 },
      { name: 'Incline Press', sets: '3 × 10', restSec: 90 },
      { name: 'Chest Fly', sets: '3 × 12', restSec: 60 },
    ],
  },
  {
    id: 'shoulders',
    label: 'Shoulders',
    view: 'both',
    defaultTemplateId: 'push',
    recommendedExercises: [
      { name: 'Overhead Press', sets: '3 × 10', restSec: 90 },
      { name: 'Lateral Raises', sets: '3 × 15', restSec: 45 },
      { name: 'Rear Delt Fly', sets: '3 × 15', restSec: 45 },
    ],
  },
  {
    id: 'arms',
    label: 'Arms',
    view: 'both',
    defaultTemplateId: 'pull',
    recommendedExercises: [
      { name: 'Bicep Curls', sets: '3 × 12', restSec: 60 },
      { name: 'Tricep Dips', sets: '3 × 12', restSec: 60 },
      { name: 'Hammer Curls', sets: '2 × 12', restSec: 45 },
    ],
  },
  {
    id: 'core',
    label: 'Core',
    view: 'front',
    defaultTemplateId: 'core',
    recommendedExercises: [
      { name: 'Forearm Plank', sets: '3 × 45s', restSec: 30 },
      { name: 'Dead Bug', sets: '3 × 10/side', restSec: 30 },
      { name: 'Leg Raises', sets: '3 × 12', restSec: 45 },
    ],
  },
  {
    id: 'back',
    label: 'Back',
    view: 'back',
    defaultTemplateId: 'pull',
    recommendedExercises: [
      { name: 'Pull-Ups / Pulldown', sets: '3 × 10', restSec: 90 },
      { name: 'Bent / Seated Row', sets: '3 × 10', restSec: 90 },
      { name: 'Face Pulls', sets: '3 × 15', restSec: 60 },
    ],
  },
  {
    id: 'glutes',
    label: 'Glutes',
    view: 'back',
    defaultTemplateId: 'legs',
    recommendedExercises: [
      { name: 'Romanian Deadlift', sets: '3 × 10', restSec: 90 },
      { name: 'Glute Bridge', sets: '3 × 15', restSec: 60 },
      { name: 'Step-Ups', sets: '3 × 10/leg', restSec: 60 },
    ],
  },
  {
    id: 'legs',
    label: 'Legs',
    view: 'both',
    defaultTemplateId: 'legs',
    recommendedExercises: [
      { name: 'Squats', sets: '4 × 10', restSec: 120 },
      { name: 'Walking Lunges', sets: '3 × 12/leg', restSec: 60 },
      { name: 'Calf Raises', sets: '3 × 15', restSec: 45 },
    ],
  },
];

export type ExerciseDemoKind =
  | 'pushup'
  | 'press'
  | 'pull'
  | 'row'
  | 'squat'
  | 'hinge'
  | 'lunge'
  | 'curl'
  | 'raise'
  | 'plank'
  | 'core'
  | 'jump'
  | 'calf'
  | 'stretch';

export interface WorkoutTemplateExercise {
  name: string;
  sets: string;
  setCount: number;
  workSec: number;
  restSec: number;
  demoKind: ExerciseDemoKind;
  formCues: [string, string, string];
  videoQuery: string;
}

export interface WorkoutTemplate {
  id: string;
  name: string;
  type: WorkoutType;
  durationMin: number;
  intensity: 'light' | 'moderate' | 'intense';
  focus: string;
  muscles: MuscleGroupId[];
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
    muscles: ['chest', 'shoulders', 'arms'],
    exercises: [
      {
        name: 'Bench / Push-Ups',
        sets: '3 × 10–12',
        setCount: 3,
        workSec: 45,
        restSec: 90,
        demoKind: 'pushup',
        formCues: ['Brace core & keep body straight', 'Elbows tucked at 45° angle', 'Lower controlled, press explosively'],
        videoQuery: 'bench press push up proper form tutorial',
      },
      {
        name: 'Overhead Press',
        sets: '3 × 10',
        setCount: 3,
        workSec: 45,
        restSec: 90,
        demoKind: 'press',
        formCues: ['Squeeze glutes & avoid arching back', 'Press bar straight over mid-foot', 'Full lockout at top, slow lower'],
        videoQuery: 'overhead dumbbell shoulder press proper form',
      },
      {
        name: 'Incline Dumbbell Press',
        sets: '3 × 12',
        setCount: 3,
        workSec: 45,
        restSec: 60,
        demoKind: 'press',
        formCues: ['Pin shoulder blades to bench', 'Lower dumbbells to upper chest', 'Drive up without clanging weights'],
        videoQuery: 'incline dumbbell press proper form tutorial',
      },
      {
        name: 'Lateral Raises',
        sets: '3 × 15',
        setCount: 3,
        workSec: 40,
        restSec: 45,
        demoKind: 'raise',
        formCues: ['Soft bend in both elbows', 'Raise arms to shoulder height only', 'Control the descent for 2 seconds'],
        videoQuery: 'dumbbell lateral raise proper form tutorial',
      },
      {
        name: 'Tricep Dips / Pushdown',
        sets: '3 × 12',
        setCount: 3,
        workSec: 40,
        restSec: 60,
        demoKind: 'pushup',
        formCues: ['Keep elbows pinned close to ribs', 'Avoid shrugging your shoulders', 'Full squeeze at lockout'],
        videoQuery: 'tricep pushdown dips proper form tutorial',
      },
    ],
  },
  {
    id: 'pull',
    name: 'Pull Day',
    type: 'gym',
    durationMin: 45,
    intensity: 'intense',
    focus: 'Back & Biceps',
    muscles: ['back', 'arms', 'shoulders'],
    exercises: [
      {
        name: 'Pull-Ups / Lat Pulldown',
        sets: '3 × 8–12',
        setCount: 3,
        workSec: 45,
        restSec: 90,
        demoKind: 'pull',
        formCues: ['Start by depressing shoulders down', 'Pull chest toward bar / handle', 'Control stretch all the way up'],
        videoQuery: 'lat pulldown pull up proper form tutorial',
      },
      {
        name: 'Seated / Bent Row',
        sets: '3 × 10',
        setCount: 3,
        workSec: 45,
        restSec: 90,
        demoKind: 'row',
        formCues: ['Keep flat neutral spine', 'Drive elbows back past ribs', 'Pause 1 second squeezing shoulder blades'],
        videoQuery: 'seated cable row bent over row proper form',
      },
      {
        name: 'Face Pulls',
        sets: '3 × 15',
        setCount: 3,
        workSec: 40,
        restSec: 60,
        demoKind: 'row',
        formCues: ['Pull rope toward forehead height', 'Externally rotate thumbs behind ears', 'Keep torso completely still'],
        videoQuery: 'cable face pulls proper form tutorial',
      },
      {
        name: 'Bicep Curls',
        sets: '3 × 12',
        setCount: 3,
        workSec: 40,
        restSec: 60,
        demoKind: 'curl',
        formCues: ['Pin elbows strictly at your sides', 'Zero swinging or lower-back heave', 'Squeeze top, lower slowly'],
        videoQuery: 'dumbbell bicep curl proper form tutorial',
      },
      {
        name: 'Hammer Curls',
        sets: '2 × 12',
        setCount: 2,
        workSec: 40,
        restSec: 45,
        demoKind: 'curl',
        formCues: ['Keep palms facing each other', 'Move only from the elbow joint', 'Stop just before shoulders'],
        videoQuery: 'hammer curls proper form tutorial',
      },
    ],
  },
  {
    id: 'legs',
    name: 'Leg Day',
    type: 'gym',
    durationMin: 50,
    intensity: 'intense',
    focus: 'Quads, Hamstrings & Glutes',
    muscles: ['legs', 'glutes', 'core'],
    exercises: [
      {
        name: 'Squats',
        sets: '4 × 8–10',
        setCount: 4,
        workSec: 50,
        restSec: 120,
        demoKind: 'squat',
        formCues: ['Keep chest proud & heels grounded', 'Knees track in line with toes', 'Break parallel if mobility allows'],
        videoQuery: 'barbell goblet squat proper form tutorial',
      },
      {
        name: 'Romanian Deadlift',
        sets: '3 × 10',
        setCount: 3,
        workSec: 45,
        restSec: 90,
        demoKind: 'hinge',
        formCues: ['Push hips straight back first', 'Slide weight tightly along thighs', 'Keep spine rigid, stop at hamstring stretch'],
        videoQuery: 'romanian deadlift rdl proper form tutorial',
      },
      {
        name: 'Walking Lunges',
        sets: '3 × 12/leg',
        setCount: 3,
        workSec: 50,
        restSec: 60,
        demoKind: 'lunge',
        formCues: ['Keep torso tall & core braced', 'Front shin nearly vertical at bottom', 'Drive through whole front foot'],
        videoQuery: 'walking lunges proper form tutorial',
      },
      {
        name: 'Leg Curl / Glute Bridge',
        sets: '3 × 12',
        setCount: 3,
        workSec: 40,
        restSec: 60,
        demoKind: 'hinge',
        formCues: ['Drive hips up squeezing glutes hard', 'Avoid hyperextending lower back', 'Hold 1s at peak contraction'],
        videoQuery: 'glute bridge hamstring curl proper form',
      },
      {
        name: 'Calf Raises',
        sets: '3 × 15',
        setCount: 3,
        workSec: 35,
        restSec: 45,
        demoKind: 'calf',
        formCues: ['Full deep stretch at the bottom', 'Pause 1s high on balls of feet', 'Zero bouncing for clean tension'],
        videoQuery: 'standing calf raise proper form tutorial',
      },
    ],
  },
  {
    id: 'hiit',
    name: 'Full Body HIIT',
    type: 'hiit',
    durationMin: 20,
    intensity: 'intense',
    focus: 'Cardio & Conditioning',
    muscles: ['legs', 'core', 'shoulders', 'glutes'],
    exercises: [
      {
        name: 'Jumping Jacks',
        sets: '3 × 40s',
        setCount: 3,
        workSec: 40,
        restSec: 20,
        demoKind: 'jump',
        formCues: ['Land softly on balls of feet', 'Full arm sweep overhead', 'Keep steady breathing rhythm'],
        videoQuery: 'jumping jacks proper form tutorial',
      },
      {
        name: 'Mountain Climbers',
        sets: '3 × 40s',
        setCount: 3,
        workSec: 40,
        restSec: 20,
        demoKind: 'plank',
        formCues: ['Hands stacked directly under shoulders', 'Keep hips level — avoid bouncing up', 'Drive knees fast toward chest'],
        videoQuery: 'mountain climbers proper form tutorial',
      },
      {
        name: 'Bodyweight Squats',
        sets: '3 × 40s',
        setCount: 3,
        workSec: 40,
        restSec: 20,
        demoKind: 'squat',
        formCues: ['Hips sit back and down evenly', 'Keep knees pushed slightly outward', 'Stand tall & squeeze glutes'],
        videoQuery: 'bodyweight squat proper form tutorial',
      },
      {
        name: 'Burpees',
        sets: '3 × 30s',
        setCount: 3,
        workSec: 30,
        restSec: 30,
        demoKind: 'jump',
        formCues: ['Brace core when kicking legs back', 'Land feet flat before jumping', 'Prioritize clean pace over sloppiness'],
        videoQuery: 'burpees proper form tutorial',
      },
      {
        name: 'High Knees',
        sets: '3 × 40s',
        setCount: 3,
        workSec: 40,
        restSec: 20,
        demoKind: 'jump',
        formCues: ['Pump arms opposite your knees', 'Bring knees up to hip height', 'Stay tall, lean slightly forward'],
        videoQuery: 'high knees exercise proper form tutorial',
      },
    ],
  },
  {
    id: 'core',
    name: 'Core 15m',
    type: 'stretching',
    durationMin: 15,
    intensity: 'moderate',
    focus: 'Abs & Stability',
    muscles: ['core'],
    exercises: [
      {
        name: 'Forearm Plank',
        sets: '3 × 45s',
        setCount: 3,
        workSec: 45,
        restSec: 30,
        demoKind: 'plank',
        formCues: ['Tuck tailbone & squeeze glutes', 'Elbows directly under shoulders', 'Breathe steadily through nose'],
        videoQuery: 'forearm plank proper form tutorial',
      },
      {
        name: 'Dead Bug',
        sets: '3 × 10/side',
        setCount: 3,
        workSec: 40,
        restSec: 30,
        demoKind: 'core',
        formCues: ['Press lower back flat into floor', 'Extend opposite arm & leg slowly', 'Exhale as limbs reach out'],
        videoQuery: 'dead bug exercise proper form tutorial',
      },
      {
        name: 'Russian Twists',
        sets: '3 × 16',
        setCount: 3,
        workSec: 40,
        restSec: 30,
        demoKind: 'core',
        formCues: ['Rotate from ribs, not just hands', 'Keep chest lifted & neck relaxed', 'Move slowly with control'],
        videoQuery: 'russian twists proper form tutorial',
      },
      {
        name: 'Leg Raises',
        sets: '3 × 12',
        setCount: 3,
        workSec: 40,
        restSec: 45,
        demoKind: 'core',
        formCues: ['Glue lower back to the mat', 'Lower legs only as far as control holds', 'Zero momentum on the lift'],
        videoQuery: 'lying leg raises proper form tutorial',
      },
    ],
  },
  {
    id: 'stretch',
    name: 'Mobility Flow',
    type: 'yoga',
    durationMin: 20,
    intensity: 'light',
    focus: 'Recovery & Flexibility',
    muscles: ['back', 'glutes', 'legs', 'shoulders'],
    exercises: [
      {
        name: 'Cat-Cow',
        sets: '2 × 60s',
        setCount: 2,
        workSec: 60,
        restSec: 15,
        demoKind: 'stretch',
        formCues: ['Inhale as belly drops gently', 'Exhale rounding upper back high', 'Sync every rep with slow breath'],
        videoQuery: 'cat cow stretch proper form tutorial',
      },
      {
        name: 'World’s Greatest Stretch',
        sets: '2 × 5/side',
        setCount: 2,
        workSec: 50,
        restSec: 15,
        demoKind: 'lunge',
        formCues: ['Long lunge with back knee elevated', 'Open chest toward front knee', 'Exhale deeper into each twist'],
        videoQuery: 'worlds greatest stretch proper form',
      },
      {
        name: 'Downward Dog',
        sets: '2 × 45s',
        setCount: 2,
        workSec: 45,
        restSec: 15,
        demoKind: 'stretch',
        formCues: ['Push floor away lengthening spine', 'Pedal heels lightly to open calves', 'Relax neck between upper arms'],
        videoQuery: 'downward facing dog proper form',
      },
      {
        name: 'Child’s Pose',
        sets: '1 × 60s',
        setCount: 1,
        workSec: 60,
        restSec: 0,
        demoKind: 'stretch',
        formCues: ['Sit hips comfortably back to heels', 'Walk fingertips forward gently', 'Slow deep belly breaths'],
        videoQuery: 'childs pose stretch proper form',
      },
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

function daysBetweenISO(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const a = new Date(fy, (fm || 1) - 1, fd || 1).getTime();
  const b = new Date(ty, (tm || 1) - 1, td || 1).getTime();
  return Math.round((b - a) / 86_400_000);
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

  const [ty, tm, td] = todayIso.split('-').map(Number);
  const todayObj = new Date(ty, (tm || 1) - 1, td || 1);
  const dow = todayObj.getDay();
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
  calories: number;
  titles: string[];
}

export function buildWorkoutHeatmap(
  workouts: DBWorkout[],
  days: number = 70,
  todayIso: string = toLocalDateStr(new Date())
): HeatmapCell[] {
  const byDate = new Map<string, { min: number; cal: number; level: number; titles: string[] }>();
  for (const w of workouts) {
    if (!w.date) continue;
    const prev = byDate.get(w.date) || { min: 0, cal: 0, level: 0, titles: [] };
    const lvl = w.intensity === 'intense' ? 3 : w.intensity === 'moderate' ? 2 : 1;
    prev.titles.push(w.title);
    byDate.set(w.date, {
      min: prev.min + Math.max(0, w.durationMin || 0),
      cal: prev.cal + Math.max(0, w.caloriesEst || 0),
      level: Math.max(prev.level, lvl),
      titles: prev.titles,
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
      calories: rec?.cal || 0,
      titles: rec?.titles || [],
    });
  }
  return cells;
}

export interface MuscleRecoveryStatus {
  id: MuscleGroupId;
  recoveryPct: number; // 0..100
  status: 'fresh' | 'recovering' | 'fatigued';
  daysAgo: number | null;
}

function inferMusclesFromWorkout(w: DBWorkout): MuscleGroupId[] {
  const title = (w.title || '').toLowerCase();
  if (title.includes('push') || title.includes('chest')) return ['chest', 'shoulders', 'arms'];
  if (title.includes('pull') || title.includes('back') || title.includes('bicep')) return ['back', 'arms', 'shoulders'];
  if (title.includes('leg') || title.includes('squat') || title.includes('lower')) return ['legs', 'glutes', 'core'];
  if (title.includes('arm') || title.includes('shoulder')) return ['arms', 'shoulders'];
  if (title.includes('core') || title.includes('ab')) return ['core'];
  if (title.includes('upper')) return ['chest', 'back', 'shoulders', 'arms'];

  switch (w.type) {
    case 'running':
    case 'cycling':
    case 'walking':
      return ['legs', 'glutes'];
    case 'hiit':
    case 'sports':
      return ['legs', 'glutes', 'core', 'shoulders'];
    case 'yoga':
    case 'stretching':
      return ['back', 'core'];
    case 'gym':
    default:
      return ['chest', 'back', 'arms'];
  }
}

export function computeMuscleRecovery(
  workouts: DBWorkout[],
  todayIso: string = toLocalDateStr(new Date())
): Record<MuscleGroupId, MuscleRecoveryStatus> {
  const lastTrained = new Map<MuscleGroupId, string>();

  for (const w of workouts) {
    if (!w.date) continue;
    const muscles = inferMusclesFromWorkout(w);
    for (const m of muscles) {
      const prev = lastTrained.get(m);
      if (!prev || w.date > prev) lastTrained.set(m, w.date);
    }
  }

  const out = {} as Record<MuscleGroupId, MuscleRecoveryStatus>;
  for (const meta of MUSCLE_GROUPS) {
    const dt = lastTrained.get(meta.id);
    if (!dt) {
      out[meta.id] = { id: meta.id, recoveryPct: 100, status: 'fresh', daysAgo: null };
      continue;
    }
    const days = Math.max(0, daysBetweenISO(dt, todayIso));
    if (days === 0) {
      out[meta.id] = { id: meta.id, recoveryPct: 20, status: 'fatigued', daysAgo: 0 };
    } else if (days === 1) {
      out[meta.id] = { id: meta.id, recoveryPct: 58, status: 'recovering', daysAgo: 1 };
    } else if (days === 2) {
      out[meta.id] = { id: meta.id, recoveryPct: 82, status: 'recovering', daysAgo: 2 };
    } else {
      out[meta.id] = { id: meta.id, recoveryPct: 100, status: 'fresh', daysAgo: days };
    }
  }
  return out;
}

const RANK_TIERS = [
  { name: 'Starter', minMin: 0 },
  { name: 'Mover', minMin: 120 },
  { name: 'Regular', minMin: 360 },
  { name: 'Athlete', minMin: 900 },
  { name: 'Iron', minMin: 1800 },
  { name: 'Titan', minMin: 3600 },
  { name: 'Legend', minMin: 7200 },
];

export interface WorkoutRankInfo {
  name: string;
  nextName: string | null;
  totalMinutes: number;
  progressPct: number;
  minutesToNext: number;
}

export function computeWorkoutRank(workouts: DBWorkout[]): WorkoutRankInfo {
  const totalMinutes = workouts.reduce((s, w) => s + Math.max(0, w.durationMin || 0), 0);
  let idx = 0;
  for (let i = 0; i < RANK_TIERS.length; i++) {
    if (totalMinutes >= RANK_TIERS[i].minMin) idx = i;
  }
  const cur = RANK_TIERS[idx];
  const next = RANK_TIERS[idx + 1] || null;
  if (!next) {
    return { name: cur.name, nextName: null, totalMinutes, progressPct: 100, minutesToNext: 0 };
  }
  const span = Math.max(1, next.minMin - cur.minMin);
  return {
    name: cur.name,
    nextName: next.name,
    totalMinutes,
    progressPct: Math.min(100, Math.round(((totalMinutes - cur.minMin) / span) * 100)),
    minutesToNext: Math.max(0, next.minMin - totalMinutes),
  };
}

export interface PersonalRecords {
  longestMin: number;
  maxCalories: number;
  bestStreak: number;
  totalSessions: number;
  totalHours: number;
}

export function computePersonalRecords(workouts: DBWorkout[]): PersonalRecords {
  let longestMin = 0;
  let maxCalories = 0;
  let totalMin = 0;
  const dateSet = new Set<string>();

  for (const w of workouts) {
    if (w.durationMin > longestMin) longestMin = w.durationMin;
    if (w.caloriesEst > maxCalories) maxCalories = w.caloriesEst;
    totalMin += Math.max(0, w.durationMin || 0);
    if (w.date) dateSet.add(w.date);
  }

  const dates = Array.from(dateSet).sort();
  let bestStreak = 0;
  let run = 0;
  for (let i = 0; i < dates.length; i++) {
    if (i === 0 || daysBetweenISO(dates[i - 1], dates[i]) === 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > bestStreak) bestStreak = run;
  }

  return {
    longestMin,
    maxCalories,
    bestStreak,
    totalSessions: workouts.length,
    totalHours: Math.round((totalMin / 60) * 10) / 10,
  };
}
