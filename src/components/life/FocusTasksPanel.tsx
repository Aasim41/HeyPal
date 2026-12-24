'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Plus,
  Check,
  Trash2,
  Flame,
  TrendingUp,
  Flag,
  Clock,
  Sparkles,
  Link2,
} from 'lucide-react';
import { CircularProgress } from '@/components/CircularProgress';
import { useKoraFocus } from '@/components/KoraFocusProvider';
import {
  db,
  generateId,
  nowISO,
  todayISO,
  toLocalDateStr,
  type DBFocusSession,
  type DBHabit,
  type DBKoraProfile,
} from '@/lib/db';
import { awardXp, ensureKoraProfile, formatTime12h } from '@/lib/koraStore';
import { scheduleHabitNotifications } from '@/lib/koraNotifications';
import { emitDataUpdated, subscribeDataUpdated } from '@/lib/dataEvents';
import {
  computeAdaptiveSnapshot,
  getHabitColor,
  HABIT_PALETTE,
  suggestHabitReminderTime,
  type AdaptiveSnapshot,
} from '@/lib/adaptiveEngine';
import toast from 'react-hot-toast';

export function FocusPanel({ initialMinutes }: { initialMinutes?: number }) {
  const [profile, setProfile] = useState<DBKoraProfile | null>(null);
  const [sessions, setSessions] = useState<DBFocusSession[]>([]);
  const [focusStreak, setFocusStreak] = useState(0);
  const [weekFocusMin, setWeekFocusMin] = useState(0);
  const {
    durationMin,
    secondsLeft,
    running,
    mode,
    subject,
    screenAwake,
    setSubject,
    setPreset,
    toggleRun,
    reset,
  } = useKoraFocus();

  const load = useCallback(async () => {
    const [p, s] = await Promise.all([
      ensureKoraProfile(),
      db.focusSessions.orderBy('completedAt').reverse().limit(100).toArray().catch(() => []),
    ]);
    const focusOnly = s.filter((x) => x.mode === 'focus');
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 6);
    const cutoffISO = toLocalDateStr(cutoff);
    const weekMins = focusOnly
      .filter((x) => toLocalDateStr(new Date(x.completedAt)) >= cutoffISO)
      .reduce((acc, x) => acc + x.durationMin, 0);

    const activeDays = new Set(focusOnly.map((x) => toLocalDateStr(new Date(x.completedAt))));
    let streak = 0;
    const cursor = new Date();
    if (!activeDays.has(toLocalDateStr(cursor))) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (activeDays.has(toLocalDateStr(cursor))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    setProfile(p);
    setSessions(s.slice(0, 8));
    setWeekFocusMin(weekMins);
    setFocusStreak(streak);
  }, []);

  useEffect(() => {
    load();
    const hasPersisted = typeof window !== 'undefined' && !!localStorage.getItem('kora_focus_state');
    if (initialMinutes && initialMinutes >= 5 && !running && !hasPersisted) {
      setPreset(initialMinutes, 'focus');
    }
    const id = window.setInterval(load, 10000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const pct = Math.max(0, Math.min(100, (1 - secondsLeft / Math.max(1, durationMin * 60)) * 100));

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#EAD5C8] rounded-3xl p-6 flex flex-col items-center text-center space-y-5" data-gsap="card">
        <span className="text-xs font-bold uppercase tracking-wider text-[#9B5E3F]">
          {mode === 'focus' ? 'Focus Time' : 'Short Break'}
        </span>

        <CircularProgress
          value={pct}
          size={210}
          strokeWidth={12}
          color={mode === 'focus' ? '#9B5E3F' : '#4F6F58'}
          trackColor="#F1E4DB"
        >
          <p className="font-display font-bold text-4xl tracking-tight text-[#3F2C21] tabular-nums">
            {mm}:{ss}
          </p>
          <p className="text-xs text-[#8C6A5B] mt-1 font-medium">
            {running
              ? screenAwake
                ? 'Screen stays awake while focusing'
                : 'Runs even while you switch tabs'
              : 'Ready when you are'}
          </p>
        </CircularProgress>

        <input
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="What are you working on?"
          className="w-full rounded-xl bg-[#FBF4EF] border border-[#E5CEC0] px-4 py-2.5 text-sm text-center text-[#3F2C21] outline-none"
        />

        <div className="flex gap-1.5 flex-wrap justify-center">
          {[
            { label: '15 min', m: 15, md: 'focus' as const },
            { label: '25 min', m: 25, md: 'focus' as const },
            { label: '50 min', m: 50, md: 'focus' as const },
            { label: '5m break', m: 5, md: 'break' as const },
            { label: '10m break', m: 10, md: 'break' as const },
          ].map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => setPreset(p.m, p.md)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
                durationMin === p.m && mode === p.md
                  ? 'bg-[#9B5E3F] text-white border-[#9B5E3F]'
                  : 'bg-[#FBF4EF] text-[#7A543B] border-[#E5CEC0]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={toggleRun}
            className="px-8 py-3 rounded-2xl bg-[#9B5E3F] text-white font-bold text-sm flex items-center gap-2 active:scale-95 transition-transform"
          >
            {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {running ? 'Pause' : 'Start'}
          </button>
          <button
            type="button"
            onClick={reset}
            className="p-3 rounded-2xl bg-[#FBF4EF] border border-[#E5CEC0] text-[#7A543B] active:scale-95"
            aria-label="Reset timer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
        <p className="text-[11px] text-[#8C6A5B]">
          Tip: Enable Do Not Disturb on your phone for deeper focus.
        </p>
      </div>

      <div className="bg-white border border-[#EAD5C8] rounded-3xl p-4 space-y-2.5" data-gsap="card">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#3F2C21]">Recent Sessions</h3>
          <span className="text-[11px] text-[#9B5E3F] font-bold">
            {focusStreak}d streak • {weekFocusMin}m this week
          </span>
        </div>
        {sessions.length === 0 ? (
          <p className="text-xs text-[#8C6A5B]">Your completed focus sessions will show here.</p>
        ) : (
          sessions.map((s) => (
            <div key={s.id} className="flex items-center justify-between text-xs py-1.5 border-b border-[#F2E7DF] last:border-0">
              <span className="text-[#3F2C21] font-medium">{s.subject}</span>
              <span className="text-[#8C6A5B]">{s.durationMin} min • {s.mode}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

type HabitsTab = 'overview' | 'trends' | 'links';

/**
 * Pure Habits experience inspired by the uploaded reference screenshots,
 * tailored strictly to HeyPal's warm cream & flat coffee/sage palette:
 * - Weekly day-ring strip + colored dots
 * - Multi-week dot/square heatmap grid card per habit with per-habit staggered reminders
 * - Trends tab: Completion Rate, Goal Met, Strength % SVG line chart, Adaptive Insights
 * - Links tab: Interactive circular "Done Together" habit chord network graph
 */
export function TasksHabitsPanel() {
  const [tab, setTab] = useState<HabitsTab>('overview');
  const [habits, setHabits] = useState<DBHabit[]>([]);
  const [adaptive, setAdaptive] = useState<AdaptiveSnapshot | null>(null);
  const [selectedDay, setSelectedDay] = useState(todayISO());
  const [newHabit, setNewHabit] = useState('');
  const [newHabitTime, setNewHabitTime] = useState('');
  const [isolatedHabitId, setIsolatedHabitId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [h, snap] = await Promise.all([
      db.habits.orderBy('created_at').toArray().catch(() => []),
      computeAdaptiveSnapshot(),
    ]);
    setHabits(h);
    setAdaptive(snap);
  }, []);

  useEffect(() => {
    load();
    return subscribeDataUpdated((kind) => {
      if (kind === 'all' || kind === 'habits' || kind === 'health' || kind === 'mood') load();
    });
  }, [load]);

  const addHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newHabit.trim();
    if (!trimmed) return;
    const usedTimes = habits.map((h) => h.reminderTime || '').filter(Boolean);
    const chosenTime = newHabitTime || suggestHabitReminderTime(trimmed, usedTimes);
    const nextColor = HABIT_PALETTE[habits.length % HABIT_PALETTE.length];

    await db.habits.put({
      id: generateId(),
      name: trimmed,
      icon: 'flame',
      color: nextColor,
      streak: 0,
      bestStreak: 0,
      completedDates: [],
      reminderTime: chosenTime,
      created_at: nowISO(),
    });
    setNewHabit('');
    setNewHabitTime('');
    await scheduleHabitNotifications();
    emitDataUpdated('habits');
    toast.success(`Habit added • reminds daily at ${formatTime12h(chosenTime)}`);
    load();
  };

  const toggleHabitOnDay = async (h: DBHabit, iso: string) => {
    const done = h.completedDates?.includes(iso);
    const nextDates = done
      ? h.completedDates.filter((d) => d !== iso)
      : [...(h.completedDates || []), iso];

    // Recompute streak cleanly from sorted unique completion dates ending today
    const dateSet = new Set(nextDates);
    let streak = 0;
    const cur = new Date();
    if (!dateSet.has(toLocalDateStr(cur))) cur.setDate(cur.getDate() - 1);
    while (dateSet.has(toLocalDateStr(cur))) {
      streak += 1;
      cur.setDate(cur.getDate() - 1);
    }

    await db.habits.update(h.id, {
      completedDates: nextDates,
      lastDoneDate: done ? h.lastDoneDate : iso,
      streak,
      bestStreak: Math.max(h.bestStreak || 0, streak),
    });
    if (!done) {
      await awardXp(12, 2);
      toast.success(`Checked off: ${h.name}`);
    }
    await scheduleHabitNotifications();
    emitDataUpdated('habits');
    load();
  };

  // Build Mon-Sun current week day-ring data
  const weekDays = useMemo(() => {
    const now = new Date();
    const list: Array<{ iso: string; dayShort: string; num: number; pct: number; colors: string[] }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const iso = toLocalDateStr(d);
      const doneColors: string[] = [];
      habits.forEach((h, idx) => {
        if (h.completedDates?.includes(iso)) doneColors.push(getHabitColor(h, idx));
      });
      const pct = habits.length > 0 ? Math.round((doneColors.length / habits.length) * 100) : 0;
      list.push({
        iso,
        dayShort: d.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 3),
        num: d.getDate(),
        pct,
        colors: doneColors.slice(0, 4),
      });
    }
    return list;
  }, [habits]);

  // 16 weeks x 7 days (112 days) heatmap matrix
  const heatmapWeeks = useMemo(() => {
    const weeks = 16;
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const totalCols: string[][] = [];
    for (let w = weeks - 1; w >= 0; w--) {
      const col: string[] = [];
      for (let row = 6; row >= 0; row--) {
        const d = new Date(now);
        d.setDate(now.getDate() - (w * 7 + row));
        col.push(toLocalDateStr(d));
      }
      totalCols.push(col);
    }
    return totalCols;
  }, []);

  // SVG path for Strength % trend chart (Image 1 reference)
  const strengthChart = useMemo(() => {
    const pts = adaptive?.weeklySeries || [0, 0, 0, 0];
    const w = 300;
    const h = 112;
    const padX = 6;
    const padY = 10;
    const coords = pts.map((v, i) => ({
      x: padX + (i / Math.max(1, pts.length - 1)) * (w - padX * 2),
      y: h - padY - (Math.max(0, Math.min(100, v)) / 100) * (h - padY * 2),
    }));
    const lineD = coords.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const areaD = `${lineD} L ${coords[coords.length - 1].x.toFixed(1)} ${h} L ${coords[0].x.toFixed(1)} ${h} Z`;
    return { w, h, lineD, areaD };
  }, [adaptive]);

  // Circular "Done Together" node coordinates (Image 2 reference)
  const linkGraph = useMemo(() => {
    const shown = habits.slice(0, 7);
    const cx = 140;
    const cy = 128;
    const radius = 88;
    const nodes = shown.map((h, i) => {
      const angle = (i / Math.max(1, shown.length)) * Math.PI * 2 - Math.PI / 2;
      return {
        habit: h,
        color: getHabitColor(h, i),
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * radius,
      };
    });
    const nodeMap = new Map(nodes.map((n) => [n.habit.id, n]));
    const links = (adaptive?.habitLinks || [])
      .filter((l) => nodeMap.has(l.aId) && nodeMap.has(l.bId))
      .map((l) => ({ ...l, a: nodeMap.get(l.aId)!, b: nodeMap.get(l.bId)! }));
    return { cx, cy, nodes, links };
  }, [habits, adaptive]);

  const activeLinkCaption = useMemo(() => {
    if (!adaptive?.habitLinks.length) return 'Check off habits on the same day to uncover patterns.';
    const match = isolatedHabitId
      ? adaptive.habitLinks.find((l) => l.aId === isolatedHabitId || l.bId === isolatedHabitId)
      : adaptive.habitLinks[0];
    if (!match) return 'No shared completions yet for this habit.';
    return `${match.aName} and ${match.bName} together ${match.pct}% of days`;
  }, [adaptive, isolatedHabitId]);

  const totalStreakSum = habits.reduce((s, h) => s + (h.streak || 0), 0);

  return (
    <div className="space-y-4">
      {/* Week Day-Ring Strip (inspired by Images 3 & 4) */}
      <div className="bg-white border border-[#E5D8C9] rounded-3xl p-4 space-y-3" data-gsap="card">
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold text-[#3F2C21]">This Week</p>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFF4E5] border border-[#ECCEA3] text-[11px] font-bold text-[#A9621C]">
            <Flame className="w-3 h-3" /> {totalStreakSum}
          </span>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {weekDays.map((d) => {
            const active = selectedDay === d.iso;
            return (
              <button
                key={d.iso}
                type="button"
                onClick={() => setSelectedDay(d.iso)}
                className="flex flex-col items-center gap-1.5"
              >
                <span className={`text-[10px] font-semibold ${active ? 'text-[#2A6B4F]' : 'text-[#8A6D57]'}`}>
                  {d.dayShort}
                </span>
                <CircularProgress
                  value={d.pct}
                  size={34}
                  strokeWidth={3.5}
                  color={active ? '#2A6B4F' : '#7A543B'}
                  trackColor="#EFE6DC"
                >
                  <span className={`text-[11px] font-bold ${active ? 'text-[#2A6B4F]' : 'text-[#3F2C21]'}`}>
                    {d.num}
                  </span>
                </CircularProgress>
                <div className="flex gap-0.5 h-1.5 items-center justify-center">
                  {d.colors.map((c, idx) => (
                    <span key={idx} className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: c }} />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Clean 3-Tab Pill Switcher */}
      <div className="grid grid-cols-3 gap-1.5 bg-[#EFE6DC] p-1 rounded-2xl" data-gsap="card">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'trends', label: 'Trends' },
            { id: 'links', label: 'Links' },
          ] as Array<{ id: HabitsTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className="py-2 rounded-xl text-xs font-bold transition-colors"
            style={{
              backgroundColor: tab === t.id ? '#FFFFFF' : 'transparent',
              color: tab === t.id ? '#2A6B4F' : '#7A6150',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW — Add Habit + Individual Heatmap Grid Cards */}
      {tab === 'overview' && (
        <div className="space-y-3">
          <form onSubmit={addHabit} className="bg-white border border-[#E5D8C9] rounded-3xl p-3.5 space-y-2.5" data-gsap="card">
            <div className="flex gap-2">
              <input
                value={newHabit}
                onChange={(e) => setNewHabit(e.target.value)}
                placeholder="New daily habit (e.g. Read 20 min)"
                className="flex-1 rounded-xl bg-[#FAF6F1] border border-[#E5D8C9] px-3 py-2.5 text-xs text-[#3F2C21] outline-none"
              />
              <button
                type="submit"
                className="px-4 rounded-xl bg-[#2A6B4F] text-white text-xs font-bold flex items-center gap-1 active:scale-95"
                aria-label="Add habit"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-[#7A6150] px-1">
              <span className="flex items-center gap-1 font-medium">
                <Clock className="w-3.5 h-3.5 text-[#2A6B4F]" /> Reminder time (auto-spaced if blank)
              </span>
              <input
                type="time"
                value={newHabitTime}
                onChange={(e) => setNewHabitTime(e.target.value)}
                className="rounded-lg bg-[#FAF6F1] border border-[#E5D8C9] px-2 py-1 text-[11px] font-bold text-[#3F2C21] outline-none"
              />
            </div>
          </form>

          {habits.length === 0 ? (
            <div className="bg-white border border-[#E5D8C9] rounded-3xl p-6 text-center text-xs text-[#8A6D57]">
              Add your first habit above. Each habit gets its own color heatmap and staggered daily reminder.
            </div>
          ) : (
            habits.map((h, idx) => {
              const color = getHabitColor(h, idx);
              const doneSelected = h.completedDates?.includes(selectedDay);
              const dateSet = new Set(h.completedDates || []);
              return (
                <div
                  key={h.id}
                  data-gsap="card"
                  className="bg-white border rounded-3xl p-4 space-y-3"
                  style={{ borderColor: '#E5D8C9' }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div
                        className="w-9 h-9 rounded-2xl flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${color}1A`, color }}
                      >
                        <Flame className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#3F2C21] truncate">{h.name}</p>
                        <p className="text-[11px] text-[#7A6150] truncate">
                          {h.streak}-day streak • Best {h.bestStreak}
                          {h.reminderTime ? ` • ${formatTime12h(h.reminderTime)}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleHabitOnDay(h, selectedDay)}
                        className="w-8 h-8 rounded-full border-2 flex items-center justify-center active:scale-95 transition-colors"
                        style={{
                          backgroundColor: doneSelected ? color : '#FFFFFF',
                          borderColor: color,
                          color: '#FFFFFF',
                        }}
                        aria-label={`Toggle ${h.name}`}
                      >
                        {doneSelected && <Check className="w-4 h-4" strokeWidth={2.8} />}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await db.habits.delete(h.id);
                          await scheduleHabitNotifications();
                          emitDataUpdated('habits');
                          load();
                        }}
                        className="p-1.5 text-[#A08A77] hover:text-[#B04141]"
                        aria-label="Delete habit"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* 16-week × 7-day heatmap matrix (flat solid squares, zero gradients) */}
                  <div className="flex gap-[3px] overflow-x-auto pb-0.5" aria-label={`${h.name} 16 week consistency`}>
                    {heatmapWeeks.map((weekCol, wIdx) => (
                      <div key={wIdx} className="flex flex-col gap-[3px] shrink-0">
                        {weekCol.map((iso) => {
                          const hit = dateSet.has(iso);
                          const isSelected = iso === selectedDay;
                          return (
                            <button
                              key={iso}
                              type="button"
                              onClick={() => toggleHabitOnDay(h, iso)}
                              title={iso}
                              className="w-[14px] h-[14px] rounded-[4px] transition-transform active:scale-90"
                              style={{
                                backgroundColor: hit ? color : '#F2EAE0',
                                outline: isSelected ? '1.5px solid #3F2C21' : 'none',
                              }}
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: TRENDS — KPI cards + Strength % SVG curve + Adaptive Insights (Image 1 reference) */}
      {tab === 'trends' && adaptive && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3" data-gsap="card">
            <div className="bg-white border border-[#E5D8C9] rounded-3xl p-4 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#E8F3EC] text-[#2A6B4F] flex items-center justify-center shrink-0">
                <TrendingUp className="w-4 h-4" />
              </div>
              <div>
                <p className="font-display font-bold text-xl text-[#3F2C21] leading-none">{adaptive.completionRatePct}%</p>
                <p className="text-[10px] text-[#7A6150] mt-1">Completion rate</p>
              </div>
            </div>
            <div className="bg-white border border-[#E5D8C9] rounded-3xl p-4 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#F1F6FB] text-[#3B628A] flex items-center justify-center shrink-0">
                <Flag className="w-4 h-4" />
              </div>
              <div>
                <p className="font-display font-bold text-xl text-[#3F2C21] leading-none">{adaptive.totalGoalsMet}</p>
                <p className="text-[10px] text-[#7A6150] mt-1">Goal met</p>
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#E5D8C9] rounded-3xl p-4 space-y-3" data-gsap="card">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-bold text-[#3F2C21]">Strength</p>
                <p className="text-[11px] text-[#7A6150]">Consistency over the last 16 weeks</p>
              </div>
              <span className="font-display font-bold text-2xl text-[#3B628A]">{adaptive.strengthPct}%</span>
            </div>
            <svg viewBox={`0 0 ${strengthChart.w} ${strengthChart.h}`} className="w-full h-28 overflow-visible">
              <path d={strengthChart.areaD} fill="#E6EFF8" />
              <path d={strengthChart.lineD} fill="none" stroke="#3B628A" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>

          <div className="bg-white border border-[#E5D8C9] rounded-3xl p-4 space-y-2.5" data-gsap="card">
            <h3 className="text-sm font-bold text-[#3F2C21] flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#A9621C]" /> Adaptive Insights
            </h3>
            {adaptive.insights.map((line, i) => (
              <div key={i} className="p-3 rounded-2xl bg-[#FAF6F1] border border-[#EDE3D8] text-xs font-medium text-[#3F2C21]">
                {line}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: LINKS — Interactive Circular "Done Together" Habit Graph (Image 2 reference) */}
      {tab === 'links' && (
        <div className="bg-white border border-[#E5D8C9] rounded-3xl p-4 space-y-3" data-gsap="card">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#8A6D57]">Done Together · 90 Days</p>
              <h3 className="text-sm font-bold text-[#3F2C21] flex items-center gap-1.5 mt-0.5">
                <Link2 className="w-4 h-4 text-[#2A6B4F]" /> Habit Connections
              </h3>
            </div>
            {isolatedHabitId && (
              <button
                type="button"
                onClick={() => setIsolatedHabitId(null)}
                className="text-[11px] font-bold text-[#2A6B4F] underline"
              >
                Show all
              </button>
            )}
          </div>

          {linkGraph.nodes.length < 2 ? (
            <p className="text-xs text-[#8A6D57] py-6 text-center">
              Add at least 2 habits and complete them on the same day to see which ones go together.
            </p>
          ) : (
            <svg viewBox="0 0 280 256" className="w-full max-w-[300px] mx-auto block">
              {linkGraph.links.map((l) => {
                const dim = isolatedHabitId && l.aId !== isolatedHabitId && l.bId !== isolatedHabitId;
                const d = `M ${l.a.x.toFixed(1)} ${l.a.y.toFixed(1)} Q ${linkGraph.cx} ${linkGraph.cy} ${l.b.x.toFixed(1)} ${l.b.y.toFixed(1)}`;
                return (
                  <path
                    key={`${l.aId}-${l.bId}`}
                    d={d}
                    fill="none"
                    stroke={l.a.color}
                    strokeOpacity={dim ? 0.12 : 0.65}
                    strokeWidth={Math.max(2, Math.min(8, l.pct / 14))}
                    strokeLinecap="round"
                  />
                );
              })}

              {linkGraph.nodes.map((n) => {
                const selected = isolatedHabitId === n.habit.id;
                const dim = isolatedHabitId && !selected && !linkGraph.links.some((l) => (l.aId === isolatedHabitId && l.bId === n.habit.id) || (l.bId === isolatedHabitId && l.aId === n.habit.id));
                const shortLabel = n.habit.name.length > 9 ? `${n.habit.name.slice(0, 8)}…` : n.habit.name;
                return (
                  <g
                    key={n.habit.id}
                    onClick={() => setIsolatedHabitId((prev) => (prev === n.habit.id ? null : n.habit.id))}
                    style={{ cursor: 'pointer', opacity: dim ? 0.35 : 1 }}
                  >
                    <circle cx={n.x} cy={n.y} r={selected ? 24 : 21} fill="#FFFFFF" stroke={n.color} strokeWidth={selected ? 3.5 : 2.5} />
                    <text x={n.x} y={n.y + 4} textAnchor="middle" fill={n.color} fontSize="12" fontWeight="700">
                      {n.habit.name.slice(0, 2).toUpperCase()}
                    </text>
                    <text x={n.x} y={n.y + 33} textAnchor="middle" fill="#3F2C21" fontSize="9.5" fontWeight="600">
                      {shortLabel}
                    </text>
                  </g>
                );
              })}
            </svg>
          )}

          <p className="text-center text-xs font-medium text-[#5C4434]">
            {activeLinkCaption}
          </p>
        </div>
      )}
    </div>
  );
}
