'use client';

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Flag,
  Timer,
  X,
} from 'lucide-react';
import {
  estimateWorkoutCalories,
  type WorkoutTemplate,
} from '@/lib/workoutStats';
import { workoutAudio } from '@/lib/workoutAudio';

interface ActiveWorkoutDeckProps {
  template: WorkoutTemplate;
  weightKg: number;
  onCancel: () => void;
  onFinish: (result: {
    durationMin: number;
    caloriesEst: number;
    completedSets: number;
    totalSets: number;
  }) => void;
}

export function ActiveWorkoutDeck({
  template,
  weightKg,
  onCancel,
  onFinish,
}: ActiveWorkoutDeckProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [restRemaining, setRestRemaining] = useState(0);
  const [doneMap, setDoneMap] = useState<Record<string, boolean>>({});
  const [weightsMap, setWeightsMap] = useState<Record<string, number>>({});
  const [repsMap, setRepsMap] = useState<Record<string, number>>({});

  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
      setRestRemaining((r) => {
        if (r <= 0) return 0;
        if (r <= 4 && r > 1) workoutAudio.countdownTick();
        if (r === 1) workoutAudio.restDone();
        return r - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const totalSets = template.exercises.reduce((s, e) => s + e.setCount, 0);
  const completedSets = Object.values(doneMap).filter(Boolean).length;
  const elapsedMin = Math.max(1, Math.round(elapsedSec / 60));
  const liveCalories = estimateWorkoutCalories(
    template.type,
    Math.max(1, elapsedSec / 60),
    template.intensity,
    weightKg
  );

  const curEx = template.exercises[stepIdx] || template.exercises[0];
  const progressPct = totalSets > 0 ? Math.round((completedSets / totalSets) * 100) : 0;

  const formatMMSS = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  };

  const toggleSet = (exIdx: number, setIdx: number, restSec: number) => {
    const key = `${exIdx}_${setIdx}`;
    const next = !doneMap[key];
    setDoneMap((prev) => ({ ...prev, [key]: next }));
    if (next) {
      workoutAudio.setTick();
      if (restSec > 0) setRestRemaining(restSec);
    }
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8 }}
      className="bg-[#0E2F26] text-white rounded-3xl p-4 space-y-3.5 border border-[#1E5647]"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#7CE0B9]">
            Live Guided Session
          </p>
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

      {/* Live Metrics Strip */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl bg-white/10 px-2.5 py-2 text-center">
          <p className="text-[9px] uppercase font-bold text-[#9ED4C1]">Time</p>
          <p className="font-display font-bold text-sm tabular-nums">{formatMMSS(elapsedSec)}</p>
        </div>
        <div className="rounded-2xl bg-white/10 px-2.5 py-2 text-center">
          <p className="text-[9px] uppercase font-bold text-[#9ED4C1]">Sets</p>
          <p className="font-display font-bold text-sm tabular-nums">{completedSets}/{totalSets}</p>
        </div>
        <div className="rounded-2xl bg-white/10 px-2.5 py-2 text-center">
          <p className="text-[9px] uppercase font-bold text-[#9ED4C1]">Burn</p>
          <p className="font-display font-bold text-sm text-[#F5BE98] tabular-nums inline-flex items-center gap-0.5">
            <Flame className="w-3 h-3" /> {liveCalories}
          </p>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-2 rounded-full bg-white/15 overflow-hidden">
        <motion.div
          animate={{ width: `${progressPct}%` }}
          transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          className="h-full rounded-full bg-[#7CE0B9]"
        />
      </div>

      {/* Rest Countdown Banner */}
      <AnimatePresence>
        {restRemaining > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="rounded-2xl bg-[#E27A46] px-3.5 py-2 flex items-center justify-between text-white">
              <span className="text-xs font-bold flex items-center gap-1.5">
                <Timer className="w-4 h-4" /> Rest: {formatMMSS(restRemaining)}
              </span>
              <button
                type="button"
                onClick={() => setRestRemaining(0)}
                className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-white/20"
              >
                Skip
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Exercise Card Carousel */}
      <AnimatePresence mode="wait">
        <motion.div
          key={curEx.name}
          initial={{ opacity: 0, x: 18 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -18 }}
          transition={{ duration: 0.18 }}
          className="bg-white text-[#153B30] rounded-2xl p-4 space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase text-[#568070]">
                Exercise {stepIdx + 1} of {template.exercises.length}
              </p>
              <h4 className="font-display font-bold text-base leading-tight">{curEx.name}</h4>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-[#EAF4F0] text-[#154C3D] text-[10px] font-bold shrink-0">
              {curEx.sets}
            </span>
          </div>

          {/* Interactive Set Log Rows (Weight kg + Reps + Tap to Complete) */}
          <div className="space-y-1.5">
            {Array.from({ length: curEx.setCount }).map((_, sIdx) => {
              const key = `${stepIdx}_${sIdx}`;
              const checked = Boolean(doneMap[key]);
              const wt = weightsMap[key] ?? 20;
              const rp = repsMap[key] ?? 10;
              return (
                <div
                  key={sIdx}
                  className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 transition-colors ${
                    checked
                      ? 'bg-[#E6F6EE] border-[#8AD6B5]'
                      : 'bg-[#F4FAF7] border-[#D0E3DC]'
                  }`}
                >
                  <span className="text-[11px] font-bold text-[#154C3D] w-10 shrink-0">
                    Set {sIdx + 1}
                  </span>
                  <div className="flex items-center gap-1 flex-1">
                    <input
                      type="number"
                      min={0}
                      max={400}
                      value={wt}
                      onChange={(e) => setWeightsMap((p) => ({ ...p, [key]: Math.max(0, Number(e.target.value) || 0) }))}
                      className="w-14 rounded-lg bg-white border border-[#C5DDD3] px-2 py-1 text-xs font-bold text-center text-[#0E2F26] outline-none"
                      aria-label={`Set ${sIdx + 1} weight kg`}
                    />
                    <span className="text-[10px] font-semibold text-[#557B6D]">kg</span>
                  </div>
                  <div className="flex items-center gap-1 flex-1">
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={rp}
                      onChange={(e) => setRepsMap((p) => ({ ...p, [key]: Math.max(1, Number(e.target.value) || 1) }))}
                      className="w-12 rounded-lg bg-white border border-[#C5DDD3] px-2 py-1 text-xs font-bold text-center text-[#0E2F26] outline-none"
                      aria-label={`Set ${sIdx + 1} reps`}
                    />
                    <span className="text-[10px] font-semibold text-[#557B6D]">reps</span>
                  </div>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.85 }}
                    onClick={() => toggleSet(stepIdx, sIdx, curEx.restSec)}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                      checked
                        ? 'bg-[#1D7A5F] text-white'
                        : 'bg-white border border-[#BBD6CB] text-[#5C8274]'
                    }`}
                    aria-label={`Complete set ${sIdx + 1}`}
                  >
                    <Check className="w-4 h-4" />
                  </motion.button>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              disabled={stepIdx === 0}
              onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              className="px-3 py-1.5 rounded-xl bg-[#EAF4F0] text-[#154C3D] text-xs font-bold flex items-center gap-1 disabled:opacity-35"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Prev
            </button>
            <div className="flex gap-1.5">
              {template.exercises.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setStepIdx(idx)}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === stepIdx ? 'w-5 bg-[#1D7A5F]' : 'w-1.5 bg-[#C5DDD3]'
                  }`}
                  aria-label={`Exercise ${idx + 1}`}
                />
              ))}
            </div>
            <button
              type="button"
              disabled={stepIdx >= template.exercises.length - 1}
              onClick={() => setStepIdx((i) => Math.min(template.exercises.length - 1, i + 1))}
              className="px-3 py-1.5 rounded-xl bg-[#EAF4F0] text-[#154C3D] text-xs font-bold flex items-center gap-1 disabled:opacity-35"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Finish Button */}
      <button
        type="button"
        onClick={() =>
          onFinish({
            durationMin: Math.max(elapsedMin, Math.round((completedSets / Math.max(1, totalSets)) * template.durationMin) || elapsedMin),
            caloriesEst: Math.max(liveCalories, estimateWorkoutCalories(template.type, Math.max(elapsedMin, 10), template.intensity, weightKg)),
            completedSets,
            totalSets,
          })
        }
        className="w-full py-3 rounded-2xl bg-[#7CE0B9] text-[#0E2F26] text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
      >
        <Flag className="w-4 h-4" /> Finish &amp; Save Session (+50 XP)
      </button>
    </motion.section>
  );
}
