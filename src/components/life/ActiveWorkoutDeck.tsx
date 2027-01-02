'use client';

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Flag,
  Pause,
  Pencil,
  Play,
  Plus,
  SkipForward,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import { CircularProgress } from '@/components/CircularProgress';
import {
  estimateWorkoutCalories,
  MUSCLE_GROUPS,
  type MuscleGroupId,
  type WorkoutTemplate,
  type WorkoutTemplateExercise,
} from '@/lib/workoutStats';
import {
  computeProgressiveOverload,
  detectSetPr,
  inferDemoKindFromMuscle,
  loadCustomExercises,
  loadExerciseHistory,
  parseSetReps,
  saveCustomExercises,
  saveExercisePr,
  saveExerciseSetLogs,
  toTemplateExercise,
  type CustomExerciseItem,
  type ExerciseSetLog,
  type SetEffort,
} from '@/lib/workoutAdaptive';
import { workoutAudio } from '@/lib/workoutAudio';
import { generateId, nowISO } from '@/lib/db';
import toast from 'react-hot-toast';

interface ActiveWorkoutDeckProps {
  template: WorkoutTemplate;
  weightKg: number;
  onCancel: () => void;
  onCustomExerciseAdded?: (items: CustomExerciseItem[]) => void;
  onExercisesChange?: (planId: string, exercises: WorkoutTemplateExercise[]) => void;
  onFinish: (result: {
    durationMin: number;
    caloriesEst: number;
    completedSets: number;
    totalSets: number;
    prCount: number;
    cleanRests: number;
  }) => void;
}

type Phase = 'ready' | 'work' | 'breathe' | 'rest';

const BREATHE_PAUSE_SEC = 5;

/**
 * Calm, user-paced workout deck:
 *  - Starts in 'ready' state (timer NEVER starts until you tap "Start Set 1")
 *  - Comfortably paced work timers (60–70s strength)
 *  - After every set: 5s 'breathe' pause BEFORE the REST timer starts
 *  - Rest timer counts down calmly and then moves to next Set / next Exercise
 */
