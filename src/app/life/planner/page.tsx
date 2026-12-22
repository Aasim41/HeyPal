'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Plus, Check, Trash2, CalendarClock, Sun, Moon, Bell } from 'lucide-react';
import { BottomNav } from '@/components/BottomNav';
import { CircularProgress } from '@/components/CircularProgress';
import { useKoraGsapEntrance } from '@/components/KoraGsapMotion';
import {
  db,
  generateId,
  nowISO,
  todayISO,
  type DBRoutineItem,
  type DBTimeBlock,
} from '@/lib/db';
import { ensureKoraProfile } from '@/lib/koraStore';
import { loadDecryptedMemories } from '@/lib/koraCompanionEngine';
import { appNavigate } from '@/lib/utils';
import toast from 'react-hot-toast';

const HOURS = Array.from({ length: 17 }, (_, i) => i + 6); // 06:00 to 22:00
const CAT_COLORS: Record<DBTimeBlock['category'], string> = {
  work: '#3B628A',
  study: '#9E6E2B',
  health: '#1D7A5F',
  personal: '#6B518A',
  rest: '#A67247',
};

const DEFAULT_MORNING = ['Drink a glass of water', 'Make your bed', 'Review today’s top task'];
const DEFAULT_NIGHT = ['Log today’s expenses', 'Plug phone away from bed', 'Read or stretch for 5 min'];

function fmtHour(h: number) {
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hr = h % 12 === 0 ? 12 : h % 12;
  return `${hr}:00 ${ampm}`;
}

