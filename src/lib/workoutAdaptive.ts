import type { ExerciseDemoKind, MuscleGroupId, MuscleRecoveryStatus, WorkoutTemplate, WorkoutTemplateExercise } from './workoutStats';

export type SetEffort = 'easy' | 'good' | 'hard';

export interface ExerciseSetLog {
  exerciseName: string;
  weightKg: number;
  reps: number;
  effort: SetEffort;
  date: string;
  ts: number;
}

export interface CustomExerciseItem {
  id: string;
  name: string;
  muscle: MuscleGroupId;
  setCount: number;
  targetReps: number;
  workSec: number;
  restSec: number;
  demoKind: ExerciseDemoKind;
  createdAt: string;
}

export interface OverloadSuggestion {
  lastWeightKg: number | null;
  lastReps: number | null;
  nextWeightKg: number;
  nextReps: number;
  deltaLabel: string; // e.g. "+2.5 kg", "+1 rep", "Hold weight"
  estimated1Rm: number;
  best1Rm: number;
}

const HISTORY_KEY = 'heypal_exercise_history_v1';
const CUSTOM_EX_KEY = 'heypal_custom_exercises_v1';
const PLAN_OVERRIDES_KEY = 'heypal_plan_overrides_v1';
const CUSTOM_PLANS_KEY = 'heypal_custom_plans_v1';
const EXERCISE_PRS_KEY = 'heypal_exercise_prs_v1';
const MAX_HISTORY_PER_EX = 30;

