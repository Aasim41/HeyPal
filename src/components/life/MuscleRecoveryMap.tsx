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

const STATUS_FILL = {
  fresh: '#5FD1A2',
  recovering: '#F0B95A',
  fatigued: '#E36B3B',
};

const STATUS_META = {
  fresh: { label: 'Ready to train', bg: '#153F31', fg: '#7CE0B9' },
  recovering: { label: 'Recovering', bg: '#423117', fg: '#F5CB81' },
  fatigued: { label: 'Trained today', bg: '#472315', fg: '#F79A73' },
};

export function MuscleRecoveryMap({ recovery, onTrainMuscle }: MuscleRecoveryMapProps) {
  const [view, setView] = useState<'front' | 'back'>('front');
  const [selectedId, setSelectedId] = useState<MuscleGroupId>('chest');

  const selectedMeta = MUSCLE_GROUPS.find((m) => m.id === selectedId) || MUSCLE_GROUPS[0];
  const selectedRec = recovery[selectedId] || { id: selectedId, recoveryPct: 100, status: 'fresh', daysAgo: null };
  const statusStyle = STATUS_META[selectedRec.status];

  const fill = (id: MuscleGroupId) => STATUS_FILL[recovery[id]?.status || 'fresh'];
  const stroke = (id: MuscleGroupId) => (selectedId === id ? '#FFFFFF' : '#0B1F19');
  const strokeW = (id: MuscleGroupId) => (selectedId === id ? 2.1 : 1.0);
  const opacity = (id: MuscleGroupId) => (selectedId === id ? 1 : 0.86);

  const flipView = (next: 'front' | 'back') => {
    setView(next);
    if (next === 'front' && (selectedId === 'back' || selectedId === 'glutes')) setSelectedId('chest');
    if (next === 'back' && (selectedId === 'chest' || selectedId === 'core')) setSelectedId('back');
  };

  return (
    <div className="bg-[#0B1F19] text-white border border-[#1E473B] rounded-3xl p-4 space-y-3.5">
      {/* Header + Segmented Front/Back Switch */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="font-display font-bold text-base leading-tight">Muscle Recovery Map</h3>
          <p className="text-[11px] text-[#8BBAA9]">Tap any muscle group to check readiness</p>
        </div>
        <div className="flex p-0.5 rounded-full bg-[#133329] border border-[#235445]">
          {(['front', 'back'] as const).map((side) => (
            <button
              key={side}
              type="button"
              onClick={() => flipView(side)}
              className={`px-3 py-1 rounded-full text-[11px] font-bold capitalize transition-colors ${
                view === side ? 'bg-[#7CE0B9] text-[#0B1F19]' : 'text-[#9AC6B6]'
              }`}
            >
              {side}
            </button>
          ))}
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center justify-between text-[10px] font-semibold text-[#9AC6B6] px-1">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#5FD1A2]" /> Ready
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#F0B95A]" /> Recovering
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#E36B3B]" /> Fatigued
          </span>
        </div>
        <button
          type="button"
          onClick={() => flipView(view === 'front' ? 'back' : 'front')}
          className="inline-flex items-center gap-1 text-[#7CE0B9] font-bold"
        >
          <RotateCw className="w-3 h-3" /> Flip
        </button>
      </div>

      {/* Full-Width Centerpiece Anatomical Diagram */}
      <div className="relative bg-[#102921] border border-[#1E473B] rounded-2xl py-3 flex items-center justify-center overflow-hidden">
        {/* Subtle vertical anatomical center axis */}
        <div className="pointer-events-none absolute inset-y-4 left-1/2 -translate-x-px w-px bg-white/[0.06]" />
        <AnimatePresence mode="wait">
          <motion.svg
            key={view}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            viewBox="0 0 260 470"
            className="w-full max-w-[238px] h-auto select-none"
            role="img"
            aria-label={`Anatomical ${view} body muscle map`}
          >
            {/* Base sculpted body silhouette (head, neck, torso, limbs, hands, feet) */}
            <g fill="#1B3C32" stroke="#2D5A4B" strokeWidth="1.2">
              {/* Head & Ears */}
              <path d="M130 14 C116 14 109 25 109 39 C109 53 117 65 130 67 C143 65 151 53 151 39 C151 25 144 14 130 14 Z" />
              <path d="M109 34 C105 34 104 42 108 46" fill="none" />
              <path d="M151 34 C155 34 156 42 152 46" fill="none" />
              {/* Neck */}
              <path d="M119 64 L117 82 L143 82 L141 64 Z" />
              {/* Left & Right Forearms + Hands */}
              <path d="M62 178 C55 194 47 216 42 238 L39 249 L41 261 C42 264 46 264 47 260 L49 251 L51 265 C52 268 56 268 56 264 L57 252 L59 266 C60 269 63 268 63 264 L64 249 L68 238 C73 216 78 197 80 182 Z" />
              <path d="M198 178 C205 194 213 216 218 238 L221 249 L219 261 C218 264 214 264 213 260 L211 251 L209 265 C208 268 204 268 204 264 L203 252 L201 266 C200 269 197 268 197 264 L196 249 L192 238 C187 216 182 197 180 182 Z" />
              {/* Knee caps / ankles / feet */}
              <path d="M98 334 L122 334 L120 356 L100 356 Z" />
              <path d="M138 334 L162 334 L160 356 L140 356 Z" />
              <path d="M96 426 L112 426 L114 446 C114 452 104 456 91 456 C84 456 81 452 84 447 L96 436 Z" />
              <path d="M164 426 L148 426 L146 446 C146 452 156 456 169 456 C176 456 179 452 176 447 L164 436 Z" />
              {/* Pelvis / hip joint base */}
              <path d="M92 214 L168 214 L170 238 L130 248 L90 238 Z" />
            </g>

            {view === 'front' ? (
              <>
                {/* Face contour details */}
                <path d="M120 40 Q124 38 127 40 M133 40 Q136 38 140 40 M125 54 Q130 57 135 54" fill="none" stroke="#3E7563" strokeWidth="1.2" strokeLinecap="round" pointerEvents="none" />
                {/* Clavicle / Neck Tendons */}
                <path d="M124 68 L120 84 M136 68 L140 84 M130 85 L92 90 M130 85 L168 90" fill="none" stroke="#2D5A4B" strokeWidth="1.2" pointerEvents="none" />

                {/* Upper Trapezius bridge (subtle) */}
                <path d="M117 75 L96 86 L118 88 Z M143 75 L164 86 L142 88 Z" fill="#234B3E" stroke="#0B1F19" strokeWidth="0.8" pointerEvents="none" />

                {/* SHOULDERS (Sculpted Anterior & Lateral Deltoids) */}
                <g className="cursor-pointer" onClick={() => setSelectedId('shoulders')} opacity={opacity('shoulders')}>
                  <path
                    d="M93 86 C78 88 68 99 67 116 C67 125 71 132 76 135 C81 124 89 114 96 105 C96 98 95 92 93 86 Z"
                    fill={fill('shoulders')}
                    stroke={stroke('shoulders')}
                    strokeWidth={strokeW('shoulders')}
                    strokeLinejoin="round"
                  />
                  <path
                    d="M167 86 C182 88 192 99 193 116 C193 125 189 132 184 135 C179 124 171 114 164 105 C164 98 165 92 167 86 Z"
                    fill={fill('shoulders')}
                    stroke={stroke('shoulders')}
                    strokeWidth={strokeW('shoulders')}
                    strokeLinejoin="round"
                  />
                  {/* Deltoid striation lines */}
                  <path d="M84 95 C77 104 75 114 76 125 M176 95 C183 104 185 114 184 125" fill="none" stroke="#0B1F19" strokeOpacity="0.35" strokeWidth="1" pointerEvents="none" />
                </g>

                {/* CHEST (Anatomical Pectoralis Major pair with sternum cleft) */}
                <g className="cursor-pointer" onClick={() => setSelectedId('chest')} opacity={opacity('chest')}>
                  <path
                    d="M96 89 C108 87 120 88 128 94 L128 128 C117 134 102 132 91 124 C90 112 92 99 96 89 Z"
                    fill={fill('chest')}
                    stroke={stroke('chest')}
                    strokeWidth={strokeW('chest')}
                    strokeLinejoin="round"
                  />
                  <path
                    d="M164 89 C152 87 140 88 132 94 L132 128 C143 134 158 132 169 124 C170 112 168 99 164 89 Z"
                    fill={fill('chest')}
                    stroke={stroke('chest')}
                    strokeWidth={strokeW('chest')}
                    strokeLinejoin="round"
                  />
                  {/* Pec muscle fiber lines */}
                  <path d="M97 107 Q112 108 124 104 M96 118 Q110 120 125 118 M163 107 Q148 108 136 104 M164 118 Q150 120 135 118" fill="none" stroke="#0B1F19" strokeOpacity="0.28" strokeWidth="1" pointerEvents="none" />
                </g>

                {/* ARMS (Sculpted Biceps & Brachialis) */}
                <g className="cursor-pointer" onClick={() => setSelectedId('arms')} opacity={opacity('arms')}>
                  <path
                    d="M72 130 C64 140 60 156 62 178 C66 181 74 182 80 180 C84 166 87 148 87 134 C83 133 77 132 72 130 Z"
                    fill={fill('arms')}
                    stroke={stroke('arms')}
                    strokeWidth={strokeW('arms')}
                    strokeLinejoin="round"
                  />
                  <path
                    d="M188 130 C196 140 200 156 198 178 C194 181 186 182 180 180 C176 166 173 148 173 134 C177 133 183 132 188 130 Z"
                    fill={fill('arms')}
                    stroke={stroke('arms')}
                    strokeWidth={strokeW('arms')}
                    strokeLinejoin="round"
                  />
                  {/* Bicep peak contour */}
                  <path d="M74 144 C70 155 70 165 73 173 M186 144 C190 155 190 165 187 173" fill="none" stroke="#0B1F19" strokeOpacity="0.32" strokeWidth="1" pointerEvents="none" />
                </g>

                {/* CORE (6-Pack Rectus Abdominis + External Obliques) */}
                <g className="cursor-pointer" onClick={() => setSelectedId('core')} opacity={opacity('core')}>
                  {/* Left & Right Obliques */}
                  <path
                    d="M92 128 C99 131 107 134 109 144 L108 202 C100 205 93 207 91 213 C90 190 89 156 92 128 Z"
                    fill={fill('core')}
                    stroke={stroke('core')}
                    strokeWidth={strokeW('core')}
                    strokeLinejoin="round"
                  />
                  <path
                    d="M168 128 C161 131 153 134 151 144 L152 202 C160 205 167 207 169 213 C170 190 171 156 168 128 Z"
                    fill={fill('core')}
                    stroke={stroke('core')}
                    strokeWidth={strokeW('core')}
                    strokeLinejoin="round"
                  />
                  {/* 6-Pack Ab Pads */}
                  <rect x="112" y="135" width="16" height="17" rx="5" fill={fill('core')} stroke={stroke('core')} strokeWidth={strokeW('core')} />
                  <rect x="132" y="135" width="16" height="17" rx="5" fill={fill('core')} stroke={stroke('core')} strokeWidth={strokeW('core')} />
                  <rect x="112" y="155" width="16" height="17" rx="5" fill={fill('core')} stroke={stroke('core')} strokeWidth={strokeW('core')} />
                  <rect x="132" y="155" width="16" height="17" rx="5" fill={fill('core')} stroke={stroke('core')} strokeWidth={strokeW('core')} />
                  <rect x="112" y="175" width="16" height="18" rx="5" fill={fill('core')} stroke={stroke('core')} strokeWidth={strokeW('core')} />
                  <rect x="132" y="175" width="16" height="18" rx="5" fill={fill('core')} stroke={stroke('core')} strokeWidth={strokeW('core')} />
                  {/* Lower abs V-taper */}
                  <path d="M112 197 Q121 200 129 197 L128 225 Q116 218 112 204 Z M148 197 Q139 200 131 197 L132 225 Q144 218 148 204 Z" fill={fill('core')} stroke={stroke('core')} strokeWidth={strokeW('core')} />
                </g>

                {/* LEGS (Anatomical Quadriceps — Outer, Mid, Teardrop + Twin Calves) */}
                <g className="cursor-pointer" onClick={() => setSelectedId('legs')} opacity={opacity('legs')}>
                  {/* Left Thigh (Quads) */}
                  <path
                    d="M90 232 C84 258 84 295 94 333 L123 333 C129 298 128 265 123 245 C112 242 100 238 90 232 Z"
                    fill={fill('legs')}
                    stroke={stroke('legs')}
                    strokeWidth={strokeW('legs')}
                    strokeLinejoin="round"
                  />
                  {/* Right Thigh (Quads) */}
                  <path
                    d="M170 232 C176 258 176 295 166 333 L137 333 C131 298 132 265 137 245 C148 242 160 238 170 232 Z"
                    fill={fill('legs')}
                    stroke={stroke('legs')}
                    strokeWidth={strokeW('legs')}
                    strokeLinejoin="round"
                  />
                  {/* Quad head separations */}
                  <path d="M107 245 C103 272 104 300 107 327 M117 268 C119 292 118 312 114 328 M153 245 C157 272 156 300 153 327 M143 268 C141 292 142 312 146 328" fill="none" stroke="#0B1F19" strokeOpacity="0.34" strokeWidth="1.1" pointerEvents="none" />

                  {/* Calves (Front Tibialis + Gastrocnemius Flare) */}
                  <path
                    d="M96 355 C88 372 88 394 96 426 L114 426 C122 396 123 372 119 355 Z"
                    fill={fill('legs')}
                    stroke={stroke('legs')}
                    strokeWidth={strokeW('legs')}
                    strokeLinejoin="round"
                  />
                  <path
                    d="M164 355 C172 372 172 394 164 426 L146 426 C138 396 137 372 141 355 Z"
                    fill={fill('legs')}
                    stroke={stroke('legs')}
                    strokeWidth={strokeW('legs')}
                    strokeLinejoin="round"
                  />
                  <path d="M106 364 L106 416 M154 364 L154 416" fill="none" stroke="#0B1F19" strokeOpacity="0.3" strokeWidth="1" pointerEvents="none" />
                </g>
              </>
            ) : (
              <>
                {/* Hair / Rear skull contour */}
                <path d="M111 33 C114 21 121 16 130 16 C139 16 146 21 149 33" fill="#153129" pointerEvents="none" />

                {/* BACK (Diamond Traps + Wide V-Taper Lats + Erector Spinae) */}
                <g className="cursor-pointer" onClick={() => setSelectedId('back')} opacity={opacity('back')}>
                  {/* Upper Traps */}
                  <path
                    d="M121 67 L94 86 L130 122 L166 86 L139 67 Z"
                    fill={fill('back')}
                    stroke={stroke('back')}
                    strokeWidth={strokeW('back')}
                    strokeLinejoin="round"
                  />
                  {/* Left Lat & Rhomboid */}
                  <path
                    d="M92 104 C85 118 85 136 92 156 L106 188 L128 188 L128 122 Z"
                    fill={fill('back')}
                    stroke={stroke('back')}
                    strokeWidth={strokeW('back')}
                    strokeLinejoin="round"
                  />
                  {/* Right Lat & Rhomboid */}
                  <path
                    d="M168 104 C175 118 175 136 168 156 L154 188 L132 188 L132 122 Z"
                    fill={fill('back')}
                    stroke={stroke('back')}
                    strokeWidth={strokeW('back')}
                    strokeLinejoin="round"
                  />
                  {/* Spine & Lat fiber ridges */}
                  <path d="M110 126 C103 142 102 158 108 176 M150 126 C157 142 158 158 152 176 M130 74 L130 185" fill="none" stroke="#0B1F19" strokeOpacity="0.34" strokeWidth="1.1" pointerEvents="none" />
                </g>

                {/* REAR SHOULDERS */}
                <g className="cursor-pointer" onClick={() => setSelectedId('shoulders')} opacity={opacity('shoulders')}>
                  <path
                    d="M93 86 C78 88 68 99 67 116 C67 125 71 132 76 135 C82 124 90 112 96 102 Z"
                    fill={fill('shoulders')}
                    stroke={stroke('shoulders')}
                    strokeWidth={strokeW('shoulders')}
                    strokeLinejoin="round"
                  />
                  <path
                    d="M167 86 C182 88 192 99 193 116 C193 125 189 132 184 135 C178 124 170 112 164 102 Z"
                    fill={fill('shoulders')}
                    stroke={stroke('shoulders')}
                    strokeWidth={strokeW('shoulders')}
                    strokeLinejoin="round"
                  />
                </g>

                {/* ARMS (Triceps Horseshoe) */}
                <g className="cursor-pointer" onClick={() => setSelectedId('arms')} opacity={opacity('arms')}>
                  <path
                    d="M72 130 C64 140 60 156 62 178 C66 181 74 182 80 180 C84 166 87 148 87 134 C83 133 77 132 72 130 Z"
                    fill={fill('arms')}
                    stroke={stroke('arms')}
                    strokeWidth={strokeW('arms')}
                    strokeLinejoin="round"
                  />
                  <path
                    d="M188 130 C196 140 200 156 198 178 C194 181 186 182 180 180 C176 166 173 148 173 134 C177 133 183 132 188 130 Z"
                    fill={fill('arms')}
                    stroke={stroke('arms')}
                    strokeWidth={strokeW('arms')}
                    strokeLinejoin="round"
                  />
                  {/* Triceps horseshoe lines */}
                  <path d="M77 140 Q72 152 74 168 M183 140 Q188 152 186 168" fill="none" stroke="#0B1F19" strokeOpacity="0.34" strokeWidth="1.1" pointerEvents="none" />
                </g>

                {/* GLUTES (Sculpted Gluteus Maximus Pair) */}
                <g className="cursor-pointer" onClick={() => setSelectedId('glutes')} opacity={opacity('glutes')}>
                  <path
                    d="M104 192 C92 197 87 212 91 232 C98 242 115 245 128 238 L128 196 C120 192 111 190 104 192 Z"
                    fill={fill('glutes')}
                    stroke={stroke('glutes')}
                    strokeWidth={strokeW('glutes')}
                    strokeLinejoin="round"
                  />
                  <path
                    d="M156 192 C168 197 173 212 169 232 C162 242 145 245 132 238 L132 196 C140 192 149 190 156 192 Z"
                    fill={fill('glutes')}
                    stroke={stroke('glutes')}
                    strokeWidth={strokeW('glutes')}
                    strokeLinejoin="round"
                  />
                </g>

                {/* LEGS (Hamstrings + Split Gastrocnemius Calves) */}
                <g className="cursor-pointer" onClick={() => setSelectedId('legs')} opacity={opacity('legs')}>
                  <path
                    d="M91 238 C85 268 87 302 95 334 L123 334 C129 302 128 270 125 242 C113 246 101 244 91 238 Z"
                    fill={fill('legs')}
                    stroke={stroke('legs')}
                    strokeWidth={strokeW('legs')}
                    strokeLinejoin="round"
                  />
                  <path
                    d="M169 238 C175 268 173 302 165 334 L137 334 C131 302 132 270 135 242 C147 246 159 244 169 238 Z"
                    fill={fill('legs')}
                    stroke={stroke('legs')}
                    strokeWidth={strokeW('legs')}
                    strokeLinejoin="round"
                  />
                  <path d="M108 248 L108 326 M152 248 L152 326" fill="none" stroke="#0B1F19" strokeOpacity="0.34" strokeWidth="1.1" pointerEvents="none" />

                  {/* Twin-head Gastrocnemius Calves */}
                  <path
                    d="M96 355 C87 372 88 395 96 426 L114 426 C122 395 123 372 118 355 Z"
                    fill={fill('legs')}
                    stroke={stroke('legs')}
                    strokeWidth={strokeW('legs')}
                    strokeLinejoin="round"
                  />
                  <path
                    d="M164 355 C173 372 172 395 164 426 L146 426 C138 395 137 372 142 355 Z"
                    fill={fill('legs')}
                    stroke={stroke('legs')}
                    strokeWidth={strokeW('legs')}
                    strokeLinejoin="round"
                  />
                  {/* Calf heart-split line + Achilles */}
                  <path d="M107 358 Q106 382 105 424 M153 358 Q154 382 155 424" fill="none" stroke="#0B1F19" strokeOpacity="0.36" strokeWidth="1.1" pointerEvents="none" />
                </g>
              </>
            )}
          </motion.svg>
        </AnimatePresence>
      </div>

      {/* Quick Thumb-Friendly Muscle Pills */}
      <div className="flex flex-wrap gap-1.5">
        {MUSCLE_GROUPS.map((m) => {
          const rec = recovery[m.id];
          const active = selectedId === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setSelectedId(m.id);
                if (m.view === 'front') setView('front');
                if (m.view === 'back') setView('back');
              }}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1.5 border transition-all ${
                active
                  ? 'bg-white text-[#0B1F19] border-white'
                  : 'bg-[#133329] text-[#CBECE0] border-[#235445]'
              }`}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: STATUS_FILL[rec?.status || 'fresh'] }} />
              {m.label}
              <span className="opacity-75 tabular-nums">{rec?.recoveryPct ?? 100}%</span>
            </button>
          );
        })}
      </div>

      {/* Selected Muscle Detail Drawer */}
      <AnimatePresence mode="wait">
        <motion.div
          key={selectedId}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.16 }}
          className="rounded-2xl bg-[#133329] border border-[#235445] p-3.5 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h4 className="font-display font-bold text-base text-white">{selectedMeta.label}</h4>
              <span
                className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                style={{ backgroundColor: statusStyle.bg, color: statusStyle.fg }}
              >
                {statusStyle.label}
              </span>
            </div>
            <span className="font-display font-bold text-sm text-[#7CE0B9] tabular-nums">
              {selectedRec.recoveryPct}%
            </span>
          </div>

          <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${selectedRec.recoveryPct}%` }}
              transition={{ type: 'spring', stiffness: 260, damping: 28 }}
              className="h-full rounded-full"
              style={{ backgroundColor: STATUS_FILL[selectedRec.status] }}
            />
          </div>

          <div className="grid grid-cols-1 gap-1.5">
            {selectedMeta.recommendedExercises.map((ex) => (
              <div
                key={ex.name}
                className="flex items-center justify-between text-xs bg-[#0E271F] rounded-xl px-3 py-1.5"
              >
                <span className="font-semibold text-[#E8F5EF]">{ex.name}</span>
                <span className="text-[11px] font-bold text-[#7CE0B9]">{ex.sets}</span>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onTrainMuscle(selectedMeta.defaultTemplateId, selectedMeta.label)}
            className="w-full py-2.5 px-3 rounded-xl bg-[#7CE0B9] text-[#0B1F19] text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
          >
            Start {selectedMeta.label} Session <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
