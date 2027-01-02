'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Dumbbell,
  Flame,
  Footprints,
  Bike,
  Activity,
  Heart,
  Zap,
  Play,
  Plus,
  Pencil,
  RotateCcw,
  Trash2,
  Trophy,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Clock,
  Sparkles,
  Award,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import confetti from 'canvas-confetti';
import { BottomNav } from '@/components/BottomNav';
import { CircularProgress } from '@/components/CircularProgress';
import { PageSkeleton } from '@/components/ui/PageSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { MuscleRecoveryMap } from '@/components/life/MuscleRecoveryMap';
import { ActiveWorkoutDeck } from '@/components/life/ActiveWorkoutDeck';
import { useKoraGsapEntrance } from '@/components/KoraGsapMotion';
import { db, generateId, nowISO, todayISO, type DBKoraProfile, type DBWorkout, type WorkoutType } from '@/lib/db';
import { ensureKoraProfile, updateKoraProfile, awardXp } from '@/lib/koraStore';
import { emitDataUpdated, subscribeDataUpdated } from '@/lib/dataEvents';
import { syncKoraWidgetSnapshot } from '@/lib/koraWidgetBridge';
import { workoutAudio } from '@/lib/workoutAudio';
import {
  buildWorkoutHeatmap,
  computeMuscleRecovery,
  computePersonalRecords,
  computeWeeklyWorkoutStats,
  computeWorkoutRank,
  estimateWorkoutCalories,
  MUSCLE_GROUPS,
  WORKOUT_TEMPLATES,
  type HeatmapCell,
  type MuscleGroupId,
  type WorkoutTemplate,
  type WorkoutTemplateExercise,
} from '@/lib/workoutStats';
import {
  applyPlanOverrides,
  computeBest1RmByExercise,
  deleteCustomPlan,
  estimateExercisesDurationMin,
  inferDemoKindFromMuscle,
  loadCustomExercises,
  loadCustomPlans,
  loadExerciseHistory,
  loadExercisePrs,
  loadPlanOverrides,
  moveExercise,
  parseSetReps,
  pickAdaptiveSuggestion,
  resetPlanOverride,
  saveCustomExercises,
  saveCustomPlans,
  setPlanExercises,
  toTemplateExercise,
  updateCustomPlanExercises,
  type CustomExerciseItem,
  type ExercisePrRecord,
  type ExerciseSetLog,
  type PlanOverridesMap,
} from '@/lib/workoutAdaptive';
import toast from 'react-hot-toast';

const WORKOUT_TYPES: Array<{ id: WorkoutType; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'gym', label: 'Gym', icon: Dumbbell },
  { id: 'running', label: 'Run', icon: Activity },
  { id: 'walking', label: 'Walk', icon: Footprints },
  { id: 'cycling', label: 'Cycle', icon: Bike },
  { id: 'hiit', label: 'HIIT', icon: Zap },
  { id: 'yoga', label: 'Yoga', icon: Heart },
  { id: 'sports', label: 'Sports', icon: Trophy },
  { id: 'stretching', label: 'Stretch', icon: Sparkles },
];

type TabView = 'train' | 'plans' | 'log' | 'stats';

const HEATMAP_COLORS = ['#E5EFEA', '#B5DAC9', '#5AA584', '#1D7A5F'];

