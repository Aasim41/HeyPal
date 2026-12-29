'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Dumbbell,
  Flame,
  Footprints,
  Bike,
  Activity,
  Heart,
  Zap,
  Timer,
  Play,
  Pause,
  RotateCcw,
  Plus,
  Trash2,
  Check,
  Trophy,
  ChevronRight,
  Clock,
  Sparkles,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { BottomNav } from '@/components/BottomNav';
import { CircularProgress } from '@/components/CircularProgress';
import { PageSkeleton } from '@/components/ui/PageSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { useKoraGsapEntrance } from '@/components/KoraGsapMotion';
import { db, generateId, nowISO, todayISO, type DBKoraProfile, type DBWorkout, type WorkoutType } from '@/lib/db';
import { ensureKoraProfile, updateKoraProfile, awardXp } from '@/lib/koraStore';
import { emitDataUpdated, subscribeDataUpdated } from '@/lib/dataEvents';
import { syncKoraWidgetSnapshot } from '@/lib/koraWidgetBridge';
import {
  buildWorkoutHeatmap,
  computeWeeklyWorkoutStats,
  estimateWorkoutCalories,
  WORKOUT_TEMPLATES,
  type WorkoutTemplate,
} from '@/lib/workoutStats';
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

type TabView = 'log' | 'plans' | 'history';

const HEATMAP_COLORS = ['#E5EFEA', '#B5DAC9', '#5AA584', '#1D7A5F'];

