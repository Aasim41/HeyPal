'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, RotateCw } from 'lucide-react';
import {
  MUSCLE_GROUPS,
  type MuscleGroupId,
  type MuscleRecoveryStatus,
} from '@/lib/workoutStats';

interface MuscleRecoveryMapProps {
  recovery: Record<MuscleGroupId, MuscleRecoveryStatus>;
  onTrainMuscle: (templateId: string, label: string) => void;
}

const STATUS_COLOR = {
  fresh: '#8AD6B5',
  recovering: '#F0C77C',
  fatigued: '#E07443',
};

const STATUS_TEXT = {
  fresh: { label: 'Fresh & ready', badgeBg: '#E3F6ED', badgeFg: '#145C42' },
  recovering: { label: 'Recovering', badgeBg: '#FCF2DE', badgeFg: '#8A5B14' },
  fatigued: { label: 'Trained today', badgeBg: '#FBEAE2', badgeFg: '#9E4018' },
};

export function MuscleRecoveryMap({ recovery, onTrainMuscle }: MuscleRecoveryMapProps) {
  const [view, setView] = useState<'front' | 'back'>('front');
  const [selectedId, setSelectedId] = useState<MuscleGroupId>('chest');

  const selectedMeta = MUSCLE_GROUPS.find((m) => m.id === selectedId) || MUSCLE_GROUPS[0];
  const selectedRec = recovery[selectedId] || { id: selectedId, recoveryPct: 100, status: 'fresh', daysAgo: null };
  const selectedStyle = STATUS_TEXT[selectedRec.status];

  const fillFor = (id: MuscleGroupId) => STATUS_COLOR[recovery[id]?.status || 'fresh'];
  const strokeFor = (id: MuscleGroupId) => (selectedId === id ? '#0E2F26' : '#FFFFFF');
  const swFor = (id: MuscleGroupId) => (selectedId === id ? 2.5 : 1.2);

  const pick = (id: MuscleGroupId) => setSelectedId(id);

  return (
    <div className="bg-white border border-[#C2DCD2] rounded-3xl p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-[#0E2F26]">Muscle Recovery Map</h3>
          <p className="text-[10px] text-[#557B6D]">Tap any zone to inspect readiness</p>
        </div>
        <button
          type="button"
          onClick={() => {
            const next = view === 'front' ? 'back' : 'front';
            setView(next);
            setSelectedId(next === 'front' ? 'chest' : 'back');
          }}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#EAF4F0] border border-[#C7E0D6] text-[11px] font-bold text-[#154C3D] active:scale-95 transition-transform"
        >
          <RotateCw className="w-3 h-3" /> {view === 'front' ? 'Back view' : 'Front view'}
        </button>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-3 text-[10px] font-semibold text-[#4B7062]">
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-full bg-[#8AD6B5]" /> Ready
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-full bg-[#F0C77C]" /> Recovering
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-full bg-[#E07443]" /> Fatigued
        </span>
      </div>

      <div className="grid grid-cols-[126px_1fr] gap-3 items-center">
        {/* Flat Geometric Silhouette */}
        <div className="bg-[#F3F8F6] border border-[#DCEAE4] rounded-2xl py-2.5 flex items-center justify-center">
          <AnimatePresence mode="wait">
            <motion.svg
              key={view}
              initial={{ opacity: 0, rotateY: 30 }}
              animate={{ opacity: 1, rotateY: 0 }}
              exit={{ opacity: 0, rotateY: -30 }}
              transition={{ duration: 0.22 }}
              viewBox="0 0 120 220"
              className="w-[106px] h-[196px]"
              role="img"
              aria-label={`Interactive ${view} muscle recovery map`}
            >
              {/* Head & Neck */}
              <circle cx="60" cy="20" r="13" fill="#CBDCD5" />
              <rect x="54" y="32" width="12" height="9" rx="4" fill="#CBDCD5" />

              {view === 'front' ? (
                <>
                  {/* Shoulders */}
                  <ellipse cx="32" cy="50" rx="11" ry="9" fill={fillFor('shoulders')} stroke={strokeFor('shoulders')} strokeWidth={swFor('shoulders')} className="cursor-pointer" onClick={() => pick('shoulders')} />
                  <ellipse cx="88" cy="50" rx="11" ry="9" fill={fillFor('shoulders')} stroke={strokeFor('shoulders')} strokeWidth={swFor('shoulders')} className="cursor-pointer" onClick={() => pick('shoulders')} />

                  {/* Chest */}
                  <path d="M40 42 H80 Q82 42 82 46 L79 68 Q60 73 41 68 L38 46 Q38 42 40 42 Z" fill={fillFor('chest')} stroke={strokeFor('chest')} strokeWidth={swFor('chest')} className="cursor-pointer" onClick={() => pick('chest')} />

                  {/* Core / Abs */}
                  <rect x="44" y="72" width="32" height="44" rx="8" fill={fillFor('core')} stroke={strokeFor('core')} strokeWidth={swFor('core')} className="cursor-pointer" onClick={() => pick('core')} />
                  <line x1="60" y1="76" x2="60" y2="112" stroke="#FFFFFF" strokeWidth="1" strokeOpacity="0.6" pointerEvents="none" />
                  <line x1="47" y1="88" x2="73" y2="88" stroke="#FFFFFF" strokeWidth="1" strokeOpacity="0.6" pointerEvents="none" />
                  <line x1="47" y1="101" x2="73" y2="101" stroke="#FFFFFF" strokeWidth="1" strokeOpacity="0.6" pointerEvents="none" />

                  {/* Arms */}
                  <rect x="17" y="59" width="14" height="48" rx="7" fill={fillFor('arms')} stroke={strokeFor('arms')} strokeWidth={swFor('arms')} className="cursor-pointer" onClick={() => pick('arms')} />
                  <rect x="89" y="59" width="14" height="48" rx="7" fill={fillFor('arms')} stroke={strokeFor('arms')} strokeWidth={swFor('arms')} className="cursor-pointer" onClick={() => pick('arms')} />

                  {/* Legs */}
                  <rect x="41" y="120" width="17" height="84" rx="8" fill={fillFor('legs')} stroke={strokeFor('legs')} strokeWidth={swFor('legs')} className="cursor-pointer" onClick={() => pick('legs')} />
                  <rect x="62" y="120" width="17" height="84" rx="8" fill={fillFor('legs')} stroke={strokeFor('legs')} strokeWidth={swFor('legs')} className="cursor-pointer" onClick={() => pick('legs')} />
                </>
              ) : (
                <>
                  {/* Shoulders (rear) */}
                  <ellipse cx="32" cy="50" rx="11" ry="9" fill={fillFor('shoulders')} stroke={strokeFor('shoulders')} strokeWidth={swFor('shoulders')} className="cursor-pointer" onClick={() => pick('shoulders')} />
                  <ellipse cx="88" cy="50" rx="11" ry="9" fill={fillFor('shoulders')} stroke={strokeFor('shoulders')} strokeWidth={swFor('shoulders')} className="cursor-pointer" onClick={() => pick('shoulders')} />

                  {/* Back (upper & lats) */}
                  <path d="M40 42 H80 L83 68 L74 96 H46 L37 68 Z" fill={fillFor('back')} stroke={strokeFor('back')} strokeWidth={swFor('back')} className="cursor-pointer" onClick={() => pick('back')} />
                  <line x1="60" y1="45" x2="60" y2="93" stroke="#FFFFFF" strokeWidth="1" strokeOpacity="0.65" pointerEvents="none" />

                  {/* Arms */}
                  <rect x="17" y="59" width="14" height="48" rx="7" fill={fillFor('arms')} stroke={strokeFor('arms')} strokeWidth={swFor('arms')} className="cursor-pointer" onClick={() => pick('arms')} />
                  <rect x="89" y="59" width="14" height="48" rx="7" fill={fillFor('arms')} stroke={strokeFor('arms')} strokeWidth={swFor('arms')} className="cursor-pointer" onClick={() => pick('arms')} />

                  {/* Glutes */}
                  <rect x="41" y="99" width="38" height="24" rx="10" fill={fillFor('glutes')} stroke={strokeFor('glutes')} strokeWidth={swFor('glutes')} className="cursor-pointer" onClick={() => pick('glutes')} />

                  {/* Legs (hamstrings + calves) */}
                  <rect x="41" y="126" width="17" height="78" rx="8" fill={fillFor('legs')} stroke={strokeFor('legs')} strokeWidth={swFor('legs')} className="cursor-pointer" onClick={() => pick('legs')} />
                  <rect x="62" y="126" width="17" height="78" rx="8" fill={fillFor('legs')} stroke={strokeFor('legs')} strokeWidth={swFor('legs')} className="cursor-pointer" onClick={() => pick('legs')} />
                </>
              )}
            </motion.svg>
          </AnimatePresence>
        </div>

        {/* Selected Muscle Inspector */}
        <AnimatePresence mode="wait">
          <motion.div
            key={selectedId}
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -6 }}
            transition={{ duration: 0.16 }}
            className="space-y-2.5 min-w-0"
          >
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-display font-bold text-base text-[#0E2F26]">{selectedMeta.label}</h4>
                <span className="font-display font-bold text-sm text-[#154C3D] tabular-nums">
                  {selectedRec.recoveryPct}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#E5EFEA] overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${selectedRec.recoveryPct}%` }}
                  transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                  className="h-full rounded-full"
                  style={{ backgroundColor: STATUS_COLOR[selectedRec.status] }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px]">
                <span
                  className="px-2 py-0.5 rounded-full font-bold"
                  style={{ backgroundColor: selectedStyle.badgeBg, color: selectedStyle.badgeFg }}
                >
                  {selectedStyle.label}
                </span>
                <span className="text-[#5C8274] font-semibold">
                  {selectedRec.daysAgo === null
                    ? 'Fresh'
                    : selectedRec.daysAgo === 0
                      ? 'Today'
                      : `${selectedRec.daysAgo}d ago`}
                </span>
              </div>
            </div>

            <div className="space-y-1">
              {selectedMeta.recommendedExercises.map((ex) => (
                <div key={ex.name} className="flex items-center justify-between text-[11px] text-[#285043] bg-[#F4FAF7] rounded-lg px-2 py-1">
                  <span className="font-semibold truncate pr-2">{ex.name}</span>
                  <span className="text-[10px] font-bold text-[#5C8274] shrink-0">{ex.sets}</span>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onTrainMuscle(selectedMeta.defaultTemplateId, selectedMeta.label)}
              className="w-full py-2 px-3 rounded-xl bg-[#0E2F26] text-white text-[11px] font-bold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
            >
              Train {selectedMeta.label} <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
