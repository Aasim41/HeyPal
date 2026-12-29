'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ExternalLink, Play, CheckCircle2, Info } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import type { ExerciseDemoKind } from '@/lib/workoutStats';

interface ExerciseFormPlayerProps {
  name: string;
  demoKind: ExerciseDemoKind;
  formCues: [string, string, string];
  videoQuery: string;
  paused?: boolean;
}

/**
 * Offline-first animated biomechanical form demonstration + 1-tap HD YouTube form tutorial.
 * Always renders instantly with zero buffering, broken embeds, or external CDN dependency.
 */
export function ExerciseFormPlayer({
  name,
  demoKind,
  formCues,
  videoQuery,
  paused = false,
}: ExerciseFormPlayerProps) {
  const [showCues, setShowCues] = useState(true);

  const openVideoTutorial = async () => {
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(videoQuery)}`;
    try {
      if (Capacitor.isNativePlatform()) {
        await Browser.open({ url });
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    } catch {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const anim = (target: any, duration = 2.2) =>
    paused
      ? { animate: {} }
      : {
          animate: target,
          transition: { duration, repeat: Infinity, ease: 'easeInOut' as const },
        };

  return (
    <div className="rounded-2xl bg-[#0B1F19] border border-[#1E473B] overflow-hidden">
      {/* Studio Animated Viewport */}
      <div className="relative h-40 flex items-center justify-center px-4">
        <div className="absolute top-2.5 left-3 flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#7CE0B9]" />
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#9FD6C2]">
            Form Demo · Live Loop
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowCues((v) => !v)}
          className="absolute top-2 right-2.5 px-2 py-1 rounded-lg bg-white/10 text-[10px] font-bold text-[#CBECE0] flex items-center gap-1"
        >
          <Info className="w-3 h-3" /> {showCues ? 'Hide cues' : 'Form cues'}
        </button>

        <svg viewBox="0 0 220 120" className="w-full max-w-[240px] h-[116px]" aria-label={`${name} form animation`}>
          {/* Studio Floor Line */}
          <line x1="20" y1="104" x2="200" y2="104" stroke="#235445" strokeWidth="2" strokeLinecap="round" />

          {demoKind === 'squat' && (
            <motion.g {...anim({ y: [0, 18, 0] }, 2.4)}>
              {/* Head */}
              <circle cx="110" cy="24" r="9" fill="#7CE0B9" />
              {/* Barbell */}
              <line x1="78" y1="36" x2="142" y2="36" stroke="#E27A46" strokeWidth="4" strokeLinecap="round" />
              <circle cx="76" cy="36" r="5" fill="#F5BE98" />
              <circle cx="144" cy="36" r="5" fill="#F5BE98" />
              {/* Torso */}
              <line x1="110" y1="35" x2="110" y2="68" stroke="#E8F5EF" strokeWidth="7" strokeLinecap="round" />
              {/* Legs */}
              <motion.path
                d="M110 68 L94 86 L96 102"
                fill="none"
                stroke="#7CE0B9"
                strokeWidth="6"
                strokeLinecap="round"
                strokeLinejoin="round"
                {...anim({ d: ['M110 68 L94 86 L96 102', 'M110 68 L82 78 L96 84', 'M110 68 L94 86 L96 102'] }, 2.4)}
              />
              <motion.path
                d="M110 68 L126 86 L124 102"
                fill="none"
                stroke="#7CE0B9"
                strokeWidth="6"
                strokeLinecap="round"
                strokeLinejoin="round"
                {...anim({ d: ['M110 68 L126 86 L124 102', 'M110 68 L138 78 L124 84', 'M110 68 L126 86 L124 102'] }, 2.4)}
              />
            </motion.g>
          )}

          {demoKind === 'pushup' && (
            <motion.g {...anim({ y: [0, 18, 0] }, 2.0)}>
              {/* Straight body plank */}
              <line x1="68" y1="54" x2="152" y2="74" stroke="#E8F5EF" strokeWidth="7" strokeLinecap="round" />
              <circle cx="162" cy="70" r="8" fill="#7CE0B9" />
              {/* Arms pushing */}
              <motion.path
                d="M142 71 L144 102"
                fill="none"
                stroke="#E27A46"
                strokeWidth="6"
                strokeLinecap="round"
                {...anim({ d: ['M142 71 L144 102', 'M142 71 L130 78 L144 84', 'M142 71 L144 102'] }, 2.0)}
              />
              {/* Feet pivot */}
              <circle cx="64" cy="100" r="4" fill="#9ED4C1" />
              <line x1="68" y1="54" x2="64" y2="100" stroke="#7CE0B9" strokeWidth="5" strokeLinecap="round" />
            </motion.g>
          )}

          {demoKind === 'press' && (
            <g>
              <circle cx="110" cy="34" r="9" fill="#7CE0B9" />
              <line x1="110" y1="45" x2="110" y2="78" stroke="#E8F5EF" strokeWidth="7" strokeLinecap="round" />
              <line x1="100" y1="78" x2="96" y2="102" stroke="#7CE0B9" strokeWidth="6" strokeLinecap="round" />
              <line x1="120" y1="78" x2="124" y2="102" stroke="#7CE0B9" strokeWidth="6" strokeLinecap="round" />
              {/* Moving bar + forearms */}
              <motion.g {...anim({ y: [18, -14, 18] }, 2.1)}>
                <line x1="74" y1="30" x2="146" y2="30" stroke="#E27A46" strokeWidth="4" strokeLinecap="round" />
                <circle cx="72" cy="30" r="5" fill="#F5BE98" />
                <circle cx="148" cy="30" r="5" fill="#F5BE98" />
                <line x1="88" y1="30" x2="94" y2="54" stroke="#E8F5EF" strokeWidth="5" strokeLinecap="round" />
                <line x1="132" y1="30" x2="126" y2="54" stroke="#E8F5EF" strokeWidth="5" strokeLinecap="round" />
              </motion.g>
            </g>
          )}

          {demoKind === 'pull' && (
            <g>
              {/* Overhead bar */}
              <line x1="58" y1="20" x2="162" y2="20" stroke="#9ED4C1" strokeWidth="4" strokeLinecap="round" />
              <motion.g {...anim({ y: [22, -4, 22] }, 2.2)}>
                <circle cx="110" cy="40" r="8" fill="#7CE0B9" />
                <line x1="110" y1="49" x2="110" y2="78" stroke="#E8F5EF" strokeWidth="7" strokeLinecap="round" />
                <line x1="102" y1="78" x2="98" y2="96" stroke="#7CE0B9" strokeWidth="5" strokeLinecap="round" />
                <line x1="118" y1="78" x2="122" y2="96" stroke="#7CE0B9" strokeWidth="5" strokeLinecap="round" />
                <line x1="94" y1="54" x2="86" y2="22" stroke="#E27A46" strokeWidth="5" strokeLinecap="round" />
                <line x1="126" y1="54" x2="134" y2="22" stroke="#E27A46" strokeWidth="5" strokeLinecap="round" />
              </motion.g>
            </g>
          )}

          {(demoKind === 'row' || demoKind === 'hinge') && (
            <g>
              <line x1="96" y1="74" x2="92" y2="102" stroke="#7CE0B9" strokeWidth="6" strokeLinecap="round" />
              <line x1="116" y1="74" x2="118" y2="102" stroke="#7CE0B9" strokeWidth="6" strokeLinecap="round" />
              <motion.g
                style={{ originX: '106px', originY: '74px' }}
                {...anim({ rotate: [0, 32, 0] }, 2.3)}
              >
                <line x1="106" y1="74" x2="126" y2="40" stroke="#E8F5EF" strokeWidth="7" strokeLinecap="round" />
                <circle cx="132" cy="31" r="8" fill="#7CE0B9" />
                <line x1="120" y1="50" x2="136" y2="76" stroke="#E27A46" strokeWidth="5" strokeLinecap="round" />
                <circle cx="136" cy="79" r="5" fill="#F5BE98" />
              </motion.g>
            </g>
          )}

          {demoKind === 'curl' && (
            <g>
              <circle cx="110" cy="28" r="9" fill="#7CE0B9" />
              <line x1="110" y1="39" x2="110" y2="78" stroke="#E8F5EF" strokeWidth="7" strokeLinecap="round" />
              <line x1="102" y1="78" x2="98" y2="102" stroke="#7CE0B9" strokeWidth="6" strokeLinecap="round" />
              <line x1="118" y1="78" x2="122" y2="102" stroke="#7CE0B9" strokeWidth="6" strokeLinecap="round" />
              {/* Upper arms pinned */}
              <line x1="94" y1="45" x2="92" y2="68" stroke="#E8F5EF" strokeWidth="5" strokeLinecap="round" />
              <line x1="126" y1="45" x2="128" y2="68" stroke="#E8F5EF" strokeWidth="5" strokeLinecap="round" />
              {/* Curling forearms */}
              <motion.g style={{ originX: '92px', originY: '68px' }} {...anim({ rotate: [75, -20, 75] }, 1.9)}>
                <line x1="92" y1="68" x2="92" y2="46" stroke="#E27A46" strokeWidth="5" strokeLinecap="round" />
                <circle cx="92" cy="44" r="4.5" fill="#F5BE98" />
              </motion.g>
              <motion.g style={{ originX: '128px', originY: '68px' }} {...anim({ rotate: [-75, 20, -75] }, 1.9)}>
                <line x1="128" y1="68" x2="128" y2="46" stroke="#E27A46" strokeWidth="5" strokeLinecap="round" />
                <circle cx="128" cy="44" r="4.5" fill="#F5BE98" />
              </motion.g>
            </g>
          )}

          {demoKind === 'raise' && (
            <g>
              <circle cx="110" cy="28" r="9" fill="#7CE0B9" />
              <line x1="110" y1="39" x2="110" y2="78" stroke="#E8F5EF" strokeWidth="7" strokeLinecap="round" />
              <line x1="102" y1="78" x2="98" y2="102" stroke="#7CE0B9" strokeWidth="6" strokeLinecap="round" />
              <line x1="118" y1="78" x2="122" y2="102" stroke="#7CE0B9" strokeWidth="6" strokeLinecap="round" />
              <motion.g style={{ originX: '95px', originY: '45px' }} {...anim({ rotate: [0, 78, 0] }, 2.1)}>
                <line x1="95" y1="45" x2="88" y2="74" stroke="#E27A46" strokeWidth="5" strokeLinecap="round" />
                <circle cx="88" cy="76" r="4.5" fill="#F5BE98" />
              </motion.g>
              <motion.g style={{ originX: '125px', originY: '45px' }} {...anim({ rotate: [0, -78, 0] }, 2.1)}>
                <line x1="125" y1="45" x2="132" y2="74" stroke="#E27A46" strokeWidth="5" strokeLinecap="round" />
                <circle cx="132" cy="76" r="4.5" fill="#F5BE98" />
              </motion.g>
            </g>
          )}

          {demoKind === 'lunge' && (
            <motion.g {...anim({ y: [0, 14, 0] }, 2.3)}>
              <circle cx="110" cy="28" r="8" fill="#7CE0B9" />
              <line x1="110" y1="37" x2="110" y2="68" stroke="#E8F5EF" strokeWidth="7" strokeLinecap="round" />
              <path d="M110 68 L134 80 L134 102" fill="none" stroke="#7CE0B9" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M110 68 L88 86 L74 102" fill="none" stroke="#E27A46" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
            </motion.g>
          )}

          {demoKind === 'plank' && (
            <motion.g {...anim({ y: [0, -2.5, 0] }, 2.4)}>
              <line x1="58" y1="90" x2="148" y2="76" stroke="#E8F5EF" strokeWidth="7" strokeLinecap="round" />
              <circle cx="158" cy="72" r="8" fill="#7CE0B9" />
              <path d="M142 78 L142 100 L158 100" fill="none" stroke="#E27A46" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="54" cy="96" r="4" fill="#9ED4C1" />
            </motion.g>
          )}

          {demoKind === 'core' && (
            <g>
              <circle cx="72" cy="86" r="8" fill="#7CE0B9" />
              <line x1="80" y1="90" x2="122" y2="94" stroke="#E8F5EF" strokeWidth="7" strokeLinecap="round" />
              <motion.line x1="122" y1="94" x2="152" y2="60" stroke="#E27A46" strokeWidth="6" strokeLinecap="round" {...anim({ x2: [152, 166, 152], y2: [52, 86, 52] }, 2.1)} />
              <motion.line x1="94" y1="88" x2="72" y2="56" stroke="#7CE0B9" strokeWidth="5" strokeLinecap="round" {...anim({ x2: [90, 62, 90], y2: [56, 78, 56] }, 2.1)} />
            </g>
          )}

          {demoKind === 'jump' && (
            <motion.g {...anim({ y: [0, -14, 0] }, 1.1)}>
              <circle cx="110" cy="30" r="8" fill="#7CE0B9" />
              <line x1="110" y1="39" x2="110" y2="70" stroke="#E8F5EF" strokeWidth="7" strokeLinecap="round" />
              <motion.line x1="104" y1="46" x2="80" y2="26" stroke="#E27A46" strokeWidth="5" strokeLinecap="round" {...anim({ x2: [86, 76, 86], y2: [66, 22, 66] }, 1.1)} />
              <motion.line x1="116" y1="46" x2="140" y2="26" stroke="#E27A46" strokeWidth="5" strokeLinecap="round" {...anim({ x2: [134, 144, 134], y2: [66, 22, 66] }, 1.1)} />
              <motion.line x1="106" y1="70" x2="88" y2="100" stroke="#7CE0B9" strokeWidth="5" strokeLinecap="round" {...anim({ x2: [102, 84, 102] }, 1.1)} />
              <motion.line x1="114" y1="70" x2="132" y2="100" stroke="#7CE0B9" strokeWidth="5" strokeLinecap="round" {...anim({ x2: [118, 136, 118] }, 1.1)} />
            </motion.g>
          )}

          {demoKind === 'calf' && (
            <motion.g {...anim({ y: [0, -12, 0] }, 1.7)}>
              <circle cx="110" cy="24" r="9" fill="#7CE0B9" />
              <line x1="110" y1="35" x2="110" y2="74" stroke="#E8F5EF" strokeWidth="7" strokeLinecap="round" />
              <line x1="102" y1="74" x2="102" y2="100" stroke="#E27A46" strokeWidth="6" strokeLinecap="round" />
              <line x1="118" y1="74" x2="118" y2="100" stroke="#E27A46" strokeWidth="6" strokeLinecap="round" />
            </motion.g>
          )}

          {demoKind === 'stretch' && (
            <g>
              <circle cx="152" cy="70" r="8" fill="#7CE0B9" />
              <line x1="78" y1="76" x2="78" y2="102" stroke="#7CE0B9" strokeWidth="6" strokeLinecap="round" />
              <line x1="142" y1="76" x2="142" y2="102" stroke="#7CE0B9" strokeWidth="6" strokeLinecap="round" />
              <motion.path
                d="M78 76 Q110 56 142 76"
                fill="none"
                stroke="#E27A46"
                strokeWidth="7"
                strokeLinecap="round"
                {...anim({ d: ['M78 76 Q110 50 142 76', 'M78 76 Q110 92 142 76', 'M78 76 Q110 50 142 76'] }, 3.0)}
              />
            </g>
          )}
        </svg>
      </div>

      {/* Form Cues + Watch Real Video CTA */}
      <div className="bg-[#122B23] border-t border-[#1E473B] px-3 py-2.5 space-y-2">
        {showCues && (
          <div className="space-y-1">
            {formCues.map((cue, idx) => (
              <div key={idx} className="flex items-start gap-1.5 text-[11px] text-[#DCEEE6]">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#7CE0B9] shrink-0 mt-0.5" />
                <span>{cue}</span>
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={openVideoTutorial}
          className="w-full py-2 px-3 rounded-xl bg-[#E27A46] text-white text-[11px] font-bold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
        >
          <Play className="w-3.5 h-3.5 fill-current" /> Watch HD Form Video <ExternalLink className="w-3 h-3 opacity-80" />
        </button>
      </div>
    </div>
  );
}