function safeKey(name: string): string {
  return (name || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function estimate1Rm(weightKg: number, reps: number): number {
  const w = Math.max(0, Number(weightKg) || 0);
  const r = Math.max(1, Math.min(30, Number(reps) || 1));
  if (w === 0) return 0;
  if (r === 1) return Math.round(w * 10) / 10;
  // Epley formula
  return Math.round(w * (1 + r / 30) * 10) / 10;
}

function isCompoundLower(name: string): boolean {
  return /\b(squats?|deadlifts?|rdls?|leg\s+press|lunges?|hip\s+thrusts?|rows?|bench)\b/i.test(name);
}

/**
 * Computes progressive overload recommendation directly from an exercise's logged sets.
 */
export function computeProgressiveOverload(
  exerciseName: string,
  logs: ExerciseSetLog[],
  defaultWeightKg: number = 20,
  defaultReps: number = 10
): OverloadSuggestion {
  const relevant = logs
    .filter((l) => safeKey(l.exerciseName) === safeKey(exerciseName))
    .sort((a, b) => b.ts - a.ts);

  if (relevant.length === 0) {
    return {
      lastWeightKg: null,
      lastReps: null,
      nextWeightKg: defaultWeightKg,
      nextReps: defaultReps,
      deltaLabel: 'First session — set baseline',
      estimated1Rm: 0,
      best1Rm: 0,
    };
  }

  const latest = relevant[0];
  const prev = relevant[1];
  const best1Rm = relevant.reduce((mx, l) => Math.max(mx, estimate1Rm(l.weightKg, l.reps)), 0);
  const latest1Rm = estimate1Rm(latest.weightKg, latest.reps);
  const stepKg = isCompoundLower(exerciseName) ? 5 : 2.5;

  let nextWeightKg = latest.weightKg;
  let nextReps = latest.reps;
  let deltaLabel = 'Match last session';

  if (latest.effort === 'easy') {
    if (latest.weightKg > 0) {
      nextWeightKg = Math.round((latest.weightKg + stepKg) * 2) / 2;
      deltaLabel = `+${stepKg} kg (felt easy)`;
    } else {
      nextReps = latest.reps + 2;
      deltaLabel = '+2 reps (felt easy)';
    }
  } else if (latest.effort === 'good') {
    if (latest.reps >= 12 && latest.weightKg > 0) {
      nextWeightKg = Math.round((latest.weightKg + stepKg) * 2) / 2;
      nextReps = 10;
      deltaLabel = `+${stepKg} kg · reset to 10`;
    } else {
      nextReps = latest.reps + 1;
      deltaLabel = '+1 rep overload';
    }
  } else if (latest.effort === 'hard') {
    if (prev && prev.effort === 'hard' && latest.weightKg >= stepKg * 2) {
      nextWeightKg = Math.round((latest.weightKg - stepKg) * 2) / 2;
      deltaLabel = `-${stepKg} kg light deload`;
    } else {
      deltaLabel = 'Hold weight & master form';
    }
  }

  return {
    lastWeightKg: latest.weightKg,
    lastReps: latest.reps,
    nextWeightKg,
    nextReps,
    deltaLabel,
    estimated1Rm: latest1Rm,
    best1Rm,
  };
}

export function inferDemoKindFromMuscle(name: string, muscle: MuscleGroupId): ExerciseDemoKind {
  const lower = (name || '').toLowerCase();
  if (/squat/.test(lower)) return 'squat';
  if (/deadlift|rdl|hinge|bridge/.test(lower)) return 'hinge';
  if (/lunge|split/.test(lower)) return 'lunge';
  if (/curl/.test(lower)) return 'curl';
  if (/raise|fly/.test(lower)) return 'raise';
  if (/pull\s*up|pulldown|chin/.test(lower)) return 'pull';
  if (/row/.test(lower)) return 'row';
  if (/push\s*up|dip/.test(lower)) return 'pushup';
  if (/press/.test(lower)) return 'press';
  if (/plank|climber/.test(lower)) return 'plank';
  if (/calf/.test(lower)) return 'calf';
  if (/jump|burpee|high\s+knee/.test(lower)) return 'jump';
  if (/stretch|yoga|pose/.test(lower)) return 'stretch';

  switch (muscle) {
    case 'chest': return 'pushup';
    case 'shoulders': return 'press';
    case 'back': return 'row';
    case 'arms': return 'curl';
    case 'core': return 'core';
    case 'glutes': return 'hinge';
    case 'legs':
    default:
      return 'squat';
  }
}

export function toTemplateExercise(item: CustomExerciseItem): WorkoutTemplateExercise {
  return {
    name: item.name,
    sets: `${item.setCount} × ${item.targetReps}`,
    setCount: item.setCount,
    workSec: item.workSec,
    restSec: item.restSec,
    demoKind: item.demoKind,
    formCues: [
      'Move smoothly with full control',
      'Keep your core braced and spine neutral',
      'Stop if form breaks — quality over ego weight',
    ],
    videoQuery: `${item.name} proper form tutorial`,
  };
}

export function pickAdaptiveSuggestion(
  recovery: Record<MuscleGroupId, MuscleRecoveryStatus>
): { muscle: MuscleGroupId; label: string; reason: string; templateId: string } {
  const order: Array<{ id: MuscleGroupId; label: string; templateId: string }> = [
    { id: 'legs', label: 'Legs', templateId: 'legs' },
    { id: 'back', label: 'Back', templateId: 'pull' },
    { id: 'chest', label: 'Chest', templateId: 'push' },
    { id: 'core', label: 'Core', templateId: 'core' },
    { id: 'shoulders', label: 'Shoulders', templateId: 'push' },
    { id: 'arms', label: 'Arms', templateId: 'pull' },
    { id: 'glutes', label: 'Glutes', templateId: 'legs' },
  ];

  // Prefer the most rested muscle (longest daysAgo or never trained)
  const scored = order
    .map((m) => ({
      ...m,
      rec: recovery[m.id] || { recoveryPct: 100, daysAgo: null },
    }))
    .sort((a, b) => {
      if (b.rec.recoveryPct !== a.rec.recoveryPct) return b.rec.recoveryPct - a.rec.recoveryPct;
      const ad = a.rec.daysAgo === null ? 999 : a.rec.daysAgo;
      const bd = b.rec.daysAgo === null ? 999 : b.rec.daysAgo;
      return bd - ad;
    });

  const best = scored[0];
  const reason =
    best.rec.daysAgo === null
      ? `${best.label} are fresh — great pick today`
      : best.rec.daysAgo === 0
        ? `Light recovery flow recommended today`
        : `${best.label} rested ${best.rec.daysAgo}d (${best.rec.recoveryPct}% ready)`;

  return {
    muscle: best.id,
    label: best.label,
    reason,
    templateId: best.rec.daysAgo === 0 ? 'stretch' : best.templateId,
  };
}

export function loadExerciseHistory(): ExerciseSetLog[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveExerciseSetLogs(newLogs: ExerciseSetLog[]): ExerciseSetLog[] {
  if (typeof window === 'undefined' || newLogs.length === 0) return loadExerciseHistory();
  try {
    const existing = loadExerciseHistory();
    const combined = [...newLogs, ...existing];
    // Cap per exercise cleanly so localStorage stays tiny forever
    const counts = new Map<string, number>();
    const kept: ExerciseSetLog[] = [];
    for (const item of combined) {
      const k = safeKey(item.exerciseName);
      const c = counts.get(k) || 0;
      if (c >= MAX_HISTORY_PER_EX) continue;
      counts.set(k, c + 1);
      kept.push(item);
    }
    localStorage.setItem(HISTORY_KEY, JSON.stringify(kept));
    return kept;
  } catch {
    return [];
  }
}

export function computeBest1RmByExercise(logs: ExerciseSetLog[]): Array<{ name: string; best1Rm: number; lastWeight: number; lastReps: number }> {
  const map = new Map<string, { name: string; best1Rm: number; lastWeight: number; lastReps: number; lastTs: number }>();
  for (const l of logs) {
    const k = safeKey(l.exerciseName);
    const rm = estimate1Rm(l.weightKg, l.reps);
    const prev = map.get(k);
    if (!prev) {
      map.set(k, { name: l.exerciseName, best1Rm: rm, lastWeight: l.weightKg, lastReps: l.reps, lastTs: l.ts });
    } else {
      if (rm > prev.best1Rm) prev.best1Rm = rm;
      if (l.ts > prev.lastTs) {
        prev.lastTs = l.ts;
        prev.lastWeight = l.weightKg;
        prev.lastReps = l.reps;
      }
    }
  }
  return Array.from(map.values())
    .filter((x) => x.best1Rm > 0)
    .sort((a, b) => b.best1Rm - a.best1Rm)
    .slice(0, 6)
    .map(({ name, best1Rm, lastWeight, lastReps }) => ({ name, best1Rm, lastWeight, lastReps }));
}

export function loadCustomExercises(): CustomExerciseItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CUSTOM_EX_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomExercises(items: CustomExerciseItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CUSTOM_EX_KEY, JSON.stringify(items.slice(0, 60)));
  } catch {}
}

export type PlanOverridesMap = Record<string, WorkoutTemplateExercise[]>;

export function loadPlanOverrides(): PlanOverridesMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(PLAN_OVERRIDES_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function savePlanOverrides(overrides: PlanOverridesMap): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PLAN_OVERRIDES_KEY, JSON.stringify(overrides));
  } catch {}
}

