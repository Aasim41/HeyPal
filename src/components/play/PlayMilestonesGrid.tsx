'use client';

import React from 'react';
import {
  Award,
  Lock,
  Target,
  Brain,
  Trophy,
  Droplets,
  Footprints,
  Moon,
  Dumbbell,
  Check,
  Wallet,
  BookOpen,
  Smile,
  Flame,
  Heart,
} from 'lucide-react';
import { KORA_BADGES, type KoraBadge } from '@/lib/koraStore';

const BADGE_ICON: Record<KoraBadge['iconKey'], typeof Award> = {
  droplets: Droplets,
  footprints: Footprints,
  moon: Moon,
  dumbbell: Dumbbell,
  target: Target,
  check: Check,
  wallet: Wallet,
  book: BookOpen,
  smile: Smile,
  brain: Brain,
  trophy: Trophy,
  flame: Flame,
  award: Award,
  heart: Heart,
};

interface PlayMilestonesGridProps {
  unlockedBadges?: string[];
}

export const PlayMilestonesGrid = React.memo(function PlayMilestonesGrid({
  unlockedBadges = [],
}: PlayMilestonesGridProps) {
  return (
    <div className="grid grid-cols-2 gap-2.5" data-gsap="card">
      {KORA_BADGES.map((b) => {
        const unlocked = unlockedBadges.includes(b.id);
        const Icon = BADGE_ICON[b.iconKey];
        return (
          <div
            key={b.id}
            className={`p-3.5 rounded-2xl border ${
              unlocked ? 'bg-white border-[#355C45]' : 'bg-[#EFEAE4] border-[#E2D8CE] opacity-70'
            }`}
          >
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center mb-2 ${
                unlocked ? 'bg-[#EAF0EC] text-[#355C45]' : 'bg-white text-[#8C7365]'
              }`}
            >
              {unlocked ? <Icon className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            </div>
            <p className="text-xs font-bold text-[#2B1D16]">{b.name}</p>
            <p className="text-[11px] text-[#6F584A] mt-0.5 leading-snug">{b.desc}</p>
          </div>
        );
      })}
    </div>
  );
});
