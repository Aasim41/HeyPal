'use client';

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CheckCircle2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Wind,
} from 'lucide-react';
import type { ExerciseDemoKind } from '@/lib/workoutStats';

interface ExerciseFormPlayerProps {
  name: string;
  demoKind: ExerciseDemoKind;
  formCues: [string, string, string];
  videoQuery?: string; // kept optional for caller compatibility — unused (100% in-app!)
  paused?: boolean;
}

const TEMPO_MAP: Record<ExerciseDemoKind, { sec: number; phaseA: string; phaseB: string; breathA: string; breathB: string; target: string }> = {
  squat: { sec: 2.6, phaseA: 'Lower hips', phaseB: 'Drive up', breathA: 'Inhale', breathB: 'Exhale', target: 'Quads · Glutes' },
  pushup: { sec: 2.2, phaseA: 'Lower chest', phaseB: 'Press tall', breathA: 'Inhale', breathB: 'Exhale', target: 'Chest · Triceps' },
  press: { sec: 2.4, phaseA: 'Press overhead', phaseB: 'Control down', breathA: 'Exhale', breathB: 'Inhale', target: 'Shoulders · Triceps' },
  pull: { sec: 2.4, phaseA: 'Pull elbows', phaseB: 'Slow stretch', breathA: 'Exhale', breathB: 'Inhale', target: 'Lats · Biceps' },
  row: { sec: 2.4, phaseA: 'Hinge & pull', phaseB: 'Extend control', breathA: 'Exhale', breathB: 'Inhale', target: 'Back · Rear Delts' },
  hinge: { sec: 2.6, phaseA: 'Push hips back', phaseB: 'Squeeze glutes', breathA: 'Inhale', breathB: 'Exhale', target: 'Hamstrings · Glutes' },
  lunge: { sec: 2.4, phaseA: 'Drop back knee', phaseB: 'Drive front foot', breathA: 'Inhale', breathB: 'Exhale', target: 'Quads · Balance' },
  curl: { sec: 2.0, phaseA: 'Curl smoothly', phaseB: 'Slow lower', breathA: 'Exhale', breathB: 'Inhale', target: 'Biceps' },
  raise: { sec: 2.2, phaseA: 'Raise to shoulder', phaseB: 'Lower 2 sec', breathA: 'Exhale', breathB: 'Inhale', target: 'Side Delts' },
  plank: { sec: 2.8, phaseA: 'Brace core', phaseB: 'Hold neutral', breathA: 'Breathe slow', breathB: 'Stay tight', target: 'Core · Stability' },
  core: { sec: 2.4, phaseA: 'Extend opposite', phaseB: 'Return flat', breathA: 'Exhale', breathB: 'Inhale', target: 'Abs · Deep Core' },
  jump: { sec: 1.2, phaseA: 'Explode up', phaseB: 'Land softly', breathA: 'Exhale', breathB: 'Inhale', target: 'Full Body · Cardio' },
  calf: { sec: 1.8, phaseA: 'Rise high', phaseB: 'Deep stretch', breathA: 'Exhale', breathB: 'Inhale', target: 'Calves' },
  stretch: { sec: 3.0, phaseA: 'Open spine', phaseB: 'Round & release', breathA: 'Inhale', breathB: 'Exhale', target: 'Mobility · Spine' },
};