export function ActiveWorkoutDeck({
  template,
  weightKg,
  onCancel,
  onCustomExerciseAdded,
  onExercisesChange,
  onFinish,
}: ActiveWorkoutDeckProps) {
  const [exercises, setExercises] = useState<WorkoutTemplateExercise[]>(() => [...template.exercises]);
  const [savedCustom, setSavedCustom] = useState<CustomExerciseItem[]>([]);
  const [showAddEx, setShowAddEx] = useState(false);
  const [showEditEx, setShowEditEx] = useState(false);
  const [editName, setEditName] = useState('');
  const [editSets, setEditSets] = useState(3);
  const [editReps, setEditReps] = useState(10);
  const [editWorkSec, setEditWorkSec] = useState(55);
  const [editRestSec, setEditRestSec] = useState(60);
  const [newName, setNewName] = useState('');
  const [newMuscle, setNewMuscle] = useState<MuscleGroupId>(template.muscles[0] || 'chest');
  const [newSets, setNewSets] = useState(3);
  const [newReps, setNewReps] = useState(10);
  const [newWorkSec, setNewWorkSec] = useState(55);
  const [newRestSec, setNewRestSec] = useState(60);

  const firstWork = exercises[0]?.workSec || 60;
  const [exIdx, setExIdx] = useState(0);
  const [setIdx, setSetIdx] = useState(0);
  const [phase, setPhase] = useState<Phase>('ready');
  const [phaseTotalSec, setPhaseTotalSec] = useState(firstWork);
  const [phaseRemaining, setPhaseRemaining] = useState(firstWork);
  const [running, setRunning] = useState(false); // Never auto-starts on open!
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [doneMap, setDoneMap] = useState<Record<string, boolean>>({});
  const [weightsMap, setWeightsMap] = useState<Record<string, number>>({});
  const [repsMap, setRepsMap] = useState<Record<string, number>>({});
  const [effortMap, setEffortMap] = useState<Record<string, SetEffort>>({});
  const [historyLogs, setHistoryLogs] = useState<ExerciseSetLog[]>([]);
  const [prBanner, setPrBanner] = useState<string | null>(null);
  const [prCount, setPrCount] = useState(0);
  const [cleanRests, setCleanRests] = useState(0);

  useEffect(() => {
    setHistoryLogs(loadExerciseHistory());
    setSavedCustom(loadCustomExercises());
  }, []);

  const totalSets = exercises.reduce((s, e) => s + e.setCount, 0);
  const completedSets = Object.values(doneMap).filter(Boolean).length;
  const curEx = exercises[exIdx] || exercises[0];

  const getNextPointer = (fromEx: number, fromSet: number): { nextEx: number; nextSet: number } | null => {
    const ex = exercises[fromEx];
    if (!ex) return null;
    if (fromSet + 1 < ex.setCount) return { nextEx: fromEx, nextSet: fromSet + 1 };
    if (fromEx + 1 < exercises.length) return { nextEx: fromEx + 1, nextSet: 0 };
    return null;
  };

  const finishSession = (extraDoneKey?: string) => {
    const finalDone = extraDoneKey ? { ...doneMap, [extraDoneKey]: true } : doneMap;
    const countDone = Object.values(finalDone).filter(Boolean).length;
    const mins = Math.max(1, Math.round(elapsedSec / 60));
    const cal = estimateWorkoutCalories(template.type, Math.max(mins, 5), template.intensity, weightKg);
    onFinish({
      durationMin: Math.max(mins, Math.round((countDone / Math.max(1, totalSets)) * template.durationMin) || mins),
      caloriesEst: cal,
      completedSets: countDone,
      totalSets,
      prCount,
      cleanRests,
    });
  };

  const completeCurrentSet = () => {
    const key = `${exIdx}_${setIdx}`;
    const overloadNow = computeProgressiveOverload(curEx.name, historyLogs);
    const chosenWeight = weightsMap[key] ?? overloadNow.nextWeightKg;
    const chosenReps = repsMap[key] ?? overloadNow.nextReps;
    const chosenEffort: SetEffort = effortMap[key] ?? 'good';

    const dateIso = new Date().toISOString().slice(0, 10);
    const setLog: ExerciseSetLog = {
      exerciseName: curEx.name,
      weightKg: chosenWeight,
      reps: chosenReps,
      effort: chosenEffort,
      date: dateIso,
      ts: Date.now(),
    };
    const prHit = detectSetPr(curEx.name, chosenWeight, chosenReps, historyLogs, dateIso);
    if (prHit) {
      saveExercisePr(prHit);
      setPrCount((c) => c + 1);
      setPrBanner(
        prHit.reason === '1RM'
          ? `New PR · Est. 1RM ${prHit.estimated1Rm} kg`
          : `New PR · ${prHit.reps} reps @ ${prHit.weightKg} kg`
      );
      toast.success(`New PR on ${curEx.name}!`);
    }
    saveExerciseSetLogs([setLog]);
    setHistoryLogs((prev) => [setLog, ...prev]);

    setDoneMap((prev) => ({ ...prev, [key]: true }));
    workoutAudio.setTick();

    const nxt = getNextPointer(exIdx, setIdx);
    if (!nxt) {
      setRunning(false);
      finishSession(key);
      return;
    }

    // Gentle 5-second pause before starting the rest timer
    setPhase('breathe');
    setPhaseTotalSec(BREATHE_PAUSE_SEC);
    setPhaseRemaining(BREATHE_PAUSE_SEC);
    setRunning(true);
  };

  const startRestPhase = () => {
    const nxt = getNextPointer(exIdx, setIdx);
    if (!nxt) {
      setRunning(false);
      finishSession();
      return;
    }
    if (curEx.restSec > 0) {
      setPhase('rest');
      setPhaseTotalSec(curEx.restSec);
      setPhaseRemaining(curEx.restSec);
      setRunning(true);
    } else {
      advanceToNextSet();
    }
  };

  const advanceToNextSet = () => {
    const nxt = getNextPointer(exIdx, setIdx);
    if (!nxt) {
      setRunning(false);
      finishSession();
      return;
    }
    const nextExObj = exercises[nxt.nextEx];
    workoutAudio.restDone();
    setExIdx(nxt.nextEx);
    setSetIdx(nxt.nextSet);
    setPhase('work');
    setPhaseTotalSec(nextExObj.workSec);
    setPhaseRemaining(nextExObj.workSec);
    setRunning(autoAdvance);
  };

  // Ticker — only ticks when explicitly started
  useEffect(() => {
    if (!running || phase === 'ready') return;
    const id = window.setInterval(() => {
      if (phase !== 'breathe') {
        setElapsedSec((s) => s + 1);
      }
      setPhaseRemaining((rem) => {
        if (rem <= 4 && rem > 1 && phase !== 'breathe') workoutAudio.countdownTick();
        if (rem <= 1) return 0;
        return rem - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, phase]);

  // Smooth phase transitions when countdown reaches 0
  useEffect(() => {
    if (!running || phaseRemaining !== 0) return;
    if (phase === 'work') {
      completeCurrentSet();
    } else if (phase === 'breathe') {
      startRestPhase();
    } else if (phase === 'rest') {
      setCleanRests((c) => c + 1);
      advanceToNextSet();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phaseRemaining, running, phase]);

  const jumpToExercise = (idx: number) => {
    const safeIdx = Math.max(0, Math.min(exercises.length - 1, idx));
    const target = exercises[safeIdx];
    setExIdx(safeIdx);
    setSetIdx(0);
    setShowEditEx(false);
    setPrBanner(null);
    setPhase('ready');
    setPhaseTotalSec(target.workSec);
    setPhaseRemaining(target.workSec);
    setRunning(false);
  };

  const openEditCurrent = () => {
    if (showEditEx) {
      setShowEditEx(false);
      return;
    }
    setEditName(curEx.name);
    setEditSets(curEx.setCount);
    setEditReps(parseSetReps(curEx.sets, 10));
    setEditWorkSec(curEx.workSec);
    setEditRestSec(curEx.restSec);
    setShowEditEx(true);
  };

  const handleSaveEditCurrent = () => {
    const trimmed = editName.trim();
    if (!trimmed) {
      toast.error('Exercise name cannot be empty');
      return;
    }
    const safeSets = Math.max(1, Math.min(8, Math.round(editSets || 3)));
    const safeReps = Math.max(1, Math.min(100, Math.round(editReps || 10)));
    const safeWork = Math.max(15, Math.min(180, Math.round(editWorkSec || 55)));
    const safeRest = Math.max(0, Math.min(240, Math.round(editRestSec || 60)));
    const isTimed = /s$/i.test(curEx.sets.trim());
    const updatedEx: WorkoutTemplateExercise = {
      ...curEx,
      name: trimmed,
      setCount: safeSets,
      sets: isTimed ? `${safeSets} × ${safeReps}s` : `${safeSets} × ${safeReps}`,
      workSec: safeWork,
      restSec: safeRest,
    };
    const nextList = exercises.map((ex, i) => (i === exIdx ? updatedEx : ex));
    setExercises(nextList);
    onExercisesChange?.(template.id, nextList);
    if (setIdx >= safeSets) setSetIdx(safeSets - 1);
    if (phase === 'ready') {
      setPhaseTotalSec(safeWork);
      setPhaseRemaining(safeWork);
    }
    setShowEditEx(false);
    toast.success(`Updated ${trimmed}`);
  };

  const handleDeleteCurrent = () => {
    if (exercises.length <= 1) {
      toast.error('Keep at least 1 exercise in the session');
      return;
    }
    const removedName = curEx.name;
    const nextList = exercises.filter((_, i) => i !== exIdx);
    const nextIdx = Math.min(exIdx, nextList.length - 1);
    const nextTarget = nextList[nextIdx];
    setExercises(nextList);
    onExercisesChange?.(template.id, nextList);
    setExIdx(nextIdx);
    setSetIdx(0);
    setShowEditEx(false);
    setPhase('ready');
    setPhaseTotalSec(nextTarget.workSec);
    setPhaseRemaining(nextTarget.workSec);
    setRunning(false);
    toast.success(`Removed ${removedName}`);
  };

  const handleAddSessionExercise = () => {
    const trimmed = newName.trim();
    if (!trimmed) {
      toast.error('Enter an exercise name');
      return;
    }
    const item: CustomExerciseItem = {
      id: generateId(),
      name: trimmed,
      muscle: newMuscle,
      setCount: Math.max(1, Math.min(8, newSets)),
      targetReps: Math.max(1, Math.min(50, newReps)),
      workSec: Math.max(15, Math.min(180, newWorkSec)),
      restSec: Math.max(0, Math.min(240, newRestSec)),
      demoKind: inferDemoKindFromMuscle(trimmed, newMuscle),
      createdAt: nowISO(),
    };
    const nextEx = toTemplateExercise(item);
    const nextList = [...exercises, nextEx];
    setExercises(nextList);
    onExercisesChange?.(template.id, nextList);

    // Also persist to My Exercises (avoid exact-name duplicates)
    const exists = savedCustom.some((x) => x.name.trim().toLowerCase() === trimmed.toLowerCase());
    if (!exists) {
      const updated = [item, ...savedCustom];
      setSavedCustom(updated);
      saveCustomExercises(updated);
      onCustomExerciseAdded?.(updated);
    }

    setNewName('');
    setShowAddEx(false);
    toast.success(`Added ${item.name} to session`);
  };

  const handleQuickAddSaved = (item: CustomExerciseItem) => {
    const nextList = [...exercises, toTemplateExercise(item)];
    setExercises(nextList);
    onExercisesChange?.(template.id, nextList);
    toast.success(`Added ${item.name} to session`);
  };

  const availableSaved = savedCustom.filter(
    (s) => !exercises.some((e) => e.name.trim().toLowerCase() === s.name.trim().toLowerCase())
  );

  const nextPtr = getNextPointer(exIdx, setIdx);
  const upNextLabel = nextPtr
    ? `${exercises[nextPtr.nextEx].name} · Set ${nextPtr.nextSet + 1}`
    : 'Finish Workout!';

  const ringPct = phaseTotalSec > 0 ? Math.max(0, Math.min(100, Math.round((phaseRemaining / phaseTotalSec) * 100))) : 0;
  const progressPct = totalSets > 0 ? Math.round((completedSets / totalSets) * 100) : 0;
  const liveCalories = estimateWorkoutCalories(template.type, Math.max(1, elapsedSec / 60), template.intensity, weightKg);

  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const activeKey = `${exIdx}_${setIdx}`;
  const curOverload = computeProgressiveOverload(curEx.name, historyLogs);
  const curEffort: SetEffort = effortMap[activeKey] ?? 'good';

  const phaseColor =
    phase === 'rest' ? '#E27A46' : phase === 'breathe' ? '#F0B95A' : '#7CE0B9';
  const phaseBoxStyle =
    phase === 'rest'
      ? 'bg-[#3F2316] border-[#E27A46]'
      : phase === 'breathe'
        ? 'bg-[#3B2E14] border-[#F0B95A]'
        : 'bg-[#12382D] border-[#256653]';

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 8 }}
      className="bg-[#0E2F26] text-white rounded-3xl p-4 space-y-3 border border-[#1E5647]"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#7CE0B9]">
              {phase === 'ready'
                ? `Ready · Set ${setIdx + 1}/${curEx.setCount}`
                : phase === 'work'
                  ? `Working · Set ${setIdx + 1}/${curEx.setCount}`
                  : phase === 'breathe'
                    ? 'Set done · Catch breath'
                    : 'Resting · Recover'}
            </span>
            <button
              type="button"
              onClick={() => setAutoAdvance((v) => !v)}
              className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${
                autoAdvance ? 'bg-[#1D7A5F] border-[#42B38F] text-white' : 'bg-white/10 border-white/20 text-[#CBECE0]'
              }`}
            >
              Auto {autoAdvance ? 'ON' : 'OFF'}
            </button>
          </div>
          <h3 className="font-display font-bold text-lg truncate">{template.name}</h3>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="p-2 rounded-xl bg-white/10 text-[#CBECE0] active:scale-95"
          aria-label="Cancel session"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Live Metrics */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl bg-white/10 px-2 py-1.5 text-center">
          <p className="text-[9px] uppercase font-bold text-[#9ED4C1]">Elapsed</p>
          <p className="font-display font-bold text-sm tabular-nums">{fmt(elapsedSec)}</p>
        </div>
        <div className="rounded-2xl bg-white/10 px-2 py-1.5 text-center">
          <p className="text-[9px] uppercase font-bold text-[#9ED4C1]">Sets</p>
          <p className="font-display font-bold text-sm tabular-nums">{completedSets}/{totalSets}</p>
        </div>
        <div className="rounded-2xl bg-white/10 px-2 py-1.5 text-center">
          <p className="text-[9px] uppercase font-bold text-[#9ED4C1]">Burn</p>
          <p className="font-display font-bold text-sm text-[#F5BE98] tabular-nums inline-flex items-center gap-0.5">
            <Flame className="w-3 h-3" /> {liveCalories}
          </p>
        </div>
      </div>

      {/* Session Progress Bar */}
      <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
        <motion.div
          animate={{ width: `${progressPct}%` }}
          transition={{ type: 'spring', stiffness: 260, damping: 28 }}
          className="h-full rounded-full bg-[#7CE0B9]"
        />
      </div>

      {/* Calm Paced Radial Timer */}
      <div className={`rounded-2xl p-3 flex items-center gap-3 border transition-colors ${phaseBoxStyle}`}>
        <CircularProgress
          value={ringPct}
          size={78}
          strokeWidth={7}
          color={phaseColor}
          trackColor="rgba(255,255,255,0.16)"
        >
          <span className="font-display font-bold text-lg text-white tabular-nums">
            {fmt(phaseRemaining)}
          </span>
          <span className="text-[8px] font-bold uppercase text-[#CBECE0]">
            {phase === 'ready' ? 'Ready' : phase === 'breathe' ? 'Pause' : phase === 'rest' ? 'Rest' : 'Work'}
          </span>
        </CircularProgress>

        <div className="flex-1 min-w-0 space-y-2">
          <div>
            <p className="text-[10px] font-bold uppercase text-[#9ED4C1] flex items-center gap-1">
              <Timer className="w-3 h-3" />{' '}
              {phase === 'ready'
                ? 'Tap Start when ready'
                : phase === 'breathe'
                  ? `Rest (${curEx.restSec}s) starts in ${phaseRemaining}s`
                  : phase === 'rest'
                    ? 'Up Next'
                    : 'Active Exercise'}
            </p>
            <p className="text-xs font-bold text-white truncate">
              {phase === 'rest' || phase === 'breathe'
                ? upNextLabel
                : `${curEx.name} · Set ${setIdx + 1}`}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {phase === 'ready' ? (
              <button
                type="button"
                onClick={() => {
                  setPhase('work');
                  setRunning(true);
                }}
                className="flex-1 py-2 px-3 rounded-xl bg-[#7CE0B9] text-[#0E2F26] text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95"
              >
                <Play className="w-3.5 h-3.5" /> Start Set {setIdx + 1}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setRunning((r) => !r)}
                  className="px-3 py-1.5 rounded-xl bg-white text-[#0E2F26] text-[11px] font-bold flex items-center gap-1 active:scale-95"
                >
                  {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {running ? 'Pause' : 'Resume'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPhaseTotalSec((t) => Math.max(t, phaseRemaining + 15));
                    setPhaseRemaining((r) => r + 15);
                  }}
                  className="px-2 py-1.5 rounded-xl bg-white/15 text-white text-[11px] font-bold flex items-center"
                  aria-label="Add 15 seconds"
                >
                  <Plus className="w-3 h-3" />15s
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (phase === 'work') completeCurrentSet();
                    else if (phase === 'breathe') startRestPhase();
                    else advanceToNextSet();
                  }}
                  className="flex-1 py-1.5 px-2 rounded-xl bg-[#7CE0B9] text-[#0E2F26] text-[11px] font-bold flex items-center justify-center gap-1 active:scale-95"
                >
                  {phase === 'work' ? (
                    <>
                      <Check className="w-3.5 h-3.5" /> Done
                    </>
                  ) : phase === 'breathe' ? (
                    <>
                      <SkipForward className="w-3.5 h-3.5" /> Rest
                    </>
                  ) : (
                    <>
                      <SkipForward className="w-3.5 h-3.5" /> Next
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Exercise Card */}
      <AnimatePresence mode="wait">
        <motion.div
          key={`${curEx.name}-${exIdx}`}
          initial={{ opacity: 0, x: 14 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -14 }}
          transition={{ duration: 0.2 }}
        >
          <div className="bg-white text-[#153B30] rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase text-[#568070]">
                  Exercise {exIdx + 1} of {exercises.length}
                </p>
                <h4 className="font-display font-bold text-base leading-tight truncate">{curEx.name}</h4>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <span className="px-2 py-1 rounded-full bg-[#EAF4F0] text-[#154C3D] text-[10px] font-bold">
                  {curEx.sets}
                </span>
                <button
                  type="button"
                  onClick={openEditCurrent}
                  className={`p-1.5 rounded-lg border ${showEditEx ? 'bg-[#0E2F26] border-[#0E2F26] text-[#7CE0B9]' : 'bg-[#F4FAF7] border-[#D4E6DF] text-[#154C3D]'}`}
                  aria-label="Edit exercise"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleDeleteCurrent}
                  className="p-1.5 rounded-lg bg-[#FDF3EE] border border-[#F0D6C9] text-[#A24B24]"
                  aria-label="Delete exercise from session"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {showEditEx && (
              <div className="rounded-xl bg-[#F4FAF7] border border-[#BBD6CA] p-2.5 space-y-2">
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Exercise name"
                  className="w-full rounded-lg bg-white border border-[#C5DDD3] px-2.5 py-1.5 text-xs font-medium text-[#0E2F26] outline-none"
                />
                <div className="grid grid-cols-4 gap-1.5 text-[10px] font-bold text-[#3C6658]">
                  <label className="space-y-0.5">
                    <span>Sets</span>
                    <input type="number" min={1} max={8} value={editSets} onChange={(e) => setEditSets(Number(e.target.value) || 3)} className="w-full rounded-lg bg-white border border-[#C5DDD3] px-1.5 py-1 text-xs text-[#0E2F26] outline-none" />
                  </label>
                  <label className="space-y-0.5">
                    <span>Reps</span>
                    <input type="number" min={1} max={100} value={editReps} onChange={(e) => setEditReps(Number(e.target.value) || 10)} className="w-full rounded-lg bg-white border border-[#C5DDD3] px-1.5 py-1 text-xs text-[#0E2F26] outline-none" />
                  </label>
                  <label className="space-y-0.5">
                    <span>Work(s)</span>
                    <input type="number" min={15} max={180} value={editWorkSec} onChange={(e) => setEditWorkSec(Number(e.target.value) || 55)} className="w-full rounded-lg bg-white border border-[#C5DDD3] px-1.5 py-1 text-xs text-[#0E2F26] outline-none" />
                  </label>
                  <label className="space-y-0.5">
                    <span>Rest(s)</span>
                    <input type="number" min={0} max={240} value={editRestSec} onChange={(e) => setEditRestSec(Number(e.target.value) || 60)} className="w-full rounded-lg bg-white border border-[#C5DDD3] px-1.5 py-1 text-xs text-[#0E2F26] outline-none" />
                  </label>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowEditEx(false)}
                    className="px-3 py-1.5 rounded-lg bg-white border border-[#C5DDD3] text-[10px] font-bold text-[#3C6658]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveEditCurrent}
                    className="flex-1 py-1.5 rounded-lg bg-[#0E2F26] text-[#7CE0B9] text-[10px] font-bold"
                  >
                    Save Changes
                  </button>
                </div>
              </div>
            )}

            {/* Progressive Overload Hint + Live PR Celebration */}
            {prBanner && (
              <div className="px-2.5 py-1.5 rounded-xl bg-[#FFF4E4] border border-[#E8B87D] text-[#8E4C14] text-[10px] font-bold flex items-center justify-between">
                <span>{prBanner}</span>
                <span>Saved to Trophies</span>
              </div>
            )}
            <div className="flex items-center justify-between text-[10px] px-2.5 py-1.5 rounded-xl bg-[#E9F6F0] border border-[#C2E3D4] text-[#14553F] font-semibold">
              <span>
                {curOverload.lastWeightKg !== null
                  ? `Last: ${curOverload.lastWeightKg}kg × ${curOverload.lastReps}`
                  : 'Baseline set'}
              </span>
              <span className="font-bold text-[#0E2F26]">{curOverload.deltaLabel}</span>
            </div>

            {/* Active Set Weight (kg) & Reps Row */}
            <div className="flex items-center gap-2 rounded-xl bg-[#F4FAF7] border border-[#C5DDD3] px-3 py-2">
              <span className="text-[11px] font-bold text-[#154C3D] shrink-0">Set {setIdx + 1}</span>
              <input
                type="number"
                min={0}
                max={400}
                step={0.5}
                value={weightsMap[activeKey] ?? curOverload.nextWeightKg}
                onChange={(e) => setWeightsMap((p) => ({ ...p, [activeKey]: Math.max(0, Number(e.target.value) || 0) }))}
                className="w-14 rounded-lg bg-white border border-[#C5DDD3] px-1.5 py-1 text-xs font-bold text-center text-[#0E2F26] outline-none"
                aria-label="Weight in kg"
              />
              <span className="text-[10px] font-semibold text-[#557B6D]">kg</span>
              <input
                type="number"
                min={1}
                max={100}
                value={repsMap[activeKey] ?? curOverload.nextReps}
                onChange={(e) => setRepsMap((p) => ({ ...p, [activeKey]: Math.max(1, Number(e.target.value) || 1) }))}
                className="w-12 rounded-lg bg-white border border-[#C5DDD3] px-1.5 py-1 text-xs font-bold text-center text-[#0E2F26] outline-none"
                aria-label="Reps"
              />
              <span className="text-[10px] font-semibold text-[#557B6D]">reps</span>
              <button
                type="button"
                onClick={completeCurrentSet}
                className="ml-auto px-2.5 py-1 rounded-lg bg-[#1D7A5F] text-white text-[10px] font-bold"
              >
                Log Set
              </button>
            </div>

            {/* Effort Feedback */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-semibold text-[#557B6D] mr-1">Felt:</span>
              {([
                { id: 'easy', label: 'Easy (+kg)' },
                { id: 'good', label: 'Good (+rep)' },
                { id: 'hard', label: 'Hard (Hold)' },
              ] as Array<{ id: SetEffort; label: string }>).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setEffortMap((p) => ({ ...p, [activeKey]: opt.id }))}
                  className={`flex-1 py-1 rounded-lg text-[10px] font-bold border transition-colors ${
                    curEffort === opt.id
                      ? opt.id === 'hard'
                        ? 'bg-[#E27A46] border-[#E27A46] text-white'
                        : 'bg-[#0E2F26] border-[#0E2F26] text-[#7CE0B9]'
                      : 'bg-[#F4FAF7] border-[#D4E6DF] text-[#497062]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Set Dots */}
            <div className="flex gap-1.5">
              {Array.from({ length: curEx.setCount }).map((_, i) => {
                const done = Boolean(doneMap[`${exIdx}_${i}`]);
                const cur = i === setIdx;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setSetIdx(i);
                      setPhase('ready');
                      setPhaseTotalSec(curEx.workSec);
                      setPhaseRemaining(curEx.workSec);
                      setRunning(false);
                    }}
                    className={`flex-1 h-2 rounded-full transition-colors ${
                      done ? 'bg-[#1D7A5F]' : cur ? 'bg-[#E27A46]' : 'bg-[#DCEAE4]'
                    }`}
                    aria-label={`Jump to set ${i + 1}`}
                  />
                );
              })}
            </div>

            {/* Prev / Dots / Next */}
            <div className="flex items-center justify-between pt-0.5">
              <button
                type="button"
                disabled={exIdx === 0}
                onClick={() => jumpToExercise(exIdx - 1)}
                className="px-2.5 py-1 rounded-xl bg-[#EAF4F0] text-[#154C3D] text-[11px] font-bold flex items-center gap-0.5 disabled:opacity-35"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              <div className="flex gap-1.5 flex-wrap justify-center">
                {exercises.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => jumpToExercise(idx)}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === exIdx ? 'w-5 bg-[#0E2F26]' : 'w-1.5 bg-[#C5DDD3]'
                    }`}
                    aria-label={`Exercise ${idx + 1}`}
                  />
                ))}
              </div>
              <button
                type="button"
                disabled={exIdx >= exercises.length - 1}
                onClick={() => jumpToExercise(exIdx + 1)}
                className="px-2.5 py-1 rounded-xl bg-[#EAF4F0] text-[#154C3D] text-[11px] font-bold flex items-center gap-0.5 disabled:opacity-35"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Add Exercise Mid-Session */}
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => setShowAddEx((v) => !v)}
          className="w-full py-2.5 rounded-2xl bg-[#164236] border border-[#2C6B57] text-[#7CE0B9] text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98]"
        >
          <Plus className="w-3.5 h-3.5" /> {showAddEx ? 'Close Add Exercise' : 'Add Exercise to Session'}
        </button>

        {showAddEx && (
          <div className="rounded-2xl bg-[#102E25] border border-[#265D4B] p-3 space-y-2.5">
            {availableSaved.length > 0 && (
              <div className="space-y-1">
                <p className="text-[10px] font-bold uppercase text-[#9ED4C1]">From My Exercises</p>
                <div className="flex flex-wrap gap-1.5">
                  {availableSaved.slice(0, 6).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleQuickAddSaved(s)}
                      className="px-2.5 py-1 rounded-full bg-[#1B4B3C] border border-[#3B7F69] text-[10px] font-bold text-[#DCF5EA]"
                    >
                      + {s.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New exercise (e.g. Cable Fly)"
              className="w-full rounded-xl bg-white px-3 py-2 text-xs font-medium text-[#0E2F26] outline-none"
            />
            <div className="flex flex-wrap gap-1">
              {MUSCLE_GROUPS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setNewMuscle(m.id)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${
                    newMuscle === m.id
                      ? 'bg-[#7CE0B9] border-[#7CE0B9] text-[#0E2F26]'
                      : 'bg-[#173D31] border-[#2C6B57] text-[#CBECE0]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-4 gap-1.5 text-[10px] font-bold text-[#A9DAC9]">
              <label className="space-y-0.5">
                <span>Sets</span>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={newSets}
                  onChange={(e) => setNewSets(Number(e.target.value) || 3)}
                  className="w-full rounded-lg bg-white px-2 py-1 text-xs text-[#0E2F26] outline-none"
                />
              </label>
              <label className="space-y-0.5">
                <span>Reps</span>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={newReps}
                  onChange={(e) => setNewReps(Number(e.target.value) || 10)}
                  className="w-full rounded-lg bg-white px-2 py-1 text-xs text-[#0E2F26] outline-none"
                />
              </label>
              <label className="space-y-0.5">
                <span>Work(s)</span>
                <input
                  type="number"
                  min={15}
                  max={180}
                  value={newWorkSec}
                  onChange={(e) => setNewWorkSec(Number(e.target.value) || 55)}
                  className="w-full rounded-lg bg-white px-2 py-1 text-xs text-[#0E2F26] outline-none"
                />
              </label>
              <label className="space-y-0.5">
                <span>Rest(s)</span>
                <input
                  type="number"
                  min={0}
                  max={240}
                  value={newRestSec}
                  onChange={(e) => setNewRestSec(Number(e.target.value) || 60)}
                  className="w-full rounded-lg bg-white px-2 py-1 text-xs text-[#0E2F26] outline-none"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={handleAddSessionExercise}
              className="w-full py-2 rounded-xl bg-[#7CE0B9] text-[#0E2F26] text-xs font-bold"
            >
              Add to Session
            </button>
          </div>
        )}
      </div>

      {/* Finish Button */}
      <button
        type="button"
        onClick={() => finishSession()}
        className="w-full py-2.5 rounded-2xl bg-white/10 border border-white/20 text-[#CBECE0] text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98]"
      >
        <Flag className="w-3.5 h-3.5" /> Finish Early &amp; Save (+50 XP)
      </button>
    </motion.section>
  );
}
