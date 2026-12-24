'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  HeartPulse,
  Timer,
  CheckSquare,
  BookOpen,
  Bell,
  CalendarClock,
  Calendar,
  BarChart3,
  StickyNote,
  Gamepad2,
  Check,
  ChevronRight,
} from 'lucide-react';
import { BottomNav } from '@/components/BottomNav';
import { useKoraGsapEntrance } from '@/components/KoraGsapMotion';
import { db, toLocalDateStr, type DBHabit } from '@/lib/db';
import { computeLevelFromXp, ensureKoraProfile, formatLitres, formatTime12h, getTodayHealthLog } from '@/lib/koraStore';
import { subscribeDataUpdated } from '@/lib/dataEvents';
import { appNavigate } from '@/lib/utils';

interface LifeStats {
  waterMl: number;
  steps: number;
  healthScore: number;
  focusMin: number;
  defaultFocusMin: number;
  tasksDone: number;
  tasksTotal: number;
  moodCountToday: number;
  journalCount: number;
  notesCount: number;
  alarmsCount: number;
  nextAlarmLabel: string;
  habits: DBHabit[];
  routineCount: number;
  level: number;
  xpToNext: number;
}

export default function LifeHubPage() {
  const [gender, setGender] = useState<string | undefined>(undefined);
  const [cycleEnabled, setCycleEnabled] = useState(false);
  const [isRestDay, setIsRestDay] = useState(false);
  const [stats, setStats] = useState<LifeStats>({
    waterMl: 0,
    steps: 0,
    healthScore: 0,
    focusMin: 0,
    defaultFocusMin: 25,
    tasksDone: 0,
    tasksTotal: 0,
    moodCountToday: 0,
    journalCount: 0,
    notesCount: 0,
    alarmsCount: 0,
    nextAlarmLabel: 'None',
    habits: [],
    routineCount: 0,
    level: 1,
    xpToNext: 100,
  });

  const scopeRef = useKoraGsapEntrance([gender || '']);

  const load = useCallback(async () => {
    const today = toLocalDateStr(new Date());
    const [p, h, tasks, focus, moods, journals, notes, alarms, habits, routines, workouts] = await Promise.all([
      ensureKoraProfile(),
      getTodayHealthLog(today),
      db.tasks.toArray().catch(() => []),
      db.focusSessions.toArray().catch(() => []),
      db.moodEntries.where('date').equals(today).toArray().catch(() => []),
      db.journalEntries.count().catch(() => 0),
      db.memories.count().catch(() => 0),
      db.reminders.toArray().catch(() => []),
      db.habits.toArray().catch(() => []),
      db.routineItems.toArray().catch(() => []),
      db.workouts.where('date').equals(today).toArray().catch(() => []),
    ]);

    const wGoal = p.waterGoalMl || 2500;
    const stGoal = p.stepGoal || 8000;
    const slGoal = p.sleepGoalHours || 8;
    const moveMins = workouts.reduce((s, w) => s + w.durationMin, 0);
    const waterPct = Math.min(100, Math.round(((h.waterMl || 0) / Math.max(1, wGoal)) * 100));
    const stepPct = Math.min(100, Math.round(((h.steps || 0) / Math.max(1, stGoal)) * 100));
    const sleepPct = Math.min(100, Math.round(((h.sleepHours || 0) / Math.max(1, slGoal)) * 100));
    const movePct = Math.min(100, Math.round((moveMins / 30) * 100));
    const healthScore = Math.round((waterPct + stepPct + sleepPct + movePct) / 4);

    const activeAlarms = alarms.filter((a) => a.enabled !== false);
    const sortedAlarms = [...activeAlarms].sort((a, b) => (a.timeHHMM || '99:99').localeCompare(b.timeHHMM || '99:99'));
    const nextAlarmLabel = sortedAlarms[0]?.timeHHMM ? formatTime12h(sortedAlarms[0].timeHHMM) : 'None';

    const focusToday = focus
      .filter((f) => f.mode === 'focus' && f.completedAt.startsWith(today))
      .reduce((s, f) => s + f.durationMin, 0);

    const lvl = computeLevelFromXp(p.xp || 0);

    setGender(p.gender);
    setCycleEnabled(Boolean(p.periodTrackerEnabled));
    setIsRestDay((p.restDays || []).includes(new Date().getDay()));
    setStats({
      waterMl: h.waterMl || 0,
      steps: h.steps || 0,
      healthScore,
      focusMin: focusToday,
      defaultFocusMin: p.defaultFocusMin || 25,
      tasksDone: tasks.filter((t) => t.completed).length,
      tasksTotal: tasks.length,
      moodCountToday: moods.length,
      journalCount: journals,
      notesCount: notes,
      alarmsCount: activeAlarms.length,
      nextAlarmLabel,
      habits: habits.slice(0, 4),
      routineCount: routines.length,
      level: lvl.level,
      xpToNext: Math.max(0, lvl.nextLevelXp - lvl.currentLevelXp),
    });
  }, []);

  useEffect(() => {
    load();
    return subscribeDataUpdated(() => load());
  }, [load]);

  const last7 = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return { iso: toLocalDateStr(d), day: d.toLocaleDateString(undefined, { weekday: 'narrow' }) };
  });

  // ALL features are ALWAYS visible — nothing is hidden by onboarding choices.
  const tiles = [
    {
      title: 'Health & Meds',
      sub: `${formatLitres(stats.waterMl)} • ${stats.steps.toLocaleString()} steps`,
      href: '/life/health/',
      bg: '#EEF7F5',
      border: '#C7E3DB',
      accent: '#1D7A5F',
      icon: HeartPulse,
    },
    {
      title: 'Focus Timer',
      sub: `${stats.focusMin}m today • ${stats.defaultFocusMin}m default`,
      href: '/life/focus/',
      bg: '#FDF3EC',
      border: '#ECCEB9',
      accent: '#B56338',
      icon: Timer,
    },
    {
      title: 'Tasks & Habits',
      sub: stats.tasksTotal > 0 ? `${stats.tasksDone}/${stats.tasksTotal} done • ${stats.habits.length} habits` : 'To-do & 28-day grid',
      href: '/life/tasks/',
      bg: '#F1F6FB',
      border: '#D0DFEB',
      accent: '#3B628A',
      icon: CheckSquare,
    },
    {
      title: 'Day Planner',
      sub: stats.routineCount > 0 ? `${stats.routineCount} routine items` : 'Schedule & routine',
      href: '/life/planner/',
      bg: '#FBF5EC',
      border: '#E7D8C2',
      accent: '#9B6532',
      icon: CalendarClock,
    },
    {
      title: 'Daily Journal',
      sub: stats.journalCount > 0 ? `${stats.journalCount} entries • ${stats.moodCountToday} moods` : 'Mood, breathe & write',
      href: '/life/mind/',
      bg: '#F5F2FA',
      border: '#DCD2EB',
      accent: '#6B518A',
      icon: BookOpen,
    },
    {
      title: 'Notes & Memory',
      sub: stats.notesCount > 0 ? `${stats.notesCount} saved notes` : 'Private quick notes',
      href: '/life/notes/',
      bg: '#F4F1FA',
      border: '#DCD4EB',
      accent: '#5B4A8A',
      icon: StickyNote,
    },
    {
      title: 'Games & Grow',
      sub: `Lv ${stats.level} • ${stats.xpToNext} XP to next`,
      href: '/play/',
      bg: '#FFF4E5',
      border: '#ECCEA3',
      accent: '#A9621C',
      icon: Gamepad2,
    },
    {
      title: 'Alarms',
      sub: stats.alarmsCount > 0 ? `${stats.alarmsCount} on • Next ${stats.nextAlarmLabel}` : 'Set exact alarms',
      href: '/life/reminders/',
      bg: '#E8F5F7',
      border: '#C6E2E7',
      accent: '#1E7585',
      icon: Bell,
    },
    ...(gender === 'female' && cycleEnabled
      ? [
          {
            title: 'Cycle',
            sub: 'Phase & dates',
            href: '/life/cycle/',
            bg: '#FCF1F4',
            border: '#EBD0D8',
            accent: '#A84D64',
            icon: Calendar,
          },
        ]
      : []),
    {
      title: 'Weekly Review',
      sub: '7-day stats & PDF',
      href: '/life/review/',
      bg: '#FCF6EB',
      border: '#E8D7B8',
      accent: '#9E6E2B',
      icon: BarChart3,
    },
  ];

  return (
    <div ref={scopeRef} className="min-h-screen bg-[#FAF6F1] text-[#3F2C21] pb-28">
      <header className="px-5 pt-6 pb-3 flex items-center justify-between safe-pt" data-gsap="hero">
        <div>
          <h1 className="font-display font-bold text-2xl">Life</h1>
          <p className="text-xs text-[#8A6D57]">
            {isRestDay ? 'Planned rest day — take it easy' : 'All your tools in one calm hub'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => appNavigate('/life/reminders/')}
          className="w-10 h-10 rounded-2xl bg-[#E8F5F7] border border-[#C6E2E7] text-[#1E7585] flex items-center justify-center active:scale-95"
          aria-label="Alarms"
        >
          <Bell className="w-4 h-4" />
        </button>
      </header>

      <main className="px-4 space-y-3.5">
        {/* Compact Live Today Strip */}
        <section
          data-gsap="card"
          className="bg-white border border-[#E5D8C9] rounded-3xl p-3.5 grid grid-cols-3 divide-x divide-[#F0E6DA] text-center"
        >
          <div className="px-2">
            <p className="font-display font-bold text-lg text-[#1D7A5F] leading-none">{stats.healthScore}%</p>
            <p className="text-[10px] font-semibold text-[#6F5C4D] mt-1">Health Score</p>
          </div>
          <div className="px-2">
            <p className="font-display font-bold text-lg text-[#3B628A] leading-none">
              {stats.tasksDone}/{stats.tasksTotal}
            </p>
            <p className="text-[10px] font-semibold text-[#6F5C4D] mt-1">Tasks Done</p>
          </div>
          <div className="px-2">
            <p className="font-display font-bold text-lg text-[#B56338] leading-none">{stats.focusMin}m</p>
            <p className="text-[10px] font-semibold text-[#6F5C4D] mt-1">Focus Today</p>
          </div>
        </section>

        {/* Complete 2-Column Tool Grid */}
        <div className="grid grid-cols-2 gap-3">
          {tiles.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.title}
                data-gsap="card"
                type="button"
                onClick={() => appNavigate(t.href)}
                className="rounded-3xl p-4 border text-left space-y-3 active:scale-[0.97] transition-transform"
                style={{ backgroundColor: t.bg, borderColor: t.border }}
              >
                <div
                  className="w-10 h-10 rounded-2xl bg-white flex items-center justify-center border"
                  style={{ borderColor: t.border, color: t.accent }}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-display font-bold text-sm leading-tight" style={{ color: t.accent }}>
                    {t.title}
                  </p>
                  <p className="text-[11px] text-[#5C534C] mt-0.5 truncate">{t.sub}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* 7-Day Habit Grid Preview */}
        <section data-gsap="card" className="bg-white border border-[#E5D8C9] rounded-3xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#3F2C21]">This Week&apos;s Habits</h2>
            <button
              type="button"
              onClick={() => appNavigate('/life/tasks/')}
              className="text-[11px] font-bold text-[#7A543B] flex items-center gap-0.5"
            >
              Full grid <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {stats.habits.length === 0 ? (
            <p className="text-xs text-[#8A6D57]">
              No habits yet. Add daily habits inside Tasks &amp; Habits to track your streak grid.
            </p>
          ) : (
            <div className="space-y-2">
              <div className="grid grid-cols-10 gap-1 items-center text-[9px] font-bold text-[#8A6D57]">
                <div className="col-span-3" />
                {last7.map((d) => (
                  <div key={d.iso} className="text-center">{d.day}</div>
                ))}
              </div>
              {stats.habits.map((habit) => (
                <div key={habit.id} className="grid grid-cols-10 gap-1 items-center">
                  <span className="col-span-3 text-[11px] font-semibold text-[#3F2C21] truncate pr-1">
                    {habit.name}
                  </span>
                  {last7.map((d) => {
                    const done = habit.completedDates?.includes(d.iso);
                    return (
                      <div
                        key={d.iso}
                        className="h-5 rounded-md border flex items-center justify-center"
                        style={{
                          backgroundColor: done ? '#7A543B' : '#FAF6F1',
                          borderColor: done ? '#7A543B' : '#E5D8C9',
                        }}
                      >
                        {done && <Check className="w-2.5 h-2.5 text-white" />}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
      <BottomNav />
    </div>
  );
}