export default function PlannerPage() {
  const [view, setView] = useState<'schedule' | 'routine'>('schedule');
  const [date, setDate] = useState(todayISO());
  const [blocks, setBlocks] = useState<DBTimeBlock[]>([]);
  const [selectedHour, setSelectedHour] = useState<number>(9);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DBTimeBlock['category']>('work');

  const [period, setPeriod] = useState<'morning' | 'night'>('morning');
  const [routineItems, setRoutineItems] = useState<DBRoutineItem[]>([]);
  const [newRoutineTitle, setNewRoutineTitle] = useState('');
  const [headsUp, setHeadsUp] = useState<Array<{ id: string; label: string; tag: string }>>([]);

  const scopeRef = useKoraGsapEntrance([view, period]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('tab') === 'routine') setView('routine');
  }, []);

  const loadBlocks = useCallback(async () => {
    const list = await db.timeBlocks.where('date').equals(date).toArray().catch(() => []);
    setBlocks(list.sort((a, b) => a.startHour - b.startHour));
  }, [date]);

  const loadRoutine = useCallback(async () => {
    const [p, existing] = await Promise.all([
      ensureKoraProfile(),
      db.routineItems.toArray().catch(() => []),
    ]);

    if (existing.length === 0) {
      const seeds: DBRoutineItem[] = [
        ...DEFAULT_MORNING.map((t) => ({ id: generateId(), period: 'morning' as const, title: t, doneDates: [], created_at: nowISO() })),
        ...DEFAULT_NIGHT.map((t) => ({ id: generateId(), period: 'night' as const, title: t, doneDates: [], created_at: nowISO() })),
      ];
      await db.routineItems.bulkPut(seeds);
      setRoutineItems(seeds);
    } else {
      setRoutineItems(existing);
    }

    const hr = new Date().getHours();
    const wakeHr = parseInt((p.wakeTime || '07:00').split(':')[0], 10) || 7;
    const sleepHr = parseInt((p.sleepTime || '23:00').split(':')[0], 10) || 23;
    const midpoint = Math.floor((wakeHr + sleepHr) / 2);
    setPeriod(hr >= midpoint + 2 || hr < wakeHr ? 'night' : 'morning');
  }, []);

  useEffect(() => {
    loadBlocks();
  }, [loadBlocks]);

  useEffect(() => {
    loadRoutine();
  }, [loadRoutine]);

  // 3-day Heads-Up alerts (upcoming bills + saved memory events)
  useEffect(() => {
    const now = new Date();
    const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const maxMid = todayMid + 3 * 86400000;
    const dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

    Promise.all([
      loadDecryptedMemories(),
      db.recurringBills.toArray().catch(() => []),
    ]).then(([mems, bills]) => {
      const items: Array<{ id: string; label: string; tag: string }> = [];
      for (const m of mems) {
        if (!m.followUpDate) continue;
        const [y, mo, d] = m.followUpDate.split('-').map(Number);
        const dt = new Date(y, (mo || 1) - 1, d || 1).getTime();
        if (dt >= todayMid && dt <= maxMid) {
          const diff = Math.round((dt - todayMid) / 86400000);
          items.push({ id: `m_${m.id}`, label: m.content.slice(0, 60), tag: diff === 0 ? 'Today' : `In ${diff}d` });
        }
      }
      for (const b of bills) {
        const clampedDay = Math.min(Math.max(1, b.dueDay), dim);
        const dt = new Date(now.getFullYear(), now.getMonth(), clampedDay).getTime();
        const diff = Math.round((dt - todayMid) / 86400000);
        if (diff >= 0 && diff <= 3) {
          items.push({ id: `b_${b.id}`, label: `${b.name} bill`, tag: diff === 0 ? 'Due today' : `Due in ${diff}d` });
        }
      }
      setHeadsUp(items.slice(0, 4));
    });
  }, []);

  const handleAddBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await db.timeBlocks.put({
      id: generateId(),
      date,
      startHour: selectedHour,
      durationMin: 60,
      title: title.trim(),
      category,
      done: false,
      created_at: nowISO(),
    });
    setTitle('');
    toast.success(`Planned for ${fmtHour(selectedHour)}`);
    loadBlocks();
  };

  const today = todayISO();
  const visibleRoutine = routineItems.filter((i) => i.period === period);
  const doneRoutineCount = visibleRoutine.filter((i) => i.doneDates?.includes(today)).length;
  const routinePct = visibleRoutine.length ? Math.round((doneRoutineCount / visibleRoutine.length) * 100) : 0;

  const toggleRoutine = async (item: DBRoutineItem) => {
    const done = item.doneDates?.includes(today);
    const nextDates = done ? item.doneDates.filter((d) => d !== today) : [...(item.doneDates || []), today];
    await db.routineItems.update(item.id, { doneDates: nextDates });
    setRoutineItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, doneDates: nextDates } : x)));
  };

  const addRoutineItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoutineTitle.trim()) return;
    const item: DBRoutineItem = {
      id: generateId(),
      period,
      title: newRoutineTitle.trim(),
      doneDates: [],
      created_at: nowISO(),
    };
    await db.routineItems.put(item);
    setRoutineItems((prev) => [...prev, item]);
    setNewRoutineTitle('');
    toast.success('Added to checklist');
  };

  const bgColor = view === 'routine' ? '#F9EFD9' : '#E6EFF8';
  const headerBg = view === 'routine' ? '#F1E4C6' : '#DCE8F4';
  const borderColor = view === 'routine' ? '#E3CFA6' : '#C3D6EA';
  const accentColor = view === 'routine' ? '#9B6532' : '#3B628A';

  return (
    <div ref={scopeRef} className="min-h-screen text-[#223044] pb-28 transition-colors" style={{ backgroundColor: bgColor }}>
      <header className="sticky top-0 z-30 border-b px-5 pt-5 pb-3.5 safe-pt space-y-3" style={{ backgroundColor: headerBg, borderColor }}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => appNavigate('/life/')}
              className="w-9 h-9 rounded-full bg-white border flex items-center justify-center active:scale-95"
              style={{ borderColor, color: accentColor }}
              aria-label="Back to Life"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="font-display font-bold text-xl text-[#223044]">Day Planner</h1>
              <p className="text-xs text-[#59708A]">Hourly schedule &amp; daily routine</p>
            </div>
          </div>
          {view === 'schedule' && (
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-xl bg-white border border-[#D0DFEB] px-2.5 py-1.5 text-xs font-semibold text-[#223044] outline-none"
            />
          )}
        </div>

        {/* Merged View Toggle */}
        <div className="grid grid-cols-2 gap-1.5 bg-white/80 p-1 rounded-2xl border" style={{ borderColor }}>
          <button
            type="button"
            onClick={() => setView('schedule')}
            className="py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
            style={{
              backgroundColor: view === 'schedule' ? '#3B628A' : 'transparent',
              color: view === 'schedule' ? '#FFFFFF' : '#4E6782',
            }}
          >
            <CalendarClock className="w-3.5 h-3.5" /> Schedule
          </button>
          <button
            type="button"
            onClick={() => setView('routine')}
            className="py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
            style={{
              backgroundColor: view === 'routine' ? '#9B6532' : 'transparent',
              color: view === 'routine' ? '#FFFFFF' : '#7D5C3C',
            }}
          >
            <Sun className="w-3.5 h-3.5" /> Morning &amp; Night
          </button>
        </div>
      </header>

      <main className="px-4 pt-4 space-y-4">
        {view === 'schedule' ? (
          <>
            {headsUp.length > 0 && (
              <div className="bg-[#FFF6E8] border border-[#EAD4AE] rounded-2xl p-3.5 space-y-2" data-gsap="card">
                <p className="text-[11px] font-bold text-[#9B6532] flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5" /> Heads-Up (Next 3 Days)
                </p>
                <div className="space-y-1.5">
                  {headsUp.map((h) => (
                    <div key={h.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#3F2C21] font-medium truncate">{h.label}</span>
                      <span className="shrink-0 px-2 py-0.5 rounded-full bg-white border border-[#E5CFA6] text-[10px] font-bold text-[#9B6532]">{h.tag}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <form onSubmit={handleAddBlock} className="bg-white border border-[#D0DFEB] rounded-3xl p-4 space-y-2.5" data-gsap="card">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[#3B628A]" />
                <h2 className="text-sm font-bold text-[#223044]">Add Time Block</h2>
              </div>
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What goes in this slot?" className="w-full rounded-xl bg-[#F1F6FB] border border-[#D0DFEB] px-3 py-2.5 text-xs text-[#223044] outline-none" />
              <div className="grid grid-cols-2 gap-2">
                <select value={selectedHour} onChange={(e) => setSelectedHour(Number(e.target.value))} className="rounded-xl bg-[#F1F6FB] border border-[#D0DFEB] px-3 py-2 text-xs font-semibold text-[#223044] outline-none">
                  {HOURS.map((h) => (
                    <option key={h} value={h}>{fmtHour(h)}</option>
                  ))}
                </select>
                <select value={category} onChange={(e) => setCategory(e.target.value as DBTimeBlock['category'])} className="rounded-xl bg-[#F1F6FB] border border-[#D0DFEB] px-3 py-2 text-xs font-semibold text-[#223044] outline-none">
                  <option value="work">Work</option>
                  <option value="study">Study</option>
                  <option value="health">Health</option>
                  <option value="personal">Personal</option>
                  <option value="rest">Rest</option>
                </select>
              </div>
              <button type="submit" className="w-full py-2.5 rounded-2xl bg-[#3B628A] text-white text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98]">
                <Plus className="w-4 h-4" /> Place in Schedule
              </button>
            </form>

            <div className="space-y-2" data-gsap="card">
              {HOURS.map((h) => {
                const slotBlocks = blocks.filter((b) => b.startHour === h);
                return (
                  <div key={h} className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedHour(h)}
                      className={`w-16 shrink-0 pt-2 text-right text-[11px] font-bold ${selectedHour === h ? 'text-[#3B628A]' : 'text-[#7B8CA3]'}`}
                    >
                      {fmtHour(h)}
                    </button>
                    <div className="flex-1 min-h-[42px] border-t border-[#D0DFEB] pt-1.5 space-y-1.5">
                      {slotBlocks.length === 0 ? (
                        <button
                          type="button"
                          onClick={() => setSelectedHour(h)}
                          className="w-full text-left text-[11px] text-[#95A8BD] py-1"
                        >
                          Open slot
                        </button>
                      ) : (
                        slotBlocks.map((b) => (
                          <div key={b.id} className="bg-white border border-[#D0DFEB] rounded-xl p-2.5 flex items-center gap-2.5" style={{ borderLeftWidth: 4, borderLeftColor: CAT_COLORS[b.category] }}>
                            <button
                              type="button"
                              onClick={async () => {
                                await db.timeBlocks.update(b.id, { done: !b.done });
                                loadBlocks();
                              }}
                              className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${b.done ? 'bg-[#3B628A] border-[#3B628A] text-white' : 'border-[#A7B8CC]'}`}
                            >
                              {b.done && <Check className="w-3 h-3" />}
                            </button>
                            <div className="flex-1 min-w-0">
                              <p className={`text-xs font-bold truncate ${b.done ? 'line-through text-[#8B9BB0]' : 'text-[#223044]'}`}>{b.title}</p>
                              <p className="text-[10px] text-[#59708A] capitalize">{b.category}</p>
                            </div>
                            <button type="button" onClick={async () => { await db.timeBlocks.delete(b.id); loadBlocks(); }} className="p-1 text-[#8B9BB0] hover:text-[#B04141]" aria-label="Delete block">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2" data-gsap="card">
              <button
                type="button"
                onClick={() => setPeriod('morning')}
                className={`py-3 rounded-2xl text-xs font-bold border flex items-center justify-center gap-2 ${
                  period === 'morning' ? 'bg-[#9B6532] border-[#9B6532] text-white' : 'bg-white border-[#E7D8C2] text-[#9B6532]'
                }`}
              >
                <Sun className="w-4 h-4" /> Morning
              </button>
              <button
                type="button"
                onClick={() => setPeriod('night')}
                className={`py-3 rounded-2xl text-xs font-bold border flex items-center justify-center gap-2 ${
                  period === 'night' ? 'bg-[#46365E] border-[#46365E] text-white' : 'bg-white border-[#DDD5EB] text-[#46365E]'
                }`}
              >
                <Moon className="w-4 h-4" /> Night
              </button>
            </div>

            <div className="bg-white border rounded-3xl p-4 flex items-center gap-4" style={{ borderColor: period === 'morning' ? '#E7D8C2' : '#DDD5EB' }} data-gsap="card">
              <CircularProgress
                value={routinePct}
                size={72}
                strokeWidth={7}
                color={period === 'morning' ? '#9B6532' : '#46365E'}
                trackColor={period === 'morning' ? '#F3E8D8' : '#EDE8F5'}
                label={`${routinePct}%`}
              />
              <div>
                <p className="text-sm font-bold text-[#332418]">{period === 'morning' ? 'Morning Checklist' : 'Night Wind-Down'}</p>
                <p className="text-xs text-[#7D6347] mt-0.5">{doneRoutineCount} of {visibleRoutine.length} done today</p>
              </div>
            </div>

            <form onSubmit={addRoutineItem} className="flex gap-2" data-gsap="card">
              <input
                value={newRoutineTitle}
                onChange={(e) => setNewRoutineTitle(e.target.value)}
                placeholder={`Add a ${period} step`}
                className="flex-1 rounded-xl bg-white border border-[#E7D8C2] px-3.5 py-2.5 text-xs text-[#332418] outline-none"
              />
              <button
                type="submit"
                className="px-4 rounded-xl text-white active:scale-95"
                style={{ backgroundColor: period === 'morning' ? '#9B6532' : '#46365E' }}
                aria-label="Add checklist item"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>

            <div className="space-y-2" data-gsap="card">
              {visibleRoutine.map((item) => {
                const done = item.doneDates?.includes(today);
                const itemAccent = period === 'morning' ? '#9B6532' : '#46365E';
                return (
                  <div key={item.id} className="bg-white border border-[#E7D8C2] rounded-2xl p-3.5 flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => toggleRoutine(item)}
                      className="w-6 h-6 rounded-lg border flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: done ? itemAccent : '#FBF5EC',
                        borderColor: done ? itemAccent : '#CEBA9F',
                        color: '#FFFFFF',
                      }}
                    >
                      {done && <Check className="w-3.5 h-3.5" />}
                    </button>
                    <span className={`flex-1 text-sm font-medium ${done ? 'line-through text-[#9A8468]' : 'text-[#332418]'}`}>{item.title}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await db.routineItems.delete(item.id);
                        setRoutineItems((prev) => prev.filter((x) => x.id !== item.id));
                      }}
                      className="p-1 text-[#9A8468] hover:text-[#B04141]"
                      aria-label="Delete item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </main>
      <BottomNav />
    </div>
  );
}
