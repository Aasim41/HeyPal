'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, AlertCircle, Wind } from 'lucide-react';
import type { ExerciseDemoKind } from '@/lib/workoutStats';

interface ExerciseFormPlayerProps {
  name: string;
  demoKind: ExerciseDemoKind;
  formCues: [string, string, string];
  videoQuery?: string;
  paused?: boolean;
}

interface CoachMeta {
  target: string;
  tempo: string;
  phases: [
    { title: string; cue: string; breath: string },
    { title: string; cue: string; breath: string },
    { title: string; cue: string; breath: string },
  ];
  avoid: string;
}

const COACH_META: Record<ExerciseDemoKind, CoachMeta> = {
  squat: {
    target: 'Quads · Glutes',
    tempo: '3s down · 1s hold · 2s up',
    phases: [
      { title: '1. Setup', cue: 'Feet shoulder-width, toes slightly out, brace core.', breath: 'Deep breath' },
      { title: '2. Lower', cue: 'Sit hips back and down; knees track over toes.', breath: 'Inhale' },
      { title: '3. Drive', cue: 'Push evenly through mid-foot to stand tall.', breath: 'Exhale' },
    ],
    avoid: 'Avoid heels lifting or knees caving inward.',
  },
  pushup: {
    target: 'Chest · Triceps',
    tempo: '3s down · 1s pause · 2s press',
    phases: [
      { title: '1. Setup', cue: 'Hands slightly wider than shoulders, straight line head to heels.', breath: 'Brace' },
      { title: '2. Lower', cue: 'Lower chest smoothly with elbows angled ~45°.', breath: 'Inhale' },
      { title: '3. Press', cue: 'Drive hands into floor until arms extend calmly.', breath: 'Exhale' },
    ],
    avoid: 'Avoid sagging hips or flaring elbows wide.',
  },
  press: {
    target: 'Shoulders · Triceps',
    tempo: '2s up · 1s hold · 3s down',
    phases: [
      { title: '1. Setup', cue: 'Pin shoulders back, tighten glutes and abs.', breath: 'Brace' },
      { title: '2. Press', cue: 'Push smoothly overhead without arching lower back.', breath: 'Exhale' },
      { title: '3. Lower', cue: 'Bring weights back under control to start level.', breath: 'Inhale' },
    ],
    avoid: 'Avoid leaning back or shrugging shoulders to ears.',
  },
  pull: {
    target: 'Lats · Biceps',
    tempo: '2s pull · 1s squeeze · 3s up',
    phases: [
      { title: '1. Setup', cue: 'Grip firmly, pull shoulders slightly down from ears.', breath: 'Prepare' },
      { title: '2. Pull', cue: 'Drive elbows down toward your ribs, chest lifted.', breath: 'Exhale' },
      { title: '3. Return', cue: 'Extend arms slowly until a full comfortable stretch.', breath: 'Inhale' },
    ],
    avoid: 'Avoid swinging your torso for momentum.',
  },
  row: {
    target: 'Mid Back · Rear Delts',
    tempo: '2s pull · 1s pause · 3s lower',
    phases: [
      { title: '1. Setup', cue: 'Keep a flat neutral spine and soft knees.', breath: 'Brace' },
      { title: '2. Pull', cue: 'Draw elbows back past ribs, squeezing shoulder blades.', breath: 'Exhale' },
      { title: '3. Extend', cue: 'Release forward slowly keeping back steady.', breath: 'Inhale' },
    ],
    avoid: 'Avoid rounding the lower back or jerking the weight.',
  },
  hinge: {
    target: 'Hamstrings · Glutes',
    tempo: '3s hinge · 1s stretch · 2s rise',
    phases: [
      { title: '1. Setup', cue: 'Soft knee bend, chest proud, weight close to legs.', breath: 'Deep breath' },
      { title: '2. Hinge', cue: 'Push hips straight back while keeping spine flat.', breath: 'Inhale' },
      { title: '3. Lockout', cue: 'Drive hips forward and squeeze glutes gently.', breath: 'Exhale' },
    ],
    avoid: 'Avoid curving the spine or bending too low past flexibility.',
  },
  lunge: {
    target: 'Quads · Glutes · Balance',
    tempo: '2s drop · 1s steady · 2s push',
    phases: [
      { title: '1. Setup', cue: 'Step long enough so front knee stays above ankle.', breath: 'Inhale' },
      { title: '2. Lower', cue: 'Drop back knee straight down smoothly.', breath: 'Inhale' },
      { title: '3. Push', cue: 'Drive up through the full front foot.', breath: 'Exhale' },
    ],
    avoid: 'Avoid front knee shooting far past toes or wobbling torso.',
  },
  curl: {
    target: 'Biceps · Forearms',
    tempo: '2s curl · 1s squeeze · 3s lower',
    phases: [
      { title: '1. Setup', cue: 'Stand tall and pin both elbows close to ribs.', breath: 'Prepare' },
      { title: '2. Curl', cue: 'Lift smoothly pivoting only from your elbows.', breath: 'Exhale' },
      { title: '3. Lower', cue: 'Extend all the way down under calm control.', breath: 'Inhale' },
    ],
    avoid: 'Avoid rocking your hips or elbows drifting forward.',
  },
  raise: {
    target: 'Side Shoulders',
    tempo: '2s lift · 1s pause · 3s lower',
    phases: [
      { title: '1. Setup', cue: 'Slight lean forward, soft bend in both elbows.', breath: 'Prepare' },
      { title: '2. Raise', cue: 'Sweep arms out smoothly to shoulder height.', breath: 'Exhale' },
      { title: '3. Lower', cue: 'Descend slowly without dropping weight.', breath: 'Inhale' },
    ],
    avoid: 'Avoid shrugging traps or swinging above shoulder level.',
  },
  plank: {
    target: 'Core · Stability',
    tempo: 'Steady slow breathing hold',
    phases: [
      { title: '1. Setup', cue: 'Stack elbows directly under shoulders.', breath: 'Slow breath' },
      { title: '2. Brace', cue: 'Tuck tailbone gently and tighten abs & glutes.', breath: 'Inhale 4s' },
      { title: '3. Hold', cue: 'Keep neck neutral looking slightly past hands.', breath: 'Exhale 4s' },
    ],
    avoid: 'Avoid hips dropping down or pushing too high.',
  },
  core: {
    target: 'Abs · Deep Core',
    tempo: '2s out · 1s hold · 2s back',
    phases: [
      { title: '1. Setup', cue: 'Press lower back flat against the mat.', breath: 'Exhale' },
      { title: '2. Extend', cue: 'Move smoothly without arching your back.', breath: 'Inhale' },
      { title: '3. Return', cue: 'Bring back slowly under steady tension.', breath: 'Exhale' },
    ],
    avoid: 'Avoid rushing reps or pulling on your neck.',
  },
  jump: {
    target: 'Full Body · Cardio',
    tempo: 'Smooth steady rhythm',
    phases: [
      { title: '1. Setup', cue: 'Stay light on balls of feet with core engaged.', breath: 'Steady' },
      { title: '2. Move', cue: 'Use smooth, controlled pace rather than rushing.', breath: 'Exhale' },
      { title: '3. Land', cue: 'Absorb softly through knees and ankles.', breath: 'Inhale' },
    ],
    avoid: 'Avoid landing flat-footed with locked knees.',
  },
  calf: {
    target: 'Calves · Ankles',
    tempo: '2s up · 1s pause · 3s stretch',
    phases: [
      { title: '1. Setup', cue: 'Stand balanced on balls of feet or step edge.', breath: 'Prepare' },
      { title: '2. Rise', cue: 'Lift heels high and pause for 1 full second.', breath: 'Exhale' },
      { title: '3. Stretch', cue: 'Lower slowly into a comfortable full stretch.', breath: 'Inhale' },
    ],
    avoid: 'Avoid bouncing quickly at the bottom.',
  },
  stretch: {
    target: 'Mobility · Spine',
    tempo: '4s in · 4s out',
    phases: [
      { title: '1. Align', cue: 'Set joints comfortably with relaxed shoulders.', breath: 'Inhale' },
      { title: '2. Open', cue: 'Move gently into range without sharp pain.', breath: 'Exhale' },
      { title: '3. Hold', cue: 'Soften tension slowly with calm deep breaths.', breath: 'Steady' },
    ],
    avoid: 'Avoid forcing or bouncing a cold stretch.',
  },
};