function AthleteScene({
  demoKind,
  playing,
  duration,
}: {
  demoKind: ExerciseDemoKind;
  playing: boolean;
  duration: number;
}) {
  const anim = (target: any, dur = duration) =>
    playing
      ? {
          animate: target,
          transition: { duration: dur, repeat: Infinity, ease: 'easeInOut' as const },
        }
      : { animate: {} };

  // Realistic silhouette colors (flat studio look)
  const BODY = '#DCEBE5';
  const BODY_DIM = '#8FB5A7';
  const ACTIVE = '#E27A46';
  const EQUIP = '#7CE0B9';
  const HEAD = '#EAF5F0';

  return (
    <svg viewBox="0 0 280 165" className="w-full h-full select-none" role="img" aria-label={`${demoKind} proper form demo`}>
      {/* Subtle studio grid lines & floor */}
      <line x1="20" y1="142" x2="260" y2="142" stroke="#245345" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="40" y1="142" x2="240" y2="142" stroke="#7CE0B9" strokeOpacity="0.25" strokeWidth="6" strokeLinecap="round" />
      <line x1="140" y1="14" x2="140" y2="138" stroke="#FFFFFF" strokeOpacity="0.05" strokeDasharray="3 5" />

      {demoKind === 'squat' && (
        <g>
          {/* Squat depth guide arrow */}
          <motion.path d="M210 52 L210 92 M204 86 L210 93 L216 86" fill="none" stroke={EQUIP} strokeWidth="2" strokeLinecap="round" strokeOpacity="0.55" {...anim({ y: [0, 8, 0] })} />
          {/* Feet anchored on floor */}
          <rect x="112" y="135" width="18" height="7" rx="3.5" fill={BODY_DIM} />
          <rect x="150" y="135" width="18" height="7" rx="3.5" fill={BODY_DIM} />
          {/* Shins (pivoting slightly) */}
          <motion.path fill="none" stroke={BODY_DIM} strokeWidth="10" strokeLinecap="round" d="M122 135 L116 102" {...anim({ d: ['M122 135 L116 104', 'M122 135 L106 96', 'M122 135 L116 104'] })} />
          <motion.path fill="none" stroke={BODY_DIM} strokeWidth="10" strokeLinecap="round" d="M158 135 L164 102" {...anim({ d: ['M158 135 L164 104', 'M158 135 L174 96', 'M158 135 L164 104'] })} />
          {/* Thighs (active muscle!) */}
          <motion.path fill="none" stroke={ACTIVE} strokeWidth="13" strokeLinecap="round" d="M116 104 L132 76" {...anim({ d: ['M116 104 L130 78', 'M106 96 L130 100', 'M116 104 L130 78'] })} />
          <motion.path fill="none" stroke={ACTIVE} strokeWidth="13" strokeLinecap="round" d="M164 104 L148 76" {...anim({ d: ['M164 104 L150 78', 'M174 96 L150 100', 'M164 104 L150 78'] })} />
          {/* Moving Upper Body + Barbell */}
          <motion.g {...anim({ y: [0, 23, 0] })}>
            <rect x="124" y="42" width="32" height="40" rx="12" fill={BODY} />
            <circle cx="140" cy="27" r="11" fill={HEAD} />
            {/* Barbell + plates */}
            <line x1="82" y1="43" x2="198" y2="43" stroke={EQUIP} strokeWidth="4" strokeLinecap="round" />
            <rect x="82" y="30" width="9" height="26" rx="3" fill={ACTIVE} />
            <rect x="189" y="30" width="9" height="26" rx="3" fill={ACTIVE} />
            <circle cx="114" cy="48" r="5" fill={BODY_DIM} />
            <circle cx="166" cy="48" r="5" fill={BODY_DIM} />
          </motion.g>
        </g>
      )}

      {demoKind === 'pushup' && (
        <g>
          {/* Exercise mat */}
          <rect x="52" y="137" width="176" height="5" rx="2.5" fill="#1E4D3E" />
          {/* Vertical press arrow */}
          <motion.path d="M220 112 L220 76 M214 82 L220 75 L226 82" fill="none" stroke={EQUIP} strokeWidth="2" strokeLinecap="round" strokeOpacity="0.55" {...anim({ y: [4, -4, 4] })} />
          {/* Feet anchored */}
          <circle cx="72" cy="134" r="6" fill={BODY_DIM} />
          {/* Hinged body (pivots from feet) */}
          <motion.g style={{ originX: '72px', originY: '134px' }} {...anim({ rotate: [0, 14, 0] })}>
            <line x1="72" y1="132" x2="132" y2="106" stroke={BODY_DIM} strokeWidth="11" strokeLinecap="round" />
            <line x1="130" y1="106" x2="188" y2="82" stroke={ACTIVE} strokeWidth="15" strokeLinecap="round" />
            <circle cx="204" cy="74" r="10.5" fill={HEAD} />
            {/* Shoulder cap */}
            <circle cx="182" cy="88" r="7" fill={BODY} />
          </motion.g>
          {/* Bending arm anchored to floor */}
          <motion.path
            fill="none"
            stroke={BODY}
            strokeWidth="9"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M182 88 L174 114 L182 135"
            {...anim({ d: ['M182 88 L176 114 L182 135', 'M186 112 L162 110 L182 135', 'M182 88 L176 114 L182 135'] })}
          />
        </g>
      )}

      {demoKind === 'press' && (
        <g>
          <rect x="116" y="135" width="16" height="7" rx="3.5" fill={BODY_DIM} />
          <rect x="148" y="135" width="16" height="7" rx="3.5" fill={BODY_DIM} />
          <line x1="126" y1="92" x2="124" y2="135" stroke={BODY_DIM} strokeWidth="11" strokeLinecap="round" />
          <line x1="154" y1="92" x2="156" y2="135" stroke={BODY_DIM} strokeWidth="11" strokeLinecap="round" />
          <rect x="122" y="52" width="36" height="44" rx="13" fill={BODY} />
          <circle cx="140" cy="37" r="11" fill={HEAD} />
          {/* Shoulder caps highlighted */}
          <circle cx="118" cy="60" r="8" fill={ACTIVE} />
          <circle cx="162" cy="60" r="8" fill={ACTIVE} />
          {/* Arms + Dumbbells pressing overhead */}
          <motion.g {...anim({ y: [22, -24, 22] })}>
            <line x1="94" y1="44" x2="112" y2="44" stroke={EQUIP} strokeWidth="8" strokeLinecap="round" />
            <line x1="168" y1="44" x2="186" y2="44" stroke={EQUIP} strokeWidth="8" strokeLinecap="round" />
            <rect x="91" y="36" width="6" height="16" rx="2" fill={ACTIVE} />
            <rect x="109" y="36" width="6" height="16" rx="2" fill={ACTIVE} />
            <rect x="165" y="36" width="6" height="16" rx="2" fill={ACTIVE} />
            <rect x="183" y="36" width="6" height="16" rx="2" fill={ACTIVE} />
          </motion.g>
          <motion.path fill="none" stroke={BODY} strokeWidth="8.5" strokeLinecap="round" d="M118 60 L103 66" {...anim({ d: ['M118 60 L102 68 L103 66', 'M118 60 L103 40 L103 20', 'M118 60 L102 68 L103 66'] })} />
          <motion.path fill="none" stroke={BODY} strokeWidth="8.5" strokeLinecap="round" d="M162 60 L177 66" {...anim({ d: ['M162 60 L178 68 L177 66', 'M162 60 L177 40 L177 20', 'M162 60 L178 68 L177 66'] })} />
        </g>
      )}

      {demoKind === 'pull' && (
        <g>
          {/* Pull-up bar frame */}
          <line x1="72" y1="22" x2="208" y2="22" stroke={EQUIP} strokeWidth="5" strokeLinecap="round" />
          <line x1="78" y1="22" x2="78" y2="142" stroke="#1E4D3E" strokeWidth="4" />
          <line x1="202" y1="22" x2="202" y2="142" stroke="#1E4D3E" strokeWidth="4" />
          {/* Hands gripping bar */}
          <circle cx="106" cy="22" r="5" fill={BODY} />
          <circle cx="174" cy="22" r="5" fill={BODY} />
          {/* Dynamic pulling arms */}
          <motion.path fill="none" stroke={BODY} strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" d="M106 22 L114 54 L124 66" {...anim({ d: ['M106 22 L112 52 L124 72', 'M106 22 L98 46 L124 44', 'M106 22 L112 52 L124 72'] })} />
          <motion.path fill="none" stroke={BODY} strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" d="M174 22 L166 54 L156 66" {...anim({ d: ['M174 22 L168 52 L156 72', 'M174 22 L182 46 L156 44', 'M174 22 L168 52 L156 72'] })} />
          {/* Body rising */}
          <motion.g {...anim({ y: [24, -6, 24] })}>
            <rect x="122" y="42" width="36" height="44" rx="13" fill={ACTIVE} />
            <circle cx="140" cy="28" r="10.5" fill={HEAD} />
            <line x1="130" y1="84" x2="128" y2="114" stroke={BODY_DIM} strokeWidth="10" strokeLinecap="round" />
            <line x1="150" y1="84" x2="152" y2="114" stroke={BODY_DIM} strokeWidth="10" strokeLinecap="round" />
          </motion.g>
        </g>
      )}

      {(demoKind === 'row' || demoKind === 'hinge') && (
        <g>
          <rect x="108" y="135" width="22" height="7" rx="3.5" fill={BODY_DIM} />
          <line x1="120" y1="135" x2="124" y2="90" stroke={BODY_DIM} strokeWidth="12" strokeLinecap="round" />
          {/* Hinged Torso */}
          <motion.g style={{ originX: '124px', originY: '90px' }} {...anim({ rotate: demoKind === 'hinge' ? [8, 52, 8] : [42, 38, 42] })}>
            <rect x="112" y="42" width="24" height="50" rx="11" fill={ACTIVE} />
            <circle cx="124" cy="28" r="10.5" fill={HEAD} />
            {/* Pulling arm */}
            <motion.path
              fill="none"
              stroke={BODY}
              strokeWidth="8.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M126 52 L144 82"
              {...anim({
                d:
                  demoKind === 'row'
                    ? ['M126 52 L142 86 L146 106', 'M126 52 L108 66 L128 84', 'M126 52 L142 86 L146 106']
                    : ['M126 52 L134 86 L138 112', 'M126 52 L138 84 L142 110', 'M126 52 L134 86 L138 112'],
              })}
            />
            <circle cx={demoKind === 'row' ? 136 : 140} cy="110" r="9" fill={EQUIP} />
          </motion.g>
        </g>
      )}

      {demoKind === 'curl' && (
        <g>
          <rect x="118" y="135" width="16" height="7" rx="3.5" fill={BODY_DIM} />
          <rect x="146" y="135" width="16" height="7" rx="3.5" fill={BODY_DIM} />
          <line x1="128" y1="90" x2="126" y2="135" stroke={BODY_DIM} strokeWidth="11" strokeLinecap="round" />
          <line x1="152" y1="90" x2="154" y2="135" stroke={BODY_DIM} strokeWidth="11" strokeLinecap="round" />
          <rect x="122" y="48" width="36" height="46" rx="13" fill={BODY} />
          <circle cx="140" cy="32" r="11" fill={HEAD} />
          {/* Upper arms pinned */}
          <line x1="116" y1="56" x2="112" y2="84" stroke={ACTIVE} strokeWidth="10" strokeLinecap="round" />
          <line x1="164" y1="56" x2="168" y2="84" stroke={ACTIVE} strokeWidth="10" strokeLinecap="round" />
          {/* Forearms curling */}
          <motion.g style={{ originX: '112px', originY: '84px' }} {...anim({ rotate: [120, 12, 120] })}>
            <line x1="112" y1="84" x2="112" y2="54" stroke={BODY} strokeWidth="8.5" strokeLinecap="round" />
            <rect x="103" y="46" width="18" height="8" rx="3" fill={EQUIP} />
          </motion.g>
          <motion.g style={{ originX: '168px', originY: '84px' }} {...anim({ rotate: [-120, -12, -120] })}>
            <line x1="168" y1="84" x2="168" y2="54" stroke={BODY} strokeWidth="8.5" strokeLinecap="round" />
            <rect x="159" y="46" width="18" height="8" rx="3" fill={EQUIP} />
          </motion.g>
        </g>
      )}

      {demoKind === 'raise' && (
        <g>
          <rect x="118" y="135" width="16" height="7" rx="3.5" fill={BODY_DIM} />
          <rect x="146" y="135" width="16" height="7" rx="3.5" fill={BODY_DIM} />
          <line x1="128" y1="90" x2="126" y2="135" stroke={BODY_DIM} strokeWidth="11" strokeLinecap="round" />
          <line x1="152" y1="90" x2="154" y2="135" stroke={BODY_DIM} strokeWidth="11" strokeLinecap="round" />
          <rect x="122" y="48" width="36" height="46" rx="13" fill={BODY} />
          <circle cx="140" cy="32" r="11" fill={HEAD} />
          <circle cx="118" cy="56" r="8" fill={ACTIVE} />
          <circle cx="162" cy="56" r="8" fill={ACTIVE} />
          <motion.g style={{ originX: '118px', originY: '56px' }} {...anim({ rotate: [6, 82, 6] })}>
            <line x1="118" y1="56" x2="108" y2="98" stroke={BODY} strokeWidth="8.5" strokeLinecap="round" />
            <rect x="100" y="96" width="16" height="7" rx="3" fill={EQUIP} />
          </motion.g>
          <motion.g style={{ originX: '162px', originY: '56px' }} {...anim({ rotate: [-6, -82, -6] })}>
            <line x1="162" y1="56" x2="172" y2="98" stroke={BODY} strokeWidth="8.5" strokeLinecap="round" />
            <rect x="164" y="96" width="16" height="7" rx="3" fill={EQUIP} />
          </motion.g>
        </g>
      )}

      {demoKind === 'lunge' && (
        <motion.g {...anim({ y: [0, 16, 0] })}>
          <circle cx="140" cy="32" r="10.5" fill={HEAD} />
          <rect x="128" y="45" width="24" height="42" rx="11" fill={BODY} />
          <path d="M142 84 L174 102 L174 134" fill="none" stroke={ACTIVE} strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M134 84 L106 112 L88 134" fill="none" stroke={BODY_DIM} strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
        </motion.g>
      )}

      {demoKind === 'plank' && (
        <g>
          <rect x="52" y="137" width="176" height="5" rx="2.5" fill="#1E4D3E" />
          <motion.g {...anim({ y: [0, -3, 0] })}>
            <line x1="74" y1="126" x2="188" y2="98" stroke={ACTIVE} strokeWidth="14" strokeLinecap="round" />
            <circle cx="204" cy="91" r="10.5" fill={HEAD} />
            <path d="M180 103 L180 132 L202 132" fill="none" stroke={BODY} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="70" cy="133" r="5" fill={BODY_DIM} />
          </motion.g>
          <motion.line x1="120" y1="128" x2="160" y2="128" stroke={EQUIP} strokeWidth="2.5" strokeLinecap="round" strokeOpacity="0.6" {...anim({ opacity: [0.3, 0.9, 0.3] })} />
        </g>
      )}

      {demoKind === 'core' && (
        <g>
          <rect x="52" y="137" width="176" height="5" rx="2.5" fill="#1E4D3E" />
          <circle cx="84" cy="120" r="10.5" fill={HEAD} />
          <line x1="96" y1="124" x2="156" y2="128" stroke={ACTIVE} strokeWidth="14" strokeLinecap="round" />
          <motion.path fill="none" stroke={BODY} strokeWidth="10" strokeLinecap="round" d="M154 128 L178 96 L208 92" {...anim({ d: ['M154 128 L176 92 L202 92', 'M154 128 L194 118 L224 124', 'M154 128 L176 92 L202 92'] })} />
          <motion.line x1="112" y1="122" x2="108" y2="82" stroke={EQUIP} strokeWidth="8" strokeLinecap="round" {...anim({ x2: [110, 74, 110], y2: [78, 114, 78] })} />
        </g>
      )}

      {demoKind === 'jump' && (
        <motion.g {...anim({ y: [0, -22, 0] })}>
          <circle cx="140" cy="36" r="10.5" fill={HEAD} />
          <rect x="124" y="49" width="32" height="40" rx="12" fill={ACTIVE} />
          <motion.line x1="126" y1="58" x2="94" y2="28" stroke={BODY} strokeWidth="8" strokeLinecap="round" {...anim({ x2: [98, 92, 98], y2: [94, 24, 94] })} />
          <motion.line x1="154" y1="58" x2="186" y2="28" stroke={BODY} strokeWidth="8" strokeLinecap="round" {...anim({ x2: [182, 188, 182], y2: [94, 24, 94] })} />
          <motion.line x1="130" y1="88" x2="108" y2="132" stroke={BODY_DIM} strokeWidth="10" strokeLinecap="round" {...anim({ x2: [122, 102, 122] })} />
          <motion.line x1="150" y1="88" x2="172" y2="132" stroke={BODY_DIM} strokeWidth="10" strokeLinecap="round" {...anim({ x2: [158, 178, 158] })} />
        </motion.g>
      )}

      {demoKind === 'calf' && (
        <g>
          <rect x="108" y="132" width="64" height="10" rx="3" fill="#1E4D3E" />
          <motion.g {...anim({ y: [0, -16, 0] })}>
            <circle cx="140" cy="28" r="11" fill={HEAD} />
            <rect x="124" y="42" width="32" height="44" rx="12" fill={BODY} />
            <line x1="130" y1="86" x2="128" y2="128" stroke={ACTIVE} strokeWidth="11" strokeLinecap="round" />
            <line x1="150" y1="86" x2="152" y2="128" stroke={ACTIVE} strokeWidth="11" strokeLinecap="round" />
          </motion.g>
        </g>
      )}

      {demoKind === 'stretch' && (
        <g>
          <rect x="52" y="137" width="176" height="5" rx="2.5" fill="#1E4D3E" />
          <line x1="94" y1="98" x2="94" y2="136" stroke={BODY_DIM} strokeWidth="10" strokeLinecap="round" />
          <line x1="178" y1="98" x2="178" y2="136" stroke={BODY_DIM} strokeWidth="10" strokeLinecap="round" />
          <circle cx="192" cy="86" r="10.5" fill={HEAD} />
          <motion.path
            fill="none"
            stroke={ACTIVE}
            strokeWidth="13"
            strokeLinecap="round"
            d="M94 98 Q136 74 178 98"
            {...anim({ d: ['M94 98 Q136 62 178 98', 'M94 98 Q136 122 178 98', 'M94 98 Q136 62 178 98'] })}
          />
        </g>
      )}
    </svg>
  );
}