export default function WorkoutPage() {
  const [profile, setProfile] = useState<DBKoraProfile | null>(null);
  const [workouts, setWorkouts] = useState<DBWorkout[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabView>('log');

  // Logger state
  const [type, setType] = useState<WorkoutType>('gym');
  const [title, setTitle] = useState('');
  const [durationMin, setDurationMin] = useState(40);
  const [intensity, setIntensity] = useState<'light' | 'moderate' | 'intense'>('moderate');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  // Rest / Session Timer state
  const [timerMode, setTimerMode] = useState<'rest' | 'session'>('rest');
  const [restPreset, setRestPreset] = useState(60);
  const [timerSec, setTimerSec] = useState(60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [activeTemplate, setActiveTemplate] = useState<WorkoutTemplate | null>(null);
  const [checkedExercises, setCheckedExercises] = useState<Record<string, boolean>>({});
  const intervalRef = useRef<number | null>(null);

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

  // Live timer ticker
  useEffect(() => {
    if (!timerRunning) {
      if (intervalRef.current) window.clearInterval(intervalRef.current);
      intervalRef.current = null;
      return;
    }
    intervalRef.current = window.setInterval(() => {
      setTimerSec((prev) => {
        if (timerMode === 'rest') {
          if (prev <= 1) {
            setTimerRunning(false);
            toast.success('Rest done — next set!');
            return restPreset;
          }
          return prev - 1;
        }
        return prev + 1;
      });
    }, 1000);
    return () => {
      if (intervalRef.current) window.clearInterval(intervalRef.current);
    };
  }, [timerRunning, timerMode, restPreset]);

  const weekly = useMemo(
    () => computeWeeklyWorkoutStats(workouts, profile?.workoutDaysPerWeek || 4, todayISO()),
    [workouts, profile?.workoutDaysPerWeek]
  );

  const heatmap = useMemo(() => buildWorkoutHeatmap(workouts, 70, todayISO()), [workouts]);

  const estCalories = useMemo(
    () => estimateWorkoutCalories(type, durationMin, intensity, profile?.weightGoalKg || 68),
    [type, durationMin, intensity, profile?.weightGoalKg]
  );

  const formatTimer = (sec: number) => {
    const m = Math.floor(Math.max(0, sec) / 60);
    const s = Math.max(0, sec) % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleEnableWorkouts = async () => {
    const updated = await updateKoraProfile({ workoutsEnabled: true, workoutDaysPerWeek: 4 });
    setProfile(updated);
    toast.success('Workout tab enabled');
  };

  const handleLogWorkout = async () => {
    const mins = Math.max(1, Math.min(360, Math.round(durationMin || 0)));
    setSaving(true);
    try {
      const label = WORKOUT_TYPES.find((w) => w.id === type)?.label || 'Workout';
      const entry: DBWorkout = {
        id: generateId(),
        date: todayISO(),
        type,
        title: title.trim() || `${label} Session`,
        durationMin: mins,
        caloriesEst: estCalories,
        intensity,
        note: note.trim() || undefined,
        created_at: nowISO(),
      };
      await db.workouts.add(entry);
      await awardXp(35, 3, { totalWorkouts: (profile?.totalWorkouts || 0) + 1 }).catch(() => {});
      setWorkouts((prev) => [entry, ...prev]);
      setTitle('');
      setNote('');
      setCheckedExercises({});
      emitDataUpdated('health');
      await syncKoraWidgetSnapshot().catch(() => {});
      toast.success(`Logged ${entry.title} · ~${entry.caloriesEst} kcal`);
    } catch {
      toast.error('Could not save workout');
    } finally {
      setSaving(false);
    }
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

  const loadTemplate = (tpl: WorkoutTemplate) => {
    setActiveTemplate(tpl);
    setType(tpl.type);
    setTitle(tpl.name);
    setDurationMin(tpl.durationMin);
    setIntensity(tpl.intensity);
    setCheckedExercises({});
    setTimerMode('session');
    setTimerSec(0);
    setTimerRunning(true);
    setActiveTab('log');
    toast.success(`${tpl.name} loaded — timer started`);
  };

  if (loading || !profile) {
    return (
      <PageSkeleton
        bgClass="bg-[#EAF4F0]"
        cardClass="bg-white border border-[#C3DDD3]"
        barClass="bg-[#D5E9E0]"
        heroHeightClass="h-44"
        rows={3}
      />
    );
  }

  if (!profile.workoutsEnabled) {
    return (
      <div className="min-h-screen bg-[#EAF4F0] text-[#154C3D] flex flex-col justify-center px-5 pb-28 heypal-page-enter">
        <div className="bg-white border border-[#C3DDD3] rounded-3xl p-4">
          <EmptyState
            icon={Dumbbell}
            tone="sage"
            title="Workout tab is turned off"
            description="Enable it to unlock your weekly training ring, guided plans, rest timer, heatmap, and home screen widget."
            actionLabel="Enable Workout Tab"
            onAction={handleEnableWorkouts}
          />
        </div>
        <BottomNav />
      </div>
    );
  }

  return (
    <div ref={scopeRef} className="min-h-screen bg-[#EAF4F0] text-[#153B30] pb-28 safe-pt heypal-page-enter">
      <main className="px-4 pt-4 space-y-3.5">
        {/* Hero Weekly Progress Card */}
        <section data-gsap="card" className="bg-[#154C3D] text-white rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-1 min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#A9DAC9] flex items-center gap-1.5">
                <Dumbbell className="w-3.5 h-3.5" /> Workout Hub
              </p>
              <p className="font-display font-bold text-3xl leading-none tabular-nums">
                {weekly.doneDays}
                <span className="text-lg text-[#9AD2BE] font-semibold"> / {weekly.targetDays} days</span>
              </p>
              <p className="text-xs text-[#C6E8DC]">
                {weekly.doneDays >= weekly.targetDays
                  ? 'Weekly goal hit — keep moving!'
                  : `${weekly.targetDays - weekly.doneDays} more session${weekly.targetDays - weekly.doneDays > 1 ? 's' : ''} this week`}
              </p>
            </div>
            <CircularProgress
              value={weekly.pct}
              size={76}
              strokeWidth={7}
              color="#7CE0B9"
              trackColor="rgba(255,255,255,0.18)"
            >
              <span className="font-display font-bold text-sm text-white">{weekly.pct}%</span>
              <span className="text-[8px] font-bold uppercase text-[#C6E8DC]">Week</span>
            </CircularProgress>
          </div>

          {/* Mon-Sun Dot Strip */}
          <div className="grid grid-cols-7 gap-1.5">
            {weekly.weekDots.map((d) => (
              <div
                key={d.date}
                className={`rounded-xl py-1.5 flex flex-col items-center gap-1 border ${
                  d.done
                    ? 'bg-[#2A8A6E] border-[#42AA8B]'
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

          {/* Quick Stats Row */}
          <div className="grid grid-cols-3 gap-2 pt-1">
            <div className="rounded-2xl bg-white/10 px-2.5 py-2">
              <p className="text-[10px] font-semibold uppercase text-[#A9DAC9]">Streak</p>
              <p className="text-sm font-bold tabular-nums mt-0.5">{weekly.streakDays}d</p>
            </div>
            <div className="rounded-2xl bg-white/10 px-2.5 py-2">
              <p className="text-[10px] font-semibold uppercase text-[#A9DAC9]">This Week</p>
              <p className="text-sm font-bold tabular-nums mt-0.5">{weekly.totalMin}m</p>
            </div>
            <div className="rounded-2xl bg-white/10 px-2.5 py-2">
              <p className="text-[10px] font-semibold uppercase text-[#A9DAC9]">Burn</p>
              <p className="text-sm font-bold text-[#F5C19E] tabular-nums mt-0.5">{weekly.totalCalories} kcal</p>
            </div>
          </div>
        </section>

        {/* Live Timer Widget */}
        <section data-gsap="card" className="bg-white border border-[#C3DDD3] rounded-3xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Timer className="w-4 h-4 text-[#1D7A5F]" />
              <h2 className="text-sm font-bold text-[#153B30]">
                {timerMode === 'rest' ? 'Rest Timer' : 'Session Timer'}
              </h2>
            </div>
            <div className="flex p-0.5 rounded-xl bg-[#EAF4F0] border border-[#CFE3DB]">
              {(['rest', 'session'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setTimerMode(m);
                    setTimerSec(m === 'rest' ? restPreset : 0);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold capitalize transition-colors ${
                    timerMode === m ? 'bg-[#1D7A5F] text-white' : 'text-[#3C6658]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="font-display font-bold text-3xl text-[#154C3D] tabular-nums tracking-tight">
              {formatTimer(timerSec)}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTimerRunning((r) => !r)}
                className="px-4 py-2 rounded-xl bg-[#1D7A5F] text-white text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-transform"
              >
                {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {timerRunning ? 'Pause' : 'Start'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  if (timerMode === 'session' && timerSec >= 60) {
                    const mins = Math.max(1, Math.round(timerSec / 60));
                    setDurationMin(mins);
                    toast.success(`Filled ${mins} min into logger`);
                  }
                  setTimerSec(timerMode === 'rest' ? restPreset : 0);
                }}
                className="p-2 rounded-xl bg-[#EAF4F0] text-[#1D7A5F] active:scale-95"
                aria-label="Reset timer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {timerMode === 'rest' && (
            <div className="grid grid-cols-4 gap-1.5">
              {[30, 60, 90, 120].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setRestPreset(sec);
                    setTimerSec(sec);
                  }}
                  className={`py-1.5 rounded-xl text-[11px] font-bold border ${
                    restPreset === sec
                      ? 'bg-[#154C3D] border-[#154C3D] text-white'
                      : 'bg-[#F4FAF7] border-[#CEE2DA] text-[#1D7A5F]'
                  }`}
                >
                  {sec >= 60 ? `${sec / 60}m` : `${sec}s`}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Animated Sub-Tabs */}
        <div className="relative grid grid-cols-3 p-1 bg-white border border-[#C3DDD3] rounded-2xl" data-gsap="card">
          {([
            { id: 'log', label: 'Quick Log' },
            { id: 'plans', label: 'Plans' },
            { id: 'history', label: 'History' },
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
                    layoutId="workout-tab-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 bg-[#1D7A5F] rounded-xl -z-10"
                  />
                )}
                {tab.label}
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          {activeTab === 'log' && (
            <motion.section
              key="log"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-3.5"
            >
              {/* Active Template Checklist */}
              {activeTemplate && (
                <div className="bg-[#FFF6EE] border border-[#ECCDB6] rounded-3xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#B56338]">Active Plan</p>
                      <h3 className="text-sm font-bold text-[#4A2C1D]">{activeTemplate.name}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTemplate(null)}
                      className="text-[10px] font-bold text-[#9A5531] underline"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {activeTemplate.exercises.map((ex) => {
                      const done = Boolean(checkedExercises[ex.name]);
                      return (
                        <button
                          key={ex.name}
                          type="button"
                          onClick={() => setCheckedExercises((p) => ({ ...p, [ex.name]: !done }))}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border text-left transition-colors ${
                            done ? 'bg-[#E5F4EC] border-[#A7D4BE]' : 'bg-white border-[#EDD6C3]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border ${
                                done ? 'bg-[#1D7A5F] border-[#1D7A5F] text-white' : 'border-[#D8B69D]'
                              }`}
                            >
                              {done && <Check className="w-3 h-3" />}
                            </span>
                            <span className={`text-xs font-bold truncate ${done ? 'line-through text-[#4F7868]' : 'text-[#3F2C21]'}`}>
                              {ex.name}
                            </span>
                          </div>
                          <span className="text-[10px] font-semibold text-[#8C5B3E] shrink-0 ml-2">{ex.sets}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Quick Log Form Card */}
              <div className="bg-white border border-[#C3DDD3] rounded-3xl p-4 space-y-3.5">
                <div className="grid grid-cols-4 gap-2">
                  {WORKOUT_TYPES.map((w) => {
                    const Icon = w.icon;
                    const active = type === w.id;
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => setType(w.id)}
                        className={`rounded-2xl py-2.5 px-1 flex flex-col items-center gap-1 border active:scale-95 transition-all ${
                          active
                            ? 'bg-[#1D7A5F] border-[#1D7A5F] text-white'
                            : 'bg-[#F4FAF7] border-[#CEE2DA] text-[#1D7A5F]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span className="text-[10px] font-bold">{w.label}</span>
                      </button>
                    );
                  })}
                </div>

                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Session name (optional, e.g. Upper Body)"
                  className="w-full rounded-xl bg-[#F4FAF7] border border-[#CEE2DA] px-3 py-2 text-xs font-medium text-[#153B30] outline-none focus:border-[#1D7A5F]"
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
                    className="w-full accent-[#1D7A5F]"
                  />
                  <div className="grid grid-cols-4 gap-1.5">
                    {[15, 30, 45, 60].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setDurationMin(m)}
                        className={`py-1 rounded-lg text-[10px] font-bold border ${
                          durationMin === m
                            ? 'bg-[#154C3D] border-[#154C3D] text-white'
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
                            ? 'bg-[#C86D3B] border-[#C86D3B] text-white'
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
                  onClick={handleLogWorkout}
                  className="w-full py-3 rounded-2xl bg-[#154C3D] text-white text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform disabled:opacity-60"
                >
                  <Plus className="w-4 h-4" /> {saving ? 'Saving...' : 'Log Workout (+35 XP)'}
                </button>
              </div>

              {/* 10-Week Consistency Heatmap */}
              <div className="bg-white border border-[#C3DDD3] rounded-3xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-[#153B30]">10-Week Consistency</h3>
                  <span className="text-[10px] font-semibold text-[#5C8274]">
                    {workouts.length} total session{workouts.length === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="grid grid-cols-10 gap-1.5">
                  {heatmap.map((cell) => (
                    <div
                      key={cell.date}
                      title={`${cell.date}: ${cell.minutes} min`}
                      className="aspect-square rounded-[5px]"
                      style={{ backgroundColor: HEATMAP_COLORS[cell.level] }}
                    />
                  ))}
                </div>
              </div>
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
              {WORKOUT_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => loadTemplate(tpl)}
                  className="w-full bg-white border border-[#C3DDD3] rounded-3xl p-4 text-left flex items-center justify-between gap-3 active:scale-[0.99] transition-transform"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-[#153B30]">{tpl.name}</h3>
                      <span className="px-2 py-0.5 rounded-full bg-[#EAF4F0] text-[#1D7A5F] text-[10px] font-bold">
                        {tpl.durationMin}m
                      </span>
                    </div>
                    <p className="text-[11px] text-[#567D6E] truncate">
                      {tpl.focus} · {tpl.exercises.length} exercises
                    </p>
                  </div>
                  <div className="w-8 h-8 rounded-full bg-[#EAF4F0] text-[#1D7A5F] flex items-center justify-center shrink-0">
                    <ChevronRight className="w-4 h-4" />
                  </div>
                </button>
              ))}
            </motion.section>
          )}

          {activeTab === 'history' && (
            <motion.section
              key="history"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="bg-white border border-[#C3DDD3] rounded-3xl p-4 space-y-2"
            >
              {workouts.length === 0 ? (
                <EmptyState
                  icon={Dumbbell}
                  tone="sage"
                  title="No workouts logged yet"
                  description="Start a guided plan or log your first session to build your streak."
                  actionLabel="Quick Log"
                  onAction={() => setActiveTab('log')}
                />
              ) : (
                <div className="divide-y divide-[#E4EFEA]">
                  {workouts.slice(0, 40).map((w) => (
                    <div key={w.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#153B30] truncate">{w.title}</p>
                        <p className="text-[10px] text-[#5A8071]">
                          {w.date} · {w.durationMin}m · <span className="capitalize">{w.intensity}</span>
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
            </motion.section>
          )}
        </AnimatePresence>
      </main>
      <BottomNav />
    </div>
  );
}