export default function WorkoutPage() {
  const [profile, setProfile] = useState<DBKoraProfile | null>(null);
  const [workouts, setWorkouts] = useState<DBWorkout[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabView>('train');
  const [previewPlan, setPreviewPlan] = useState<WorkoutTemplate | null>(null);
  const [activeDeck, setActiveDeck] = useState<WorkoutTemplate | null>(null);
  const [selectedCell, setSelectedCell] = useState<HeatmapCell | null>(null);
  const [customExercises, setCustomExercises] = useState<CustomExerciseItem[]>([]);
  const [customPlans, setCustomPlans] = useState<WorkoutTemplate[]>([]);
  const [exercisePrs, setExercisePrs] = useState<ExercisePrRecord[]>([]);
  const [planOverrides, setPlanOverrides] = useState<PlanOverridesMap>({});
  const [showNewPlan, setShowNewPlan] = useState(false);
  const [npName, setNpName] = useState('');
  const [npFocus, setNpFocus] = useState('');
  const [npIntensity, setNpIntensity] = useState<'light' | 'moderate' | 'intense'>('moderate');
  const [npMuscles, setNpMuscles] = useState<MuscleGroupId[]>(['chest', 'arms']);
  const [npFirstEx, setNpFirstEx] = useState('');
  const [exerciseLogs, setExerciseLogs] = useState<ExerciseSetLog[]>([]);
  const [showAddCustom, setShowAddCustom] = useState(false);
  const [editingPreviewIdx, setEditingPreviewIdx] = useState<number | null>(null);
  const [peName, setPeName] = useState('');
  const [peSets, setPeSets] = useState(3);
  const [peReps, setPeReps] = useState(10);
  const [peWorkSec, setPeWorkSec] = useState(55);
  const [peRestSec, setPeRestSec] = useState(60);
  const [showPreviewAdd, setShowPreviewAdd] = useState(false);
  const [paName, setPaName] = useState('');
  const [paMuscle, setPaMuscle] = useState<MuscleGroupId>('chest');
  const [paSets, setPaSets] = useState(3);
  const [paReps, setPaReps] = useState(10);
  const [paWorkSec, setPaWorkSec] = useState(55);
  const [paRestSec, setPaRestSec] = useState(60);
  const [cxName, setCxName] = useState('');
  const [cxMuscle, setCxMuscle] = useState<MuscleGroupId>('chest');
  const [cxSets, setCxSets] = useState(3);
  const [cxReps, setCxReps] = useState(10);
  const [cxWorkSec, setCxWorkSec] = useState(55);
  const [cxRestSec, setCxRestSec] = useState(60);

  // Quick Logger state
  const [type, setType] = useState<WorkoutType>('gym');
  const [title, setTitle] = useState('');
  const [durationMin, setDurationMin] = useState(40);
  const [intensity, setIntensity] = useState<'light' | 'moderate' | 'intense'>('moderate');
  const [saving, setSaving] = useState(false);

  const scopeRef = useKoraGsapEntrance([loading, Boolean(profile?.workoutsEnabled)]);

  const load = useCallback(async () => {
    try {
      const [p, list] = await Promise.all([
        ensureKoraProfile(),
        db.workouts.toArray().catch(() => [] as DBWorkout[]),
      ]);
      list.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.created_at || '').localeCompare(a.created_at || ''));
      setProfile(p);
      setWorkouts(list);
      setCustomExercises(loadCustomExercises());
      setCustomPlans(loadCustomPlans());
      setExercisePrs(loadExercisePrs());
      setPlanOverrides(loadPlanOverrides());
      setExerciseLogs(loadExerciseHistory());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const unsub = subscribeDataUpdated((kind) => {
      if (kind === 'health' || kind === 'all') load();
    });
    return () => unsub();
  }, [load]);

  const today = todayISO();
  const weekly = useMemo(
    () => computeWeeklyWorkoutStats(workouts, profile?.workoutDaysPerWeek || 4, today),
    [workouts, profile?.workoutDaysPerWeek, today]
  );
  const recovery = useMemo(() => computeMuscleRecovery(workouts, today), [workouts, today]);
  const rank = useMemo(() => computeWorkoutRank(workouts), [workouts]);
  const prs = useMemo(() => computePersonalRecords(workouts), [workouts]);
  const heatmap = useMemo(() => buildWorkoutHeatmap(workouts, 70, today), [workouts, today]);
  const adaptivePick = useMemo(() => pickAdaptiveSuggestion(recovery), [recovery]);
  const best1Rms = useMemo(() => computeBest1RmByExercise(exerciseLogs), [exerciseLogs]);

  const effectiveTemplates = useMemo(
    () => [
      ...customPlans,
      ...WORKOUT_TEMPLATES.map((t) => applyPlanOverrides(t, planOverrides)),
    ],
    [customPlans, planOverrides]
  );

  const estCalories = useMemo(
    () => estimateWorkoutCalories(type, durationMin, intensity, profile?.weightGoalKg || 68),
    [type, durationMin, intensity, profile?.weightGoalKg]
  );

  const fireCelebrate = () => {
    try {
      confetti({
        particleCount: 55,
        spread: 62,
        origin: { y: 0.7 },
        colors: ['#1D7A5F', '#7CE0B9', '#E27A46', '#F0C77C'],
      });
    } catch {}
  };

  const handleEnableWorkouts = async () => {
    const updated = await updateKoraProfile({ workoutsEnabled: true, workoutDaysPerWeek: 4 });
    setProfile(updated);
    toast.success('Workout tab enabled');
  };

  const saveWorkoutEntry = async (entry: DBWorkout, xpBonus: number) => {
    await db.workouts.add(entry);
    await awardXp(xpBonus, 4, { totalWorkouts: (profile?.totalWorkouts || 0) + 1 }).catch(() => {});
    setWorkouts((prev) => [entry, ...prev]);
    workoutAudio.sessionComplete();
    fireCelebrate();
    emitDataUpdated('health');
    await syncKoraWidgetSnapshot().catch(() => {});
    toast.success(`Logged ${entry.title} · ~${entry.caloriesEst} kcal (+${xpBonus} XP)`);
  };

  const handleQuickLog = async () => {
    setSaving(true);
    try {
      const label = WORKOUT_TYPES.find((w) => w.id === type)?.label || 'Workout';
      await saveWorkoutEntry(
        {
          id: generateId(),
          date: today,
          type,
          title: title.trim() || `${label} Session`,
          durationMin: Math.max(1, Math.min(360, Math.round(durationMin || 0))),
          caloriesEst: estCalories,
          intensity,
          created_at: nowISO(),
        },
        35
      );
      setTitle('');
    } catch {
      toast.error('Could not save workout');
    } finally {
      setSaving(false);
    }
  };

  const handleFinishDeck = async (result: {
    durationMin: number;
    caloriesEst: number;
    completedSets: number;
    totalSets: number;
    prCount: number;
    cleanRests: number;
  }) => {
    if (!activeDeck) return;
    try {
      const extras = [
        `${result.completedSets}/${result.totalSets} sets`,
        result.prCount > 0 ? `${result.prCount} PR` : '',
        result.cleanRests > 0 ? `${result.cleanRests} clean rests` : '',
      ].filter(Boolean).join(' · ');
      await saveWorkoutEntry(
        {
          id: generateId(),
          date: today,
          type: activeDeck.type,
          title: activeDeck.name,
          durationMin: Math.max(1, result.durationMin),
          caloriesEst: result.caloriesEst,
          intensity: activeDeck.intensity,
          note: extras,
          created_at: nowISO(),
        },
        50 + result.prCount * 15
      );
      setActiveDeck(null);
      setExerciseLogs(loadExerciseHistory());
      setExercisePrs(loadExercisePrs());
      setActiveTab('train');
    } catch {
      toast.error('Could not finish session');
    }
  };

  const handleAddCustomExercise = () => {
    const trimmed = cxName.trim();
    if (!trimmed) {
      toast.error('Enter an exercise name');
      return;
    }
    const item: CustomExerciseItem = {
      id: generateId(),
      name: trimmed,
      muscle: cxMuscle,
      setCount: Math.max(1, Math.min(8, cxSets)),
      targetReps: Math.max(1, Math.min(50, cxReps)),
      workSec: Math.max(15, Math.min(180, cxWorkSec)),
      restSec: Math.max(0, Math.min(240, cxRestSec)),
      demoKind: inferDemoKindFromMuscle(trimmed, cxMuscle),
      createdAt: nowISO(),
    };
    const next = [item, ...customExercises];
    setCustomExercises(next);
    saveCustomExercises(next);
    setCxName('');
    setShowAddCustom(false);
    toast.success(`Added ${item.name}`);
  };

  const openPlanPreview = (tpl: WorkoutTemplate, label?: string) => {
    setActiveDeck(null);
    setEditingPreviewIdx(null);
    setShowPreviewAdd(false);
    setPaMuscle(tpl.muscles[0] || 'chest');
    setPreviewPlan(tpl);
    if (typeof window !== 'undefined') {
      window.setTimeout(() => window.scrollTo({ top: 140, behavior: 'smooth' }), 60);
    }
    if (label) toast.success(`Review ${tpl.name} for ${label}`);
  };

  const persistPlanList = (planId: string, exercises: WorkoutTemplateExercise[]) => {
    if (planId.startsWith('custom_plan_')) {
      setCustomPlans(updateCustomPlanExercises(planId, exercises));
      return;
    }
    if (planId.startsWith('custom_')) return;
    const nextOverrides = setPlanExercises(planId, exercises);
    setPlanOverrides(nextOverrides);
  };

  const handleMovePreviewExercise = (idx: number, direction: -1 | 1) => {
    if (!previewPlan) return;
    const nextList = moveExercise(previewPlan.exercises, idx, direction);
    if (nextList === previewPlan.exercises) return;
    persistPlanList(previewPlan.id, nextList);
    setPreviewPlan({ ...previewPlan, exercises: nextList });
    if (editingPreviewIdx !== null) setEditingPreviewIdx(null);
  };

  const handleCreateCustomPlan = () => {
    const name = npName.trim();
    if (!name) {
      toast.error('Enter a plan name');
      return;
    }
    const primaryMuscle = npMuscles[0] || 'chest';
    const firstExName = npFirstEx.trim() || `${name} Warm-Up Set`;
    const firstEx = toTemplateExercise({
      id: generateId(),
      name: firstExName,
      muscle: primaryMuscle,
      setCount: 3,
      targetReps: 10,
      workSec: 55,
      restSec: 60,
      demoKind: inferDemoKindFromMuscle(firstExName, primaryMuscle),
      createdAt: nowISO(),
    });
    const newPlan: WorkoutTemplate = {
      id: `custom_plan_${generateId()}`,
      name,
      type: primaryMuscle === 'core' ? 'stretching' : 'gym',
      durationMin: 6,
      intensity: npIntensity,
      focus: npFocus.trim() || 'Custom Workout Plan',
      muscles: npMuscles.length > 0 ? npMuscles : ['chest'],
      exercises: [firstEx],
    };
    const next = [newPlan, ...customPlans];
    setCustomPlans(next);
    saveCustomPlans(next);
    setNpName('');
    setNpFocus('');
    setNpFirstEx('');
    setShowNewPlan(false);
    openPlanPreview(newPlan);
    toast.success(`Created ${name} — add or edit exercises anytime`);
  };

  const handleDeleteCustomPlan = (planId: string) => {
    const next = deleteCustomPlan(planId);
    setCustomPlans(next);
    setPreviewPlan(null);
    toast.success('Custom plan deleted');
  };

  const handleOpenPreviewEdit = (idx: number, ex: WorkoutTemplateExercise) => {
    if (editingPreviewIdx === idx) {
      setEditingPreviewIdx(null);
      return;
    }
    setEditingPreviewIdx(idx);
    setPeName(ex.name);
    setPeSets(ex.setCount);
    setPeReps(parseSetReps(ex.sets, 10));
    setPeWorkSec(ex.workSec);
    setPeRestSec(ex.restSec);
  };

  const handleSavePreviewEdit = () => {
    if (!previewPlan || editingPreviewIdx === null) return;
    const trimmed = peName.trim();
    if (!trimmed) {
      toast.error('Exercise name cannot be empty');
      return;
    }
    const oldEx = previewPlan.exercises[editingPreviewIdx];
    const safeSets = Math.max(1, Math.min(8, Math.round(peSets || 3)));
    const safeReps = Math.max(1, Math.min(100, Math.round(peReps || 10)));
    const safeWork = Math.max(15, Math.min(180, Math.round(peWorkSec || 55)));
    const safeRest = Math.max(0, Math.min(240, Math.round(peRestSec || 60)));
    const isTimed = /s$/i.test(oldEx.sets.trim());
    const updatedEx: WorkoutTemplateExercise = {
      ...oldEx,
      name: trimmed,
      setCount: safeSets,
      sets: isTimed ? `${safeSets} × ${safeReps}s` : `${safeSets} × ${safeReps}`,
      workSec: safeWork,
      restSec: safeRest,
    };
    const nextList = previewPlan.exercises.map((ex, i) => (i === editingPreviewIdx ? updatedEx : ex));
    persistPlanList(previewPlan.id, nextList);
    setPreviewPlan({
      ...previewPlan,
      exercises: nextList,
      durationMin: estimateExercisesDurationMin(nextList, previewPlan.durationMin),
    });
    setEditingPreviewIdx(null);
    toast.success(`Updated ${trimmed}`);
  };

  const handleDeletePreviewExercise = (idx: number) => {
    if (!previewPlan) return;
    if (previewPlan.exercises.length <= 1) {
      toast.error('Keep at least 1 exercise in a session');
      return;
    }
    const removed = previewPlan.exercises[idx]?.name || 'Exercise';
    const nextList = previewPlan.exercises.filter((_, i) => i !== idx);
    persistPlanList(previewPlan.id, nextList);
    setPreviewPlan({
      ...previewPlan,
      exercises: nextList,
      durationMin: estimateExercisesDurationMin(nextList, previewPlan.durationMin),
    });
    if (editingPreviewIdx === idx) setEditingPreviewIdx(null);
    toast.success(`Removed ${removed}`);
  };

  const handleAddPreviewExercise = () => {
    if (!previewPlan) return;
    const trimmed = paName.trim();
    if (!trimmed) {
      toast.error('Enter an exercise name');
      return;
    }
    const item: CustomExerciseItem = {
      id: generateId(),
      name: trimmed,
      muscle: paMuscle,
      setCount: Math.max(1, Math.min(8, Math.round(paSets || 3))),
      targetReps: Math.max(1, Math.min(50, Math.round(paReps || 10))),
      workSec: Math.max(15, Math.min(180, Math.round(paWorkSec || 55))),
      restSec: Math.max(0, Math.min(240, Math.round(paRestSec || 60))),
      demoKind: inferDemoKindFromMuscle(trimmed, paMuscle),
      createdAt: nowISO(),
    };
    const nextList = [...previewPlan.exercises, toTemplateExercise(item)];
    persistPlanList(previewPlan.id, nextList);
    setPreviewPlan({
      ...previewPlan,
      exercises: nextList,
      durationMin: estimateExercisesDurationMin(nextList, previewPlan.durationMin),
    });
    const exists = customExercises.some((x) => x.name.trim().toLowerCase() === trimmed.toLowerCase());
    if (!exists) {
      const nextCustom = [item, ...customExercises];
      setCustomExercises(nextCustom);
      saveCustomExercises(nextCustom);
    }
    setPaName('');
    setShowPreviewAdd(false);
    toast.success(`Added ${item.name} to ${previewPlan.name}`);
  };

  const handleQuickAddCustomToPreview = (item: CustomExerciseItem) => {
    if (!previewPlan) return;
    const nextList = [...previewPlan.exercises, toTemplateExercise(item)];
    persistPlanList(previewPlan.id, nextList);
    setPreviewPlan({
      ...previewPlan,
      exercises: nextList,
      durationMin: estimateExercisesDurationMin(nextList, previewPlan.durationMin),
    });
    toast.success(`Added ${item.name} to ${previewPlan.name}`);
  };

  const handleResetPreviewPlan = () => {
    if (!previewPlan) return;
    const original = WORKOUT_TEMPLATES.find((t) => t.id === previewPlan.id);
    if (!original) return;
    setPlanOverrides(resetPlanOverride(previewPlan.id));
    setEditingPreviewIdx(null);
    setPreviewPlan(original);
    toast.success(`${original.name} reset to default`);
  };

  const handleStartCustomExercise = (item: CustomExerciseItem) => {
    const tpl: WorkoutTemplate = {
      id: `custom_${item.id}`,
      name: item.name,
      type: item.muscle === 'core' ? 'stretching' : 'gym',
      durationMin: Math.max(5, Math.round((item.setCount * (item.workSec + item.restSec)) / 60)),
      intensity: 'moderate',
      focus: `Custom · ${item.muscle}`,
      muscles: [item.muscle],
      exercises: [toTemplateExercise(item)],
    };
    openPlanPreview(tpl);
  };

  const handleDeleteCustomExercise = (id: string) => {
    const next = customExercises.filter((x) => x.id !== id);
    setCustomExercises(next);
    saveCustomExercises(next);
    toast.success('Exercise removed');
  };

  const handleDeleteWorkout = async (id: string) => {
    try {
      await db.workouts.delete(id);
      setWorkouts((prev) => prev.filter((w) => w.id !== id));
      emitDataUpdated('health');
      await syncKoraWidgetSnapshot().catch(() => {});
      toast.success('Workout removed');
    } catch {
      toast.error('Could not delete workout');
    }
  };

  const startTemplateById = (templateId: string, label?: string) => {
    const tpl = effectiveTemplates.find((t) => t.id === templateId) || effectiveTemplates[0];
    openPlanPreview(tpl, label);
  };

  if (loading || !profile) {
    return (
      <PageSkeleton
        bgClass="bg-[#E8F1ED]"
        cardClass="bg-white border border-[#C2DCD2]"
        barClass="bg-[#D5E9E0]"
        heroHeightClass="h-48"
        rows={3}
      />
    );
  }

  if (!profile.workoutsEnabled) {
    return (
      <div className="min-h-screen bg-[#E8F1ED] text-[#0E2F26] flex flex-col justify-center px-5 pb-28 heypal-page-enter">
        <div className="bg-white border border-[#C2DCD2] rounded-3xl p-4">
          <EmptyState
            icon={Dumbbell}
            tone="sage"
            title="Workout Studio is turned off"
            description="Turn it on to unlock the Muscle Recovery Map, Live Guided Session Deck, Athletic Rank, PR Trophy Shelf, and Home Screen Widget."
            actionLabel="Enable Workout Tab"
            onAction={handleEnableWorkouts}
          />
        </div>
        <BottomNav />
      </div>
    );
  }

  return (
    <div ref={scopeRef} className="min-h-screen bg-[#E8F1ED] text-[#0E2F26] pb-28 safe-pt heypal-page-enter">
      <main className="px-4 pt-4 space-y-3.5">
        {/* Obsidian Pine Studio Hero */}
        <section data-gsap="card" className="bg-[#0E2F26] text-white rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-1.5 min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#1C5243] text-[#7CE0B9] text-[10px] font-bold uppercase tracking-wider">
                  <Award className="w-3 h-3" /> {rank.name}
                </span>
                <span className="text-[10px] font-semibold text-[#9ED4C1]">
                  {rank.nextName ? `${rank.minutesToNext}m to ${rank.nextName}` : 'Max Rank'}
                </span>
              </div>
              <p className="font-display font-bold text-3xl leading-none tabular-nums">
                {weekly.doneDays}
                <span className="text-lg text-[#92CEB8] font-semibold"> / {weekly.targetDays} days</span>
              </p>
              <div className="h-1.5 w-full max-w-[190px] rounded-full bg-white/15 overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${rank.progressPct}%` }}
                  transition={{ type: 'spring', stiffness: 200, damping: 24 }}
                  className="h-full rounded-full bg-[#7CE0B9]"
                />
              </div>
            </div>
            <CircularProgress
              value={weekly.pct}
              size={78}
              strokeWidth={7}
              color="#7CE0B9"
              trackColor="rgba(255,255,255,0.16)"
            >
              <span className="font-display font-bold text-sm text-white tabular-nums">{weekly.pct}%</span>
              <span className="text-[8px] font-bold uppercase text-[#A9DAC9]">Week</span>
            </CircularProgress>
          </div>

          {/* Mon-Sun Dot Strip */}
          <div className="grid grid-cols-7 gap-1.5">
            {weekly.weekDots.map((d) => (
              <div
                key={d.date}
                className={`rounded-xl py-1.5 flex flex-col items-center gap-1 border ${
                  d.done
                    ? 'bg-[#1D7A5F] border-[#42B38F]'
                    : d.isToday
                      ? 'bg-white/10 border-[#7CE0B9]'
                      : 'bg-white/5 border-white/10'
                }`}
              >
                <span className="text-[10px] font-bold text-[#CBECE0]">{d.label}</span>
                <div className={`w-2 h-2 rounded-full ${d.done ? 'bg-[#7CE0B9]' : 'bg-white/25'}`} />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl bg-white/10 px-2.5 py-2">
              <p className="text-[9px] font-bold uppercase text-[#9ED4C1]">Streak</p>
              <p className="text-sm font-bold tabular-nums mt-0.5">{weekly.streakDays}d</p>
            </div>
            <div className="rounded-2xl bg-white/10 px-2.5 py-2">
              <p className="text-[9px] font-bold uppercase text-[#9ED4C1]">Week Time</p>
              <p className="text-sm font-bold tabular-nums mt-0.5">{weekly.totalMin}m</p>
            </div>
            <div className="rounded-2xl bg-white/10 px-2.5 py-2">
              <p className="text-[9px] font-bold uppercase text-[#9ED4C1]">Burn</p>
              <p className="text-sm font-bold text-[#F5BE98] tabular-nums mt-0.5">{weekly.totalCalories} kcal</p>
            </div>
          </div>
        </section>

        {/* Animated 4-Tab Studio Bar */}
        <div className="relative grid grid-cols-4 p-1 bg-white border border-[#C2DCD2] rounded-2xl" data-gsap="card">
          {([
            { id: 'train', label: 'Train' },
            { id: 'plans', label: 'Plans' },
            { id: 'log', label: 'Quick' },
            { id: 'stats', label: 'Stats' },
          ] as Array<{ id: TabView; label: string }>).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative z-10 py-2 text-xs font-bold rounded-xl transition-colors ${
                  active ? 'text-white' : 'text-[#3C6658]'
                }`}
              >
                {active && (
                  <motion.div
                    layoutId="workout-studio-tab"
                    transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                    className="absolute inset-0 bg-[#0E2F26] rounded-xl -z-10"
                  />
                )}
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Plan Preview Card — always lists every exercise before starting */}
        <AnimatePresence>
          {previewPlan && !activeDeck && (
            <motion.section
              key={`preview-${previewPlan.id}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={{ duration: 0.18 }}
              className="bg-white border-2 border-[#0E2F26] rounded-3xl p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#1D7A5F]">
                    Plan Preview · {previewPlan.exercises.length} Exercises
                  </p>
                  <h3 className="font-display font-bold text-lg text-[#0E2F26] leading-tight">
                    {previewPlan.name}
                  </h3>
                  <p className="text-[11px] text-[#557B6D]">
                    {previewPlan.focus} · ~{previewPlan.durationMin}m · ~
                    {estimateWorkoutCalories(previewPlan.type, previewPlan.durationMin, previewPlan.intensity, profile.weightGoalKg || 68)} kcal
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {previewPlan.id.startsWith('custom_plan_') && (
                    <button
                      type="button"
                      onClick={() => handleDeleteCustomPlan(previewPlan.id)}
                      className="px-2 py-1 rounded-xl bg-[#FDF3EE] border border-[#F0D6C9] text-[#A24B24] text-[10px] font-bold flex items-center gap-1"
                      title="Delete custom plan"
                    >
                      <Trash2 className="w-3 h-3" /> Delete
                    </button>
                  )}
                  {!previewPlan.id.startsWith('custom_') && Boolean(planOverrides[previewPlan.id]) && (
                    <button
                      type="button"
                      onClick={handleResetPreviewPlan}
                      className="px-2 py-1 rounded-xl bg-[#FDF3EE] border border-[#F0D6C9] text-[#A24B24] text-[10px] font-bold flex items-center gap-1"
                      title="Restore default exercises"
                    >
                      <RotateCcw className="w-3 h-3" /> Reset
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPreviewPlan(null)}
                    className="px-2.5 py-1 rounded-xl bg-[#EAF4F0] text-[#154C3D] text-[11px] font-bold"
                  >
                    Back
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1">
                {previewPlan.muscles.map((m) => (
                  <span
                    key={m}
                    className="px-2 py-0.5 rounded-full bg-[#F2F7F5] border border-[#D4E6DF] text-[10px] font-bold capitalize text-[#2C5B4B]"
                  >
                    {m}
                  </span>
                ))}
              </div>

              <div className="divide-y divide-[#E4EFEA] rounded-2xl bg-[#F4FAF7] border border-[#D4E6DF] px-3">
                {previewPlan.exercises.map((ex, idx) => {
                  const isEditing = editingPreviewIdx === idx;
                  return (
                    <div key={`${ex.name}-${idx}`} className="py-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-6 h-6 rounded-full bg-[#0E2F26] text-[#7CE0B9] text-[10px] font-bold flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#0E2F26] truncate">{ex.name}</p>
                            <p className="text-[10px] text-[#557B6D]">
                              {ex.sets} · {ex.workSec}s work · {ex.restSec}s rest
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <div className="flex flex-col gap-0.5">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMovePreviewExercise(idx, -1)}
                              className="p-0.5 rounded bg-white border border-[#D4E6DF] text-[#154C3D] disabled:opacity-30"
                              aria-label={`Move ${ex.name} up`}
                            >
                              <ChevronUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === previewPlan.exercises.length - 1}
                              onClick={() => handleMovePreviewExercise(idx, 1)}
                              className="p-0.5 rounded bg-white border border-[#D4E6DF] text-[#154C3D] disabled:opacity-30"
                              aria-label={`Move ${ex.name} down`}
                            >
                              <ChevronDown className="w-3 h-3" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleOpenPreviewEdit(idx, ex)}
                            className={`p-1.5 rounded-lg border ${isEditing ? 'bg-[#0E2F26] border-[#0E2F26] text-[#7CE0B9]' : 'bg-white border-[#C5DDD3] text-[#154C3D]'}`}
                            aria-label={`Edit ${ex.name}`}
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePreviewExercise(idx)}
                            className="p-1.5 rounded-lg bg-[#FDF3EE] border border-[#F0D6C9] text-[#A24B24]"
                            aria-label={`Delete ${ex.name}`}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      {isEditing && (
                        <div className="rounded-xl bg-white border border-[#BBD6CA] p-2.5 space-y-2">
                          <input
                            type="text"
                            value={peName}
                            onChange={(e) => setPeName(e.target.value)}
                            placeholder="Exercise name"
                            className="w-full rounded-lg bg-[#F4FAF7] border border-[#C5DDD3] px-2.5 py-1.5 text-xs font-medium text-[#0E2F26] outline-none"
                          />
                          <div className="grid grid-cols-4 gap-1.5 text-[10px] font-bold text-[#3C6658]">
                            <label className="space-y-0.5">
                              <span>Sets</span>
                              <input type="number" min={1} max={8} value={peSets} onChange={(e) => setPeSets(Number(e.target.value) || 3)} className="w-full rounded-lg bg-[#F4FAF7] border border-[#C5DDD3] px-1.5 py-1 text-xs text-[#0E2F26] outline-none" />
                            </label>
                            <label className="space-y-0.5">
                              <span>Reps</span>
                              <input type="number" min={1} max={100} value={peReps} onChange={(e) => setPeReps(Number(e.target.value) || 10)} className="w-full rounded-lg bg-[#F4FAF7] border border-[#C5DDD3] px-1.5 py-1 text-xs text-[#0E2F26] outline-none" />
                            </label>
                            <label className="space-y-0.5">
                              <span>Work(s)</span>
                              <input type="number" min={15} max={180} value={peWorkSec} onChange={(e) => setPeWorkSec(Number(e.target.value) || 55)} className="w-full rounded-lg bg-[#F4FAF7] border border-[#C5DDD3] px-1.5 py-1 text-xs text-[#0E2F26] outline-none" />
                            </label>
                            <label className="space-y-0.5">
                              <span>Rest(s)</span>
                              <input type="number" min={0} max={240} value={peRestSec} onChange={(e) => setPeRestSec(Number(e.target.value) || 60)} className="w-full rounded-lg bg-[#F4FAF7] border border-[#C5DDD3] px-1.5 py-1 text-xs text-[#0E2F26] outline-none" />
                            </label>
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingPreviewIdx(null)}
                              className="px-3 py-1.5 rounded-lg bg-[#EAF4F0] text-[10px] font-bold text-[#154C3D]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={handleSavePreviewEdit}
                              className="flex-1 py-1.5 rounded-lg bg-[#0E2F26] text-[#7CE0B9] text-[10px] font-bold"
                            >
                              Save Changes
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Add Exercise to this Session */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setShowPreviewAdd((v) => !v)}
                  className="w-full py-2 rounded-2xl bg-[#EAF4F0] border border-[#C5DDD3] text-[#154C3D] text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" /> {showPreviewAdd ? 'Close Add Exercise' : `Add Exercise to ${previewPlan.name}`}
                </button>

                {showPreviewAdd && (
                  <div className="rounded-2xl bg-[#F4FAF7] border border-[#C5DDD3] p-3 space-y-2">
                    {customExercises.filter((s) => !previewPlan.exercises.some((e) => e.name.trim().toLowerCase() === s.name.trim().toLowerCase())).length > 0 && (
                      <div className="space-y-1">
                        <p className="text-[10px] font-bold uppercase text-[#557B6D]">From My Exercises</p>
                        <div className="flex flex-wrap gap-1">
                          {customExercises
                            .filter((s) => !previewPlan.exercises.some((e) => e.name.trim().toLowerCase() === s.name.trim().toLowerCase()))
                            .slice(0, 6)
                            .map((s) => (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => handleQuickAddCustomToPreview(s)}
                                className="px-2 py-1 rounded-full bg-white border border-[#BBD6CA] text-[10px] font-bold text-[#154C3D]"
                              >
                                + {s.name}
                              </button>
                            ))}
                        </div>
                      </div>
                    )}
                    <input
                      type="text"
                      value={paName}
                      onChange={(e) => setPaName(e.target.value)}
                      placeholder="New exercise (e.g. Cable Fly)"
                      className="w-full rounded-xl bg-white border border-[#C5DDD3] px-3 py-2 text-xs font-medium text-[#0E2F26] outline-none"
                    />
                    <div className="flex flex-wrap gap-1">
                      {MUSCLE_GROUPS.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setPaMuscle(m.id)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${
                            paMuscle === m.id ? 'bg-[#1D7A5F] border-[#1D7A5F] text-white' : 'bg-white border-[#C5DDD3] text-[#3C6658]'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 text-[10px] font-bold text-[#3C6658]">
                      <label className="space-y-0.5">
                        <span>Sets</span>
                        <input type="number" min={1} max={8} value={paSets} onChange={(e) => setPaSets(Number(e.target.value) || 3)} className="w-full rounded-lg bg-white border border-[#C5DDD3] px-2 py-1 text-xs text-[#0E2F26] outline-none" />
                      </label>
                      <label className="space-y-0.5">
                        <span>Reps</span>
                        <input type="number" min={1} max={50} value={paReps} onChange={(e) => setPaReps(Number(e.target.value) || 10)} className="w-full rounded-lg bg-white border border-[#C5DDD3] px-2 py-1 text-xs text-[#0E2F26] outline-none" />
                      </label>
                      <label className="space-y-0.5">
                        <span>Work(s)</span>
                        <input type="number" min={15} max={180} value={paWorkSec} onChange={(e) => setPaWorkSec(Number(e.target.value) || 55)} className="w-full rounded-lg bg-white border border-[#C5DDD3] px-2 py-1 text-xs text-[#0E2F26] outline-none" />
                      </label>
                      <label className="space-y-0.5">
                        <span>Rest(s)</span>
                        <input type="number" min={0} max={240} value={paRestSec} onChange={(e) => setPaRestSec(Number(e.target.value) || 60)} className="w-full rounded-lg bg-white border border-[#C5DDD3] px-2 py-1 text-xs text-[#0E2F26] outline-none" />
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddPreviewExercise}
                      className="w-full py-2 rounded-xl bg-[#1D7A5F] text-white text-xs font-bold"
                    >
                      Save Exercise to Session
                    </button>
                  </div>
                )}
              </div>

              <div className="flex gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => setPreviewPlan(null)}
                  className="px-4 py-3 rounded-2xl bg-[#EAF4F0] text-[#154C3D] text-xs font-bold"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const chosen = previewPlan;
                    setPreviewPlan(null);
                    setActiveDeck(chosen);
                    setActiveTab('train');
                  }}
                  className="flex-1 py-3 rounded-2xl bg-[#0E2F26] text-[#7CE0B9] text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
                >
                  <Play className="w-3.5 h-3.5" /> Start Workout
                </button>
              </div>
              <p className="text-[10px] text-center text-[#557B6D]">
                Timer stays paused until you tap Start Set 1 inside.
              </p>
            </motion.section>
          )}
        </AnimatePresence>

        {/* Active Guided Session Deck (when running) */}
        <AnimatePresence>
          {activeDeck && (
            <ActiveWorkoutDeck
              key={activeDeck.id}
              template={activeDeck}
              weightKg={profile.weightGoalKg || 68}
              onCancel={() => setActiveDeck(null)}
              onCustomExerciseAdded={setCustomExercises}
              onExercisesChange={persistPlanList}
              onFinish={handleFinishDeck}
            />
          )}
        </AnimatePresence>

        <AnimatePresence mode="wait">
          {activeTab === 'train' && (
            <motion.section
              key="train"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-3.5"
            >
              {/* Quiet Adaptive Next-Workout Banner */}
              {!activeDeck && (
                <button
                  type="button"
                  onClick={() => startTemplateById(adaptivePick.templateId, adaptivePick.label)}
                  className="w-full bg-white border border-[#C2DCD2] rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-left active:scale-[0.99] transition-transform"
                >
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#1D7A5F]">Adaptive Pick</p>
                    <p className="text-xs font-bold text-[#0E2F26] truncate">{adaptivePick.reason}</p>
                  </div>
                  <span className="px-2.5 py-1 rounded-xl bg-[#0E2F26] text-[#7CE0B9] text-[10px] font-bold shrink-0">
                    Preview
                  </span>
                </button>
              )}

              {/* Interactive Front/Back Muscle Recovery Map */}
              <MuscleRecoveryMap
                recovery={recovery}
                onTrainMuscle={(tplId, label) => startTemplateById(tplId, label)}
              />
            </motion.section>
          )}

          {activeTab === 'plans' && (
            <motion.section
              key="plans"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-2.5"
            >
              {/* Custom Exercises (Add Your Own) */}
              <div className="bg-white border border-[#C2DCD2] rounded-3xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#0E2F26]">My Exercises</h3>
                  <button
                    type="button"
                    onClick={() => setShowAddCustom((v) => !v)}
                    className="px-2.5 py-1 rounded-full bg-[#0E2F26] text-[#7CE0B9] text-[10px] font-bold flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> {showAddCustom ? 'Close' : 'Add Exercise'}
                  </button>
                </div>

                {showAddCustom && (
                  <div className="rounded-2xl bg-[#F4FAF7] border border-[#C5DDD3] p-3 space-y-2">
                    <input
                      type="text"
                      value={cxName}
                      onChange={(e) => setCxName(e.target.value)}
                      placeholder="Exercise name (e.g. Cable Fly)"
                      className="w-full rounded-xl bg-white border border-[#C5DDD3] px-3 py-2 text-xs font-medium text-[#0E2F26] outline-none"
                    />
                    <div className="flex flex-wrap gap-1">
                      {MUSCLE_GROUPS.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setCxMuscle(m.id)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${
                            cxMuscle === m.id ? 'bg-[#1D7A5F] border-[#1D7A5F] text-white' : 'bg-white border-[#C5DDD3] text-[#3C6658]'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 text-[10px] font-bold text-[#3C6658]">
                      <label className="space-y-0.5">
                        <span>Sets</span>
                        <input type="number" min={1} max={8} value={cxSets} onChange={(e) => setCxSets(Number(e.target.value) || 3)} className="w-full rounded-lg bg-white border border-[#C5DDD3] px-2 py-1 text-xs text-[#0E2F26] outline-none" />
                      </label>
                      <label className="space-y-0.5">
                        <span>Reps</span>
                        <input type="number" min={1} max={50} value={cxReps} onChange={(e) => setCxReps(Number(e.target.value) || 10)} className="w-full rounded-lg bg-white border border-[#C5DDD3] px-2 py-1 text-xs text-[#0E2F26] outline-none" />
                      </label>
                      <label className="space-y-0.5">
                        <span>Work(s)</span>
                        <input type="number" min={15} max={180} value={cxWorkSec} onChange={(e) => setCxWorkSec(Number(e.target.value) || 55)} className="w-full rounded-lg bg-white border border-[#C5DDD3] px-2 py-1 text-xs text-[#0E2F26] outline-none" />
                      </label>
                      <label className="space-y-0.5">
                        <span>Rest(s)</span>
                        <input type="number" min={0} max={240} value={cxRestSec} onChange={(e) => setCxRestSec(Number(e.target.value) || 60)} className="w-full rounded-lg bg-white border border-[#C5DDD3] px-2 py-1 text-xs text-[#0E2F26] outline-none" />
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddCustomExercise}
                      className="w-full py-2 rounded-xl bg-[#1D7A5F] text-white text-xs font-bold"
                    >
                      Save Exercise
                    </button>
                  </div>
                )}

                {customExercises.length > 0 ? (
                  <div className="divide-y divide-[#E4EFEA]">
                    {customExercises.map((cx) => (
                      <div key={cx.id} className="py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#0E2F26] truncate">{cx.name}</p>
                          <p className="text-[10px] text-[#557B6D] capitalize">
                            {cx.muscle} · {cx.setCount}×{cx.targetReps} · {cx.workSec}s/{cx.restSec}s
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStartCustomExercise(cx)}
                            className="px-2.5 py-1 rounded-lg bg-[#EAF4F0] text-[#154C3D] text-[10px] font-bold"
                          >
                            Preview
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomExercise(cx.id)}
                            className="p-1 rounded-lg text-[#9A7A68]"
                            aria-label="Delete custom exercise"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-[#608577]">Add your own gym or bodyweight moves with auto-timers and overload tracking.</p>
                )}
              </div>

              {/* Create Your Own Named Workout Plan */}
              <div className="bg-white border border-[#C2DCD2] rounded-3xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#0E2F26]">Custom Workout Plans</h3>
                  <button
                    type="button"
                    onClick={() => setShowNewPlan((v) => !v)}
                    className="px-2.5 py-1 rounded-full bg-[#1D7A5F] text-white text-[10px] font-bold flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> {showNewPlan ? 'Close' : 'New Plan'}
                  </button>
                </div>
                {showNewPlan ? (
                  <div className="rounded-2xl bg-[#F4FAF7] border border-[#C5DDD3] p-3 space-y-2">
                    <input
                      type="text"
                      value={npName}
                      onChange={(e) => setNpName(e.target.value)}
                      placeholder="Plan name (e.g. Upper Body, Home Calisthenics)"
                      className="w-full rounded-xl bg-white border border-[#C5DDD3] px-3 py-2 text-xs font-medium text-[#0E2F26] outline-none"
                    />
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="text"
                        value={npFocus}
                        onChange={(e) => setNpFocus(e.target.value)}
                        placeholder="Focus (e.g. Hypertrophy)"
                        className="rounded-xl bg-white border border-[#C5DDD3] px-3 py-2 text-xs text-[#0E2F26] outline-none"
                      />
                      <input
                        type="text"
                        value={npFirstEx}
                        onChange={(e) => setNpFirstEx(e.target.value)}
                        placeholder="First exercise (optional)"
                        className="rounded-xl bg-white border border-[#C5DDD3] px-3 py-2 text-xs text-[#0E2F26] outline-none"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {MUSCLE_GROUPS.map((m) => {
                        const sel = npMuscles.includes(m.id);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() =>
                              setNpMuscles((prev) =>
                                prev.includes(m.id)
                                  ? prev.length > 1 ? prev.filter((x) => x !== m.id) : prev
                                  : [...prev, m.id]
                              )
                            }
                            className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${
                              sel ? 'bg-[#0E2F26] border-[#0E2F26] text-[#7CE0B9]' : 'bg-white border-[#C5DDD3] text-[#3C6658]'
                            }`}
                          >
                            {m.label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['light', 'moderate', 'intense'] as const).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setNpIntensity(lvl)}
                          className={`py-1.5 rounded-xl text-[10px] font-bold capitalize border ${
                            npIntensity === lvl ? 'bg-[#1D7A5F] border-[#1D7A5F] text-white' : 'bg-white border-[#C5DDD3] text-[#3C6658]'
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={handleCreateCustomPlan}
                      className="w-full py-2 rounded-xl bg-[#0E2F26] text-[#7CE0B9] text-xs font-bold"
                    >
                      Create &amp; Customize Plan
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-[#608577]">
                    Build named workout plans, reorder exercises (↑/↓), and track PRs automatically.
                  </p>
                )}
              </div>

              {effectiveTemplates.map((tpl) => {
                const tplBurn = estimateWorkoutCalories(tpl.type, tpl.durationMin, tpl.intensity, profile.weightGoalKg || 68);
                const pips = tpl.intensity === 'intense' ? 3 : tpl.intensity === 'moderate' ? 2 : 1;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => startTemplateById(tpl.id)}
                    className="w-full bg-white border border-[#C2DCD2] rounded-3xl p-4 text-left space-y-2.5 active:scale-[0.99] transition-transform"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="font-display font-bold text-base text-[#0E2F26]">{tpl.name}</h3>
                          {tpl.id.startsWith('custom_plan_') && (
                            <span className="px-1.5 py-0.5 rounded-full bg-[#FFF4E4] border border-[#E8C698] text-[#8E4C14] text-[9px] font-bold">
                              Custom
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-full bg-[#EAF4F0] text-[#154C3D] text-[10px] font-bold">
                            {tpl.durationMin}m
                          </span>
                        </div>
                        <p className="text-[11px] text-[#557B6D] truncate">
                          {tpl.focus} · {tpl.exercises.length} exercises · ~{tplBurn} kcal
                        </p>
                      </div>
                      <div className="w-9 h-9 rounded-full bg-[#0E2F26] text-[#7CE0B9] flex items-center justify-center shrink-0">
                        <ChevronRight className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1">
                        {tpl.muscles.map((m) => (
                          <span key={m} className="px-2 py-0.5 rounded-full bg-[#F2F7F5] border border-[#D4E6DF] text-[10px] font-bold capitalize text-[#2C5B4B]">
                            {m}
                          </span>
                        ))}
                      </div>
                      <div className="flex items-center gap-1 shrink-0" aria-label={`Intensity ${tpl.intensity}`}>
                        {[1, 2, 3].map((idx) => (
                          <span
                            key={idx}
                            className={`w-2.5 h-1.5 rounded-full ${
                              idx <= pips
                                ? pips === 3 ? 'bg-[#E27A46]' : 'bg-[#1D7A5F]'
                                : 'bg-[#DCEAE4]'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  </button>
                );
              })}
            </motion.section>
          )}

          {activeTab === 'log' && (
            <motion.section
              key="log"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="bg-white border border-[#C2DCD2] rounded-3xl p-4 space-y-3.5"
            >
              <div className="grid grid-cols-4 gap-2">
                {WORKOUT_TYPES.map((w) => {
                  const Icon = w.icon;
                  const active = type === w.id;
                  return (
                    <motion.button
                      key={w.id}
                      type="button"
                      whileTap={{ scale: 0.92 }}
                      onClick={() => setType(w.id)}
                      className={`rounded-2xl py-2.5 px-1 flex flex-col items-center gap-1 border transition-colors ${
                        active
                          ? 'bg-[#0E2F26] border-[#0E2F26] text-[#7CE0B9]'
                          : 'bg-[#F4FAF7] border-[#CEE2DA] text-[#1D7A5F]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span className="text-[10px] font-bold">{w.label}</span>
                    </motion.button>
                  );
                })}
              </div>

              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Session name (e.g. Push Day, Evening Run)"
                className="w-full rounded-xl bg-[#F4FAF7] border border-[#CEE2DA] px-3 py-2 text-xs font-medium text-[#0E2F26] outline-none focus:border-[#1D7A5F]"
              />

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="flex items-center gap-1 text-[#3C6658]">
                    <Clock className="w-3.5 h-3.5" /> Duration: {durationMin} min
                  </span>
                  <span className="flex items-center gap-1 text-[#B56338]">
                    <Flame className="w-3.5 h-3.5" /> ~{estCalories} kcal
                  </span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={150}
                  step={5}
                  value={durationMin}
                  onChange={(e) => setDurationMin(parseInt(e.target.value, 10))}
                  className="w-full accent-[#0E2F26]"
                />
                <div className="grid grid-cols-4 gap-1.5">
                  {[15, 30, 45, 60].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDurationMin(m)}
                      className={`py-1 rounded-lg text-[10px] font-bold border ${
                        durationMin === m
                          ? 'bg-[#0E2F26] border-[#0E2F26] text-white'
                          : 'bg-[#F4FAF7] border-[#CEE2DA] text-[#1D7A5F]'
                      }`}
                    >
                      {m} min
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(['light', 'moderate', 'intense'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setIntensity(lvl)}
                    className={`py-2 rounded-xl text-[11px] font-bold capitalize border ${
                      intensity === lvl
                        ? lvl === 'intense'
                          ? 'bg-[#E27A46] border-[#E27A46] text-white'
                          : 'bg-[#1D7A5F] border-[#1D7A5F] text-white'
                        : 'bg-[#F4FAF7] border-[#CEE2DA] text-[#3C6658]'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={handleQuickLog}
                className="w-full py-3 rounded-2xl bg-[#0E2F26] text-[#7CE0B9] text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform disabled:opacity-60"
              >
                <Plus className="w-4 h-4" /> {saving ? 'Saving...' : 'Log Workout (+35 XP)'}
              </button>
            </motion.section>
          )}

          {activeTab === 'stats' && (
            <motion.section
              key="stats"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-3.5"
            >
              {/* Personal Records Shelf */}
              <div className="bg-white border border-[#C2DCD2] rounded-3xl p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-[#C86D3B]" />
                  <h3 className="text-sm font-bold text-[#0E2F26]">Personal Records</h3>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-2xl bg-[#F4FAF7] border border-[#DCEAE4] p-3">
                    <p className="text-[10px] font-bold uppercase text-[#567D6E]">Longest Session</p>
                    <p className="font-display font-bold text-xl text-[#0E2F26] mt-0.5">{prs.longestMin}m</p>
                  </div>
                  <div className="rounded-2xl bg-[#FFF6EE] border border-[#F0D6C0] p-3">
                    <p className="text-[10px] font-bold uppercase text-[#9E5228]">Peak Burn</p>
                    <p className="font-display font-bold text-xl text-[#9E4018] mt-0.5">{prs.maxCalories} kcal</p>
                  </div>
                  <div className="rounded-2xl bg-[#F4FAF7] border border-[#DCEAE4] p-3">
                    <p className="text-[10px] font-bold uppercase text-[#567D6E]">Best Streak</p>
                    <p className="font-display font-bold text-xl text-[#0E2F26] mt-0.5">{prs.bestStreak}d</p>
                  </div>
                  <div className="rounded-2xl bg-[#F4FAF7] border border-[#DCEAE4] p-3">
                    <p className="text-[10px] font-bold uppercase text-[#567D6E]">Total Trained</p>
                    <p className="font-display font-bold text-xl text-[#0E2F26] mt-0.5">{prs.totalHours} hrs</p>
                  </div>
                </div>
              </div>

              {/* Lift PR Trophy Shelf */}
              {exercisePrs.length > 0 && (
                <div className="bg-white border border-[#C2DCD2] rounded-3xl p-4 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#C86D3B]" />
                    <h3 className="text-sm font-bold text-[#0E2F26]">Lift PR Trophies</h3>
                  </div>
                  <div className="divide-y divide-[#E4EFEA]">
                    {exercisePrs.slice(0, 8).map((pr) => (
                      <div key={pr.exerciseName} className="py-2 flex items-center justify-between text-xs">
                        <div className="min-w-0">
                          <p className="font-bold text-[#0E2F26] truncate">{pr.exerciseName}</p>
                          <p className="text-[10px] text-[#557B6D]">
                            {pr.weightKg} kg × {pr.reps} · {pr.date}
                          </p>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-[#FFF4E4] border border-[#E8C698] text-[#8E4C14] text-[10px] font-bold shrink-0">
                          {pr.reason === '1RM' ? `1RM ${pr.estimated1Rm}kg` : `${pr.reps} reps PR`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tap-to-Inspect 10-Week Heatmap */}
              <div className="bg-white border border-[#C2DCD2] rounded-3xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#0E2F26]">10-Week Grid</h3>
                  <span className="text-[10px] font-semibold text-[#557B6D]">Tap any square</span>
                </div>
                <div className="grid grid-cols-10 gap-1.5">
                  {heatmap.map((cell) => (
                    <motion.button
                      key={cell.date}
                      type="button"
                      whileTap={{ scale: 0.85 }}
                      onClick={() => setSelectedCell(cell)}
                      className={`aspect-square rounded-[5px] border ${
                        selectedCell?.date === cell.date ? 'border-[#0E2F26]' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: HEATMAP_COLORS[cell.level] }}
                      aria-label={`${cell.date} ${cell.minutes} minutes`}
                    />
                  ))}
                </div>
                {selectedCell && (
                  <div className="rounded-xl bg-[#EAF4F0] px-3 py-2 text-[11px] text-[#154C3D] flex items-center justify-between">
                    <span className="font-bold truncate pr-2">
                      {selectedCell.date}:{' '}
                      {selectedCell.titles.length > 0 ? selectedCell.titles.join(', ') : 'Rest day'}
                    </span>
                    <span className="font-semibold shrink-0">
                      {selectedCell.minutes > 0 ? `${selectedCell.minutes}m · ${selectedCell.calories} kcal` : '0m'}
                    </span>
                  </div>
                )}
              </div>

              {/* Progressive Overload Best 1RM Tracker */}
              {best1Rms.length > 0 && (
                <div className="bg-white border border-[#C2DCD2] rounded-3xl p-4 space-y-2.5">
                  <h3 className="text-sm font-bold text-[#0E2F26]">Strength Progress (Est. 1RM)</h3>
                  <div className="divide-y divide-[#E4EFEA]">
                    {best1Rms.map((item) => (
                      <div key={item.name} className="py-2 flex items-center justify-between text-xs">
                        <div className="min-w-0">
                          <p className="font-bold text-[#0E2F26] truncate">{item.name}</p>
                          <p className="text-[10px] text-[#557B6D]">
                            Last: {item.lastWeight} kg × {item.lastReps}
                          </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-[#EAF4F0] text-[#154C3D] text-[11px] font-bold shrink-0">
                          {item.best1Rm} kg
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* History List */}
              <div className="bg-white border border-[#C2DCD2] rounded-3xl p-4 space-y-2">
                <h3 className="text-sm font-bold text-[#0E2F26]">Recent Sessions</h3>
                {workouts.length === 0 ? (
                  <EmptyState
                    icon={Dumbbell}
                    tone="sage"
                    title="No workouts logged yet"
                    description="Start a guided plan or tap a muscle zone to train."
                    actionLabel="Go to Train"
                    onAction={() => setActiveTab('train')}
                  />
                ) : (
                  <div className="divide-y divide-[#E4EFEA]">
                    {workouts.slice(0, 30).map((w) => (
                      <div key={w.id} className="py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#0E2F26] truncate">{w.title}</p>
                          <p className="text-[10px] text-[#567D6E]">
                            {w.date} · {w.durationMin}m · <span className="capitalize">{w.intensity}</span>
                            {w.note ? ` · ${w.note}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-bold text-[#B56338]">{w.caloriesEst} kcal</span>
                          <button
                            type="button"
                            onClick={() => handleDeleteWorkout(w.id)}
                            className="p-1.5 rounded-lg text-[#9A7A68] hover:bg-[#FAF1EC]"
                            aria-label="Delete workout"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </main>
      <BottomNav />
    </div>
  );
}