/**
 * 100% In-App Studio Exercise Demo Player (ZERO YouTube / external redirects).
 * Includes play/pause, speed control (0.75x / 1x / 1.25x), live breathing phase cue,
 * timeline scrubber loop, active muscle highlight, form cues, and full-screen modal view.
 */
export function ExerciseFormPlayer({
  name,
  demoKind,
  formCues,
  paused = false,
}: ExerciseFormPlayerProps) {
  const [localPaused, setLocalPaused] = useState(false);
  const [speed, setSpeed] = useState<0.75 | 1 | 1.25>(1);
  const [expanded, setExpanded] = useState(false);
  const [phaseIdx, setPhaseIdx] = useState<0 | 1>(0);

  const meta = TEMPO_MAP[demoKind] || TEMPO_MAP.squat;
  const duration = meta.sec / speed;
  const playing = !paused && !localPaused;

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setPhaseIdx((p) => (p === 0 ? 1 : 0));
    }, Math.round((duration * 1000) / 2));
    return () => window.clearInterval(id);
  }, [playing, duration]);

  const cycleSpeed = () => setSpeed((s) => (s === 0.75 ? 1 : s === 1 ? 1.25 : 0.75));

  return (
    <>
      <div className="rounded-2xl bg-[#0B1F19] border border-[#1E473B] overflow-hidden">
        {/* Top Overlay Bar */}
        <div className="flex items-center justify-between px-3 pt-2.5 pb-1">
          <div className="flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${playing ? 'bg-[#7CE0B9]' : 'bg-[#F0B95A]'}`} />
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#9FD6C2]">
              {meta.target}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <span className="px-2 py-0.5 rounded-full bg-[#153D31] text-[#7CE0B9] text-[10px] font-bold flex items-center gap-1">
              <Wind className="w-2.5 h-2.5" /> {phaseIdx === 0 ? meta.breathA : meta.breathB}
            </span>
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="p-1 rounded-lg bg-white/10 text-[#CBECE0]"
              aria-label="Expand demo"
            >
              <Maximize2 className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Animated Studio Stage */}
        <div className="h-[156px] px-2">
          <AthleteScene demoKind={demoKind} playing={playing} duration={duration} />
        </div>

        {/* Video-style Scrubber Bar & Controls */}
        <div className="bg-[#122B23] border-t border-[#1E473B] px-3 py-2 space-y-2">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] font-bold text-[#CBECE0]">
              <span>{phaseIdx === 0 ? meta.phaseA : meta.phaseB}</span>
              <span className="text-[#7CE0B9]">{speed}x tempo</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <motion.div
                key={`${demoKind}-${speed}-${playing}`}
                initial={{ width: '0%' }}
                animate={playing ? { width: ['0%', '50%', '100%'] } : { width: '35%' }}
                transition={playing ? { duration, repeat: Infinity, ease: 'linear' } : {}}
                className="h-full rounded-full bg-[#7CE0B9]"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setLocalPaused((p) => !p)}
                className="px-2.5 py-1 rounded-lg bg-[#0E2F26] text-white text-[10px] font-bold flex items-center gap-1"
              >
                {playing ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                {playing ? 'Pause' : 'Play'}
              </button>
              <button
                type="button"
                onClick={cycleSpeed}
                className="px-2 py-1 rounded-lg bg-white/10 text-[#CBECE0] text-[10px] font-bold"
              >
                {speed}×
              </button>
            </div>
            <span className="text-[10px] font-semibold text-[#8FBAA9]">In-app demo · Offline</span>
          </div>

          <div className="pt-1 border-t border-white/10 space-y-1">
            {formCues.map((cue, idx) => (
              <div key={idx} className="flex items-start gap-1.5 text-[11px] text-[#DCEEE6]">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#7CE0B9] shrink-0 mt-0.5" />
                <span>{cue}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Fullscreen In-App Demo Modal */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[120] bg-[#081713] p-5 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between safe-pt pt-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#7CE0B9]">{meta.target}</p>
                <h3 className="font-display font-bold text-xl text-white">{name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="p-2.5 rounded-xl bg-white/10 text-white"
                aria-label="Close fullscreen demo"
              >
                <Minimize2 className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 flex items-center justify-center py-6">
              <div className="w-full max-w-md aspect-[16/10] bg-[#0F2B23] border border-[#235445] rounded-3xl p-4">
                <AthleteScene demoKind={demoKind} playing={playing} duration={duration} />
              </div>
            </div>

            <div className="space-y-3 safe-pb">
              <div className="flex items-center justify-center gap-2 text-sm font-bold text-[#7CE0B9]">
                <Wind className="w-4 h-4" />
                {phaseIdx === 0 ? `${meta.breathA} · ${meta.phaseA}` : `${meta.breathB} · ${meta.phaseB}`}
              </div>
              <div className="space-y-1.5 bg-[#0F2B23] border border-[#235445] rounded-2xl p-4">
                {formCues.map((cue, idx) => (
                  <div key={idx} className="flex items-start gap-2 text-xs text-[#E8F5EF]">
                    <CheckCircle2 className="w-4 h-4 text-[#7CE0B9] shrink-0 mt-0.5" />
                    <span>{cue}</span>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