export function estimateExercisesDurationMin(exercises: WorkoutTemplateExercise[], fallbackMin: number): number {
  if (!exercises || exercises.length === 0) return fallbackMin;
  const totalSec = exercises.reduce((sum, ex) => sum + Math.max(1, ex.setCount) * (Math.max(15, ex.workSec) + Math.max(0, ex.restSec)), 0);
  return Math.max(5, Math.round(totalSec / 60));
}

export function applyPlanOverrides<T extends { id: string; durationMin: number; exercises: WorkoutTemplateExercise[] }>(
  template: T,
  overrides: PlanOverridesMap
): T {
  const customList = overrides[template.id];
  if (!Array.isArray(customList) || customList.length === 0) return template;
  return {
    ...template,
    exercises: customList,
    durationMin: estimateExercisesDurationMin(customList, template.durationMin),
  };
}

export function setPlanExercises(planId: string, exercises: WorkoutTemplateExercise[]): PlanOverridesMap {
  const next = { ...loadPlanOverrides(), [planId]: exercises };
  savePlanOverrides(next);
  return next;
}

export function resetPlanOverride(planId: string): PlanOverridesMap {
  const next = { ...loadPlanOverrides() };
  delete next[planId];
  savePlanOverrides(next);
  return next;
}

export function parseSetReps(setsLabel: string, fallback: number = 10): number {
  const m = String(setsLabel || '').match(/[×x]\s*(\d+)/i);
  if (m && m[1]) {
    const n = parseInt(m[1], 10);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return fallback;
}

export function moveExercise(
  list: WorkoutTemplateExercise[],
  index: number,
  direction: -1 | 1
): WorkoutTemplateExercise[] {
  const target = index + direction;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return list;
  const copy = [...list];
  const [item] = copy.splice(index, 1);
  copy.splice(target, 0, item);
  return copy;
}

// ── Custom Named Workout Plans ──────────────────────────────────────

export function loadCustomPlans(): WorkoutTemplate[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CUSTOM_PLANS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomPlans(plans: WorkoutTemplate[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CUSTOM_PLANS_KEY, JSON.stringify(plans.slice(0, 30)));
  } catch {}
}

export function updateCustomPlanExercises(planId: string, exercises: WorkoutTemplateExercise[]): WorkoutTemplate[] {
  const plans = loadCustomPlans();
  const next = plans.map((p) =>
    p.id === planId
      ? { ...p, exercises, durationMin: estimateExercisesDurationMin(exercises, p.durationMin) }
      : p
  );
  saveCustomPlans(next);
  return next;
}

export function deleteCustomPlan(planId: string): WorkoutTemplate[] {
  const next = loadCustomPlans().filter((p) => p.id !== planId);
  saveCustomPlans(next);
  return next;
}

// ── Live Personal Records (PR Trophy Shelf) ─────────────────────────

export interface ExercisePrRecord {
  exerciseName: string;
  weightKg: number;
  reps: number;
  estimated1Rm: number;
  reason: '1RM' | 'Reps';
  date: string;
}

export function loadExercisePrs(): ExercisePrRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(EXERCISE_PRS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveExercisePr(pr: ExercisePrRecord): ExercisePrRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const existing = loadExercisePrs().filter((p) => safeKey(p.exerciseName) !== safeKey(pr.exerciseName));
    const next = [pr, ...existing].slice(0, 40);
    localStorage.setItem(EXERCISE_PRS_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

/**
 * Detects whether a newly completed set beats prior history (never fires on first baseline set).
 */
export function detectSetPr(
  exerciseName: string,
  weightKg: number,
  reps: number,
  priorLogs: ExerciseSetLog[],
  dateIso: string
): ExercisePrRecord | null {
  const matching = priorLogs.filter((l) => safeKey(l.exerciseName) === safeKey(exerciseName));
  if (matching.length === 0) return null;

  const new1Rm = estimate1Rm(weightKg, reps);
  const prevBest1Rm = matching.reduce((mx, l) => Math.max(mx, estimate1Rm(l.weightKg, l.reps)), 0);
  const prevBestRepsAtSameOrHigher = matching
    .filter((l) => l.weightKg >= weightKg)
    .reduce((mx, l) => Math.max(mx, l.reps), 0);

  if (new1Rm > 0 && new1Rm > prevBest1Rm) {
    return { exerciseName, weightKg, reps, estimated1Rm: new1Rm, reason: '1RM', date: dateIso };
  }
  if (weightKg >= 0 && prevBestRepsAtSameOrHigher > 0 && reps > prevBestRepsAtSameOrHigher) {
    return { exerciseName, weightKg, reps, estimated1Rm: new1Rm, reason: 'Reps', date: dateIso };
  }
  return null;
}
