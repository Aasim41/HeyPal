'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Play, Pause, RotateCcw, Plus, Check, Trash2, Flame, Bell } from 'lucide-react';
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
  type DBReminder,
  type DBTask,
  type KoraTaskCategory,
  type KoraTaskPriority,
} from '@/lib/db';
import { awardXp, ensureKoraProfile } from '@/lib/koraStore';
import { makeNumericId, scheduleAlarmWithResult } from '@/lib/koraNotifications';
import { subscribeDataUpdated } from '@/lib/dataEvents';
import { executeVoiceQuickAdd } from '@/lib/voiceQuickAdd';
import { VoiceMicButton } from '@/components/VoiceMicButton';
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
    // Refresh session history when a timer finishes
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

export function TasksHabitsPanel() {
  const [tasks, setTasks] = useState<DBTask[]>([]);
  const [habits, setHabits] = useState<DBHabit[]>([]);
  const [reminders, setReminders] = useState<DBReminder[]>([]);
  const [newTask, setNewTask] = useState('');
  const [priority, setPriority] = useState<KoraTaskPriority>('medium');
  const [category, setCategory] = useState<KoraTaskCategory>('personal');
  const [newHabit, setNewHabit] = useState('');
  const [newRem, setNewRem] = useState('');

  const load = useCallback(async () => {
    const [t, h, r] = await Promise.all([
      db.tasks.orderBy('created_at').reverse().toArray().catch(() => []),
      db.habits.orderBy('created_at').toArray().catch(() => []),
      db.reminders.orderBy('created_at').reverse().toArray().catch(() => []),
    ]);
    setTasks(t);
    setHabits(h);
    setReminders(r);
  }, []);

  useEffect(() => {
    load();
    return subscribeDataUpdated((kind) => {
      if (kind === 'all' || kind === 'tasks' || kind === 'habits' || kind === 'reminders') load();
    });
  }, [load]);

  const doneCount = tasks.filter((t) => t.completed).length;
  const donePct = tasks.length > 0 ? Math.round((doneCount / tasks.length) * 100) : 0;

  const addTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTask.trim()) return;
    await db.tasks.put({ id: generateId(), title: newTask.trim(), priority, category, completed: false, created_at: nowISO() });
    setNewTask('');
    load();
  };

  const toggleTask = async (t: DBTask) => {
    const nextDone = !t.completed;
    await db.tasks.update(t.id, { completed: nextDone });
    if (nextDone) {
      const p = await ensureKoraProfile();
      await awardXp(10, 2, { totalTasksDone: (p.totalTasksDone || 0) + 1 });
      toast.success('Task completed');
    }
    load();
  };

  const addHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHabit.trim()) return;
    await db.habits.put({ id: generateId(), name: newHabit.trim(), icon: 'check', color: '#3B4958', streak: 0, bestStreak: 0, completedDates: [], created_at: nowISO() });
    setNewHabit('');
    load();
  };

  const toggleHabitToday = async (h: DBHabit) => {
    const today = todayISO();
    const doneToday = h.completedDates?.includes(today);
    let nextDates = [...(h.completedDates || [])];
    let nextStreak = h.streak;
    if (doneToday) {
      nextDates = nextDates.filter((d) => d !== today);
      nextStreak = Math.max(0, nextStreak - 1);
    } else {
      nextDates.push(today);
      nextStreak += 1;
      await awardXp(12, 2);
      toast.success(`Checked off: ${h.name}`);
    }
    await db.habits.update(h.id, { completedDates: nextDates, lastDoneDate: doneToday ? h.lastDoneDate : today, streak: nextStreak, bestStreak: Math.max(h.bestStreak, nextStreak) });
    load();
  };

  const addReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRem.trim()) return;
    const target = new Date(Date.now() + 60 * 60 * 1000);
    const timeHHMM = `${String(target.getHours()).padStart(2, '0')}:${String(target.getMinutes()).padStart(2, '0')}`;
    const dateISO = toLocalDateStr(target);
    const rem: DBReminder = {
      id: generateId(),
      title: newRem.trim(),
      timeHHMM,
      dateISO,
      remindAt: target.toISOString(),
      repeat: 'none',
      advanceMinutes: 0,
      enabled: true,
      notifId: makeNumericId(),
      completed: false,
      created_at: nowISO(),
    };
    await db.reminders.put(rem);
    const res = await scheduleAlarmWithResult(rem);
    setNewRem('');
    if (!res.scheduled && res.reason === 'permission_denied') {
      toast.error('Allow notifications in phone settings to ring.');
    } else {
      toast.success(`Alarm set for ${timeHHMM}`);
    }
    load();
  };

  const priColor = {
    high: 'text-[#8B3A3A] bg-[#F7E6E6] border-[#E7C2C2]',
    medium: 'text-[#7D5625] bg-[#F6EDE0] border-[#E4D1B7]',
    low: 'text-[#355C45] bg-[#E6F0E9] border-[#C6DACB]',
  };

  return (
    <div className="space-y-4">
      {/* Progress Card */}
      <div className="bg-white border border-[#D8DCE2] rounded-3xl p-4 flex items-center gap-4" data-gsap="card">
        <CircularProgress value={donePct} size={76} strokeWidth={7} color="#3B4958" trackColor="#E6EAEE" label={`${donePct}%`} />
        <div>
          <p className="text-sm font-bold text-[#222B36]">Today&apos;s Progress</p>
          <p className="text-xs text-[#59687A] mt-0.5">
            {doneCount} of {tasks.length} tasks done • {habits.length} daily habits
          </p>
        </div>
      </div>

      {/* Tasks */}
      <div className="bg-white border border-[#D8DCE2] rounded-3xl p-4 space-y-3" data-gsap="card">
        <h3 className="text-sm font-bold text-[#222B36]">Tasks</h3>
        <form onSubmit={addTask} className="space-y-2">
          <div className="flex gap-2">
            <input value={newTask} onChange={(e) => setNewTask(e.target.value)} placeholder="Add a new task" className="flex-1 rounded-xl bg-[#F4F5F7] border border-[#D8DCE2] px-3 py-2.5 text-xs text-[#222B36] outline-none" />
            <VoiceMicButton
              accentColor="#3B4958"
              onFinalText={async (text) => {
                const res = await executeVoiceQuickAdd(text);
                toast.success(res.message);
                load();
              }}
            />
            <button type="submit" className="px-3.5 rounded-xl bg-[#3B4958] text-white active:scale-95" aria-label="Add task"><Plus className="w-4 h-4" /></button>
          </div>
          <div className="flex gap-1.5 flex-wrap">
            {(['high', 'medium', 'low'] as KoraTaskPriority[]).map((p) => (
              <button key={p} type="button" onClick={() => setPriority(p)} className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize border ${priority === p ? priColor[p] : 'bg-[#F4F5F7] border-[#D8DCE2] text-[#667585]'}`}>
                {p}
              </button>
            ))}
            <select value={category} onChange={(e) => setCategory(e.target.value as KoraTaskCategory)} className="rounded-lg bg-[#F4F5F7] border border-[#D8DCE2] px-2.5 py-1 text-[11px] text-[#3B4958] outline-none">
              <option value="personal">Personal</option>
              <option value="study">Study</option>
              <option value="code">Work</option>
              <option value="health">Health</option>
              <option value="money">Money</option>
            </select>
          </div>
        </form>
        <div className="space-y-2">
          {tasks.length === 0 && <p className="text-xs text-[#6E7C8C]">No tasks yet. Add one above to get started.</p>}
          {tasks.map((t) => (
            <div key={t.id} className="flex items-center gap-2.5 p-3 rounded-xl bg-[#F6F7F9] border border-[#E3E7EC]">
              <button type="button" onClick={() => toggleTask(t)} className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${t.completed ? 'bg-[#3B4958] border-[#3B4958] text-white' : 'border-[#A8B3C0] bg-white'}`} aria-label="Toggle task">
                {t.completed && <Check className="w-3.5 h-3.5" />}
              </button>
              <div className="flex-1 min-w-0">
                <p className={`text-xs font-semibold truncate ${t.completed ? 'line-through text-[#8794A3]' : 'text-[#222B36]'}`}>{t.title}</p>
                <p className="text-[10px] text-[#6E7C8C] capitalize">{t.priority} priority • {t.category}</p>
              </div>
              <button type="button" onClick={async () => { await db.tasks.delete(t.id); load(); }} className="p-1 text-[#8A97A6] hover:text-[#8B3A3A]" aria-label="Delete task"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
      </div>

      {/* Habits */}
      <div className="bg-white border border-[#D8DCE2] rounded-3xl p-4 space-y-3" data-gsap="card">
        <h3 className="text-sm font-bold text-[#222B36] flex items-center gap-1.5"><Flame className="w-4 h-4 text-[#8C5E3C]" /> Daily Habits</h3>
        <form onSubmit={addHabit} className="flex gap-2">
          <input value={newHabit} onChange={(e) => setNewHabit(e.target.value)} placeholder="Add a daily habit" className="flex-1 rounded-xl bg-[#F4F5F7] border border-[#D8DCE2] px-3 py-2.5 text-xs text-[#222B36] outline-none" />
          <button type="submit" className="px-3.5 rounded-xl bg-[#3B4958] text-white active:scale-95" aria-label="Add habit"><Plus className="w-4 h-4" /></button>
        </form>
        <div className="space-y-2.5">
          {habits.length === 0 && <p className="text-xs text-[#6E7C8C]">Add habits to build daily consistency.</p>}
          {habits.map((h) => {
            const done = h.completedDates?.includes(todayISO());
            const last28 = Array.from({ length: 28 }, (_, idx) => {
              const d = new Date();
              d.setDate(d.getDate() - (27 - idx));
              return toLocalDateStr(d);
            });
            const dateSet = new Set(h.completedDates || []);
            return (
              <div key={h.id} className="p-3 rounded-2xl bg-[#F6F7F9] border border-[#E3E7EC] space-y-2.5">
                <div className="flex items-center justify-between">
                  <button type="button" onClick={() => toggleHabitToday(h)} className="flex items-center gap-2.5 text-left flex-1 min-w-0">
                    <div className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${done ? 'bg-[#355C45] border-[#355C45] text-white' : 'border-[#A8B3C0] bg-white'}`}>
                      {done && <Check className="w-3 h-3" />}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#222B36] truncate">{h.name}</p>
                      <p className="text-[11px] text-[#59687A]">{h.streak} day streak (best {h.bestStreak})</p>
                    </div>
                  </button>
                  <button type="button" onClick={async () => { await db.habits.delete(h.id); load(); }} className="p-1 text-[#8A97A6] hover:text-[#8B3A3A]" aria-label="Delete habit"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>

                {/* 28-Day Consistency Tracking Grid */}
                <div className="grid grid-cols-14 gap-1" aria-label={`${h.name} last 28 days`}>
                  {last28.map((iso) => {
                    const hit = dateSet.has(iso);
                    const isToday = iso === todayISO();
                    return (
                      <div
                        key={iso}
                        title={iso}
                        className={`h-3 rounded-[3px] ${hit ? 'bg-[#355C45]' : 'bg-[#E2E7EC]'} ${isToday ? 'ring-1 ring-[#222B36]' : ''}`}
                      />
                    );
                  })}
                </div>
                <p className="text-[10px] text-[#6E7C8C]">Last 28 days</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Reminders */}
      <div className="bg-white border border-[#D8DCE2] rounded-3xl p-4 space-y-3" data-gsap="card">
        <h3 className="text-sm font-bold text-[#222B36] flex items-center gap-1.5"><Bell className="w-4 h-4 text-[#3B4958]" /> Reminders</h3>
        <form onSubmit={addReminder} className="flex gap-2">
          <input value={newRem} onChange={(e) => setNewRem(e.target.value)} placeholder="Add a reminder" className="flex-1 rounded-xl bg-[#F4F5F7] border border-[#D8DCE2] px-3 py-2.5 text-xs text-[#222B36] outline-none" />
          <button type="submit" className="px-3.5 rounded-xl bg-[#3B4958] text-white active:scale-95" aria-label="Add reminder"><Plus className="w-4 h-4" /></button>
        </form>
        {reminders.slice(0, 6).map((r) => (
          <div key={r.id} className="flex items-center justify-between text-xs py-1.5 border-b border-[#E8ECF0] last:border-0">
            <span className={r.completed ? 'line-through text-[#8794A3]' : 'text-[#222B36]'}>{r.title}</span>
            <button type="button" onClick={async () => { await db.reminders.delete(r.id); load(); }} className="text-[#8A97A6] hover:text-[#8B3A3A]" aria-label="Delete reminder"><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
        ))}
      </div>
    </div>
  );
}