/**
 * Calm, accurate, 100% offline 3-Phase Exercise Form Guide.
 * No play button, no broken limb animations, no external YouTube redirects.
 */
export function ExerciseFormPlayer({
  name,
  demoKind,
  formCues,
  paused = false,
}: ExerciseFormPlayerProps) {
  const meta = COACH_META[demoKind] || COACH_META.squat;
  const [activePhase, setActivePhase] = useState<0 | 1 | 2>(0);

  // Calm slow-paced phase guide (3.5s per step) when actively working
  useEffect(() => {
    setActivePhase(0);
  }, [name]);

  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => {
      setActivePhase((p) => ((p + 1) % 3) as 0 | 1 | 2);
    }, 3500);
    return () => window.clearInterval(id);
  }, [paused, name]);

  return (
    <div className="rounded-2xl bg-[#0B1F19] border border-[#1E473B] p-3.5 space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#7CE0B9]">
          {meta.target}
        </span>
        <span className="text-[10px] font-semibold text-[#9FD6C2]">
          {meta.tempo}
        </span>
      </div>

      {/* 3-Phase Step Breakdown (tap any phase to read it closely) */}
      <div className="space-y-1.5">
        {meta.phases.map((ph, idx) => {
          const active = activePhase === idx;
          return (
            <button
              key={ph.title}
              type="button"
              onClick={() => setActivePhase(idx as 0 | 1 | 2)}
              className={`w-full text-left rounded-xl px-3 py-2 border transition-colors ${
                active
                  ? 'bg-[#174235] border-[#7CE0B9]'
                  : 'bg-[#102A22] border-[#1F4A3D]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-bold ${active ? 'text-[#7CE0B9]' : 'text-[#DCEEE6]'}`}>
                  {ph.title}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#9FD6C2]">
                  <Wind className="w-2.5 h-2.5" /> {ph.breath}
                </span>
              </div>
              <p className="text-[11px] text-[#CFE5DC] leading-snug mt-0.5">{ph.cue}</p>
            </button>
          );
        })}
      </div>

      {/* Smooth Calm Progress Strip */}
      <div className="grid grid-cols-3 gap-1.5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-1 rounded-full bg-white/10 overflow-hidden">
            {activePhase === i && (
              <motion.div
                key={`${name}-${i}-${paused}`}
                initial={{ width: '0%' }}
                animate={{ width: paused ? '45%' : '100%' }}
                transition={{ duration: paused ? 0.2 : 3.5, ease: 'linear' }}
                className="h-full rounded-full bg-[#7CE0B9]"
              />
            )}
            {activePhase > i && <div className="h-full w-full bg-[#44A885]" />}
          </div>
        ))}
      </div>

      {/* Form Cues + Common Mistake */}
      <div className="pt-1 border-t border-white/10 space-y-1">
        {formCues.slice(0, 2).map((cue, idx) => (
          <div key={idx} className="flex items-start gap-1.5 text-[11px] text-[#DCEEE6]">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#7CE0B9] shrink-0 mt-0.5" />
            <span>{cue}</span>
          </div>
        ))}
        <div className="flex items-start gap-1.5 text-[11px] text-[#F5BE98]">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{meta.avoid}</span>
        </div>
      </div>
    </div>
  );
}
