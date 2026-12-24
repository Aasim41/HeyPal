'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Plus, Check, Trash2, CalendarClock, Bell } from 'lucide-react';
import { BottomNav } from '@/components/BottomNav';
import { ClockTimePicker } from '@/components/ClockTimePicker';
import { useKoraGsapEntrance } from '@/components/KoraGsapMotion';
import { db, generateId, nowISO, todayISO, type DBTimeBlock } from '@/lib/db';
import { formatTime12h } from '@/lib/koraStore';
import { loadDecryptedMemories } from '@/lib/koraCompanionEngine';
import { scheduleDayPlannerNotifications } from '@/lib/koraNotifications';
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

function fmtHour(h: number) {
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hr = h % 12 === 0 ? 12 : h % 12;
  return `${hr}:00 ${ampm}`;
}

export default function PlannerPage() {
  const [date, setDate] = useState(todayISO());
  const [blocks, setBlocks] = useState<DBTimeBlock[]>([]);
  const [eventTime, setEventTime] = useState('09:00');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DBTimeBlock['category']>('work');
  const [headsUp, setHeadsUp] = useState<Array<{ id: string; label: string; tag: string }>>([]);

  const scopeRef = useKoraGsapEntrance([]);

  const loadBlocks = useCallback(async () => {
    const list = await db.timeBlocks.where('date').equals(date).toArray().catch(() => []);
    setBlocks(list.sort((a, b) => a.startHour * 60 + (a.startMinute || 0) - (b.startHour * 60 + (b.startMinute || 0))));
  }, [date]);

  useEffect(() => {
    loadBlocks();
  }, [loadBlocks]);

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
    const [hh, mm] = eventTime.split(':').map((n) => parseInt(n, 10));
    await db.timeBlocks.put({
      id: generateId(),
      date,
      startHour: Number.isFinite(hh) ? hh : 9,
      startMinute: Number.isFinite(mm) ? mm : 0,
      durationMin: 60,
      title: title.trim(),
      category,
      done: false,
      created_at: nowISO(),
    });
    await scheduleDayPlannerNotifications();
    setTitle('');
    toast.success(`Scheduled for ${formatTime12h(eventTime)} with alert`);
    loadBlocks();
  };

  return (
    <div ref={scopeRef} className="min-h-screen bg-[#E6EFF8] text-[#223044] pb-28">
      <header className="sticky top-0 z-30 bg-[#DCE8F4] border-b border-[#C3D6EA] px-5 pt-5 pb-3.5 safe-pt flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => appNavigate('/life/')}
            className="w-9 h-9 rounded-full bg-white border border-[#C3D6EA] flex items-center justify-center text-[#3B628A] active:scale-95"
            aria-label="Back to Life"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-display font-bold text-xl text-[#223044]">Day Planner</h1>
            <p className="text-xs text-[#59708A]">Events notify you right on time</p>
          </div>
        </div>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="rounded-xl bg-white border border-[#D0DFEB] px-2.5 py-1.5 text-xs font-semibold text-[#223044] outline-none"
        />
      </header>

      <main className="px-4 pt-4 space-y-4">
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
            <h2 className="text-sm font-bold text-[#223044]">Add Event</h2>
          </div>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Event title (sends an exact notification)"
            className="w-full rounded-xl bg-[#F1F6FB] border border-[#D0DFEB] px-3 py-2.5 text-xs text-[#223044] outline-none"
          />
          <div className="grid grid-cols-2 gap-2 items-end">
            <ClockTimePicker label="Event Time" value={eventTime} onChange={setEventTime} accentColor="#3B628A" />
            <div>
              <label className="text-[11px] font-semibold text-[#59708A] block mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as DBTimeBlock['category'])}
                className="w-full rounded-xl bg-[#F1F6FB] border border-[#D0DFEB] px-3 py-3 text-xs font-semibold text-[#223044] outline-none"
              >
                <option value="work">Work</option>
                <option value="study">Study</option>
                <option value="health">Health</option>
                <option value="personal">Personal</option>
                <option value="rest">Rest</option>
              </select>
            </div>
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-2xl bg-[#3B628A] text-white text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" /> Add to Schedule
          </button>
        </form>

        <div className="space-y-2" data-gsap="card">
          {HOURS.map((h) => {
            const slotBlocks = blocks.filter((b) => b.startHour === h);
            return (
              <div key={h} className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => setEventTime(`${String(h).padStart(2, '0')}:00`)}
                  className="w-16 shrink-0 pt-2 text-right text-[11px] font-bold text-[#5E7691]"
                >
                  {fmtHour(h)}
                </button>
                <div className="flex-1 min-h-[42px] border-t border-[#D0DFEB] pt-1.5 space-y-1.5">
                  {slotBlocks.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => setEventTime(`${String(h).padStart(2, '0')}:00`)}
                      className="w-full text-left text-[11px] text-[#95A8BD] py-1"
                    >
                      Open slot
                    </button>
                  ) : (
                    slotBlocks.map((b) => {
                      const timeStr = `${String(b.startHour).padStart(2, '0')}:${String(b.startMinute || 0).padStart(2, '0')}`;
                      return (
                        <div
                          key={b.id}
                          className="bg-white border border-[#D0DFEB] rounded-xl p-2.5 flex items-center gap-2.5"
                          style={{ borderLeftWidth: 4, borderLeftColor: CAT_COLORS[b.category] }}
                        >
                          <button
                            type="button"
                            onClick={async () => {
                              await db.timeBlocks.update(b.id, { done: !b.done });
                              await scheduleDayPlannerNotifications();
                              loadBlocks();
                            }}
                            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${b.done ? 'bg-[#3B628A] border-[#3B628A] text-white' : 'border-[#A7B8CC]'}`}
                          >
                            {b.done && <Check className="w-3 h-3" />}
                          </button>
                          <div className="flex-1 min-w-0">
                            <p className={`text-xs font-bold truncate ${b.done ? 'line-through text-[#8B9BB0]' : 'text-[#223044]'}`}>{b.title}</p>
                            <p className="text-[10px] text-[#59708A] capitalize">{formatTime12h(timeStr)} • {b.category}</p>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              await db.timeBlocks.delete(b.id);
                              await scheduleDayPlannerNotifications();
                              loadBlocks();
                            }}
                            className="p-1 text-[#8B9BB0] hover:text-[#B04141]"
                            aria-label="Delete event"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
