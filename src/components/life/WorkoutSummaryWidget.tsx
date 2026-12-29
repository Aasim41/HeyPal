'use client';

import React, { useEffect, useState } from 'react';
import { Dumbbell, Flame, ChevronRight } from 'lucide-react';
import { CircularProgress } from '@/components/CircularProgress';
import { db, todayISO, type DBWorkout } from '@/lib/db';
import { ensureKoraProfile } from '@/lib/koraStore';
import { subscribeDataUpdated } from '@/lib/dataEvents';
import { computeWeeklyWorkoutStats, type WeeklyWorkoutStats } from '@/lib/workoutStats';
import { appNavigate } from '@/lib/utils';

/**
 * Compact animated Workout widget shown on Life Hub ONLY when the user opts into workouts.
 */
export function WorkoutSummaryWidget() {
  const [visible, setVisible] = useState(false);
  const [stats, setStats] = useState<WeeklyWorkoutStats | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const p = await ensureKoraProfile();
      if (!alive) return;
      if (!p.workoutsEnabled) {
        setVisible(false);
        return;
      }
      const list = await db.workouts.toArray().catch(() => [] as DBWorkout[]);
      if (!alive) return;
      setVisible(true);
      setStats(computeWeeklyWorkoutStats(list, p.workoutDaysPerWeek || 4, todayISO()));
    };
    load();
    const unsub = subscribeDataUpdated((kind) => {
      if (kind === 'health' || kind === 'all') load();
    });
    return () => {
      alive = false;
      unsub();
    };
  }, []);

  if (!visible || !stats) return null;

  return (
    <button
      type="button"
      data-gsap="card"
      onClick={() => appNavigate('/life/workout/')}
      className="w-full bg-[#154C3D] text-white rounded-3xl p-4 flex items-center justify-between gap-3 text-left active:scale-[0.99] transition-transform"
    >
      <div className="flex items-center gap-3 min-w-0">
        <CircularProgress
          value={stats.pct}
          size={52}
          strokeWidth={5}
          color="#7CE0B9"
          trackColor="rgba(255,255,255,0.18)"
        >
          <Dumbbell className="w-4 h-4 text-[#7CE0B9]" />
        </CircularProgress>
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#A9DAC9]">
            Workout · {stats.streakDays}d streak
          </p>
          <p className="font-display font-bold text-base leading-tight">
            {stats.doneDays}/{stats.targetDays} days this week
          </p>
          <p className="text-[11px] text-[#C6E8DC] flex items-center gap-1 mt-0.5">
            <Flame className="w-3 h-3 text-[#F5C19E]" />
            {stats.todayMin > 0
              ? `Today: ${stats.todayMin}m · ${stats.todayCalories} kcal`
              : `${stats.totalMin}m total this week`}
          </p>
        </div>
      </div>
      <ChevronRight className="w-4 h-4 text-[#A9DAC9] shrink-0" />
    </button>
  );
}
