'use client';

import React, { useState } from 'react';
import { CalendarClock, ChevronRight, Plus, Check } from 'lucide-react';
import { db, generateId, nowISO, todayISO, type DBTimeBlock } from '@/lib/db';
import { awardXp, formatTime12h } from '@/lib/koraStore';
import { scheduleDayPlannerNotifications } from '@/lib/koraNotifications';
import { emitDataUpdated } from '@/lib/dataEvents';
import { VoiceMicButton } from '@/components/VoiceMicButton';
import { executeVoiceQuickAdd } from '@/lib/voiceQuickAdd';
import { appNavigate } from '@/lib/utils';
import toast from 'react-hot-toast';

const CAT_COLORS: Record<DBTimeBlock['category'], { bg: string; text: string; dot: string }> = {
  work: { bg: '#EEF4FA', text: '#3B628A', dot: '#3B628A' },
  study: { bg: '#F4EFFA', text: '#6B518A', dot: '#6B518A' },
  health: { bg: '#E6F5EF', text: '#1D7A5F', dot: '#1D7A5F' },
  personal: { bg: '#FDF3EC', text: '#B56338', dot: '#B56338' },
  rest: { bg: '#F4EFE8', text: '#7A543B', dot: '#7A543B' },
};

interface HomePlannerCardProps {
  events: DBTimeBlock[];
  accentColor?: string;
  onChanged: () => void;
}

/**
 * Replaces the old Home "Add Task" card with today's scheduled Day Planner events
 * and an inline Add Event form that syncs directly to Day Planner + exact notifications.
 */
export const HomePlannerCard = React.memo(function HomePlannerCard({
  events,
  accentColor = '#3B628A',
  onChanged,
}: HomePlannerCardProps) {
  const [title, setTitle] = useState('');
  const [time, setTime] = useState(() => {
    const d = new Date();
    const nextHr = Math.min(23, Math.max(6, d.getHours() + 1));
    return `${String(nextHr).padStart(2, '0')}:00`;
  });
  const [durationMin, setDurationMin] = useState(60);
  const [adding, setAdding] = useState(false);

  const sorted = [...events].sort(
    (a, b) => a.startHour * 60 + (a.startMinute || 0) - (b.startHour * 60 + (b.startMinute || 0))
  );

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    setAdding(true);
    try {
      const [hStr, mStr] = (time || '09:00').split(':');
      const startHour = Math.max(6, Math.min(23, parseInt(hStr, 10) || 9));
      const startMinute = Math.max(0, Math.min(59, parseInt(mStr, 10) || 0));
      const lower = clean.toLowerCase();
      const category: DBTimeBlock['category'] = /study|exam|class|read|revise/.test(lower)
        ? 'study'
        : /gym|walk|run|yoga|doctor|workout/.test(lower)
          ? 'health'
          : /rest|nap|break|sleep/.test(lower)
            ? 'rest'
            : /meet|work|call|office|project/.test(lower)
              ? 'work'
              : 'personal';

      await db.timeBlocks.put({
        id: generateId(),
        date: todayISO(),
        startHour,
        startMinute,
        durationMin,
        title: clean,
        category,
        done: false,
        created_at: nowISO(),
      });
      await scheduleDayPlannerNotifications().catch(() => {});
      await awardXp(6, 1);
      emitDataUpdated('tasks');
      toast.success(`Scheduled "${clean}" for ${formatTime12h(`${startHour}:${String(startMinute).padStart(2, '0')}`)}`);
      setTitle('');
      onChanged();
    } catch {
      toast.error('Could not add event');
    } finally {
      setAdding(false);
    }
  };

  const toggleDone = async (ev: DBTimeBlock) => {
    const next = !ev.done;
    await db.timeBlocks.update(ev.id, { done: next });
    if (next) {
      await awardXp(8, 2);
      toast.success(`Done: ${ev.title}`);
    }
    emitDataUpdated('tasks');
    onChanged();
  };

  return (
    <section data-gsap="card" className="bg-white border border-[#E5D8C9] rounded-3xl p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-bold text-[#3F2C21] flex items-center gap-1.5">
          <CalendarClock className="w-3.5 h-3.5" style={{ color: accentColor }} />
          Today&apos;s Schedule
        </h2>
        <div className="flex items-center gap-2">
          <VoiceMicButton
            accentColor={accentColor}
            className="!w-7 !h-7"
            onFinalText={async (text) => {
              const res = await executeVoiceQuickAdd(text);
              toast.success(res.message);
              onChanged();
            }}
          />
          <button
            type="button"
            onClick={() => appNavigate('/life/planner/')}
            className="text-[11px] font-bold flex items-center gap-0.5"
            style={{ color: accentColor }}
          >
            Day Planner <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Inline Add Event Form */}
      <form onSubmit={handleAddEvent} className="space-y-1.5">
        <div className="flex gap-1.5 items-center">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Add event to today's planner..."
            className="flex-1 min-w-0 rounded-xl bg-[#F8F5F1] border border-[#E5D8C9] px-3 py-2 text-xs text-[#3F2C21] outline-none"
          />
          <button
            type="submit"
            disabled={adding || !title.trim()}
            className="p-2 rounded-xl text-white shrink-0 active:scale-95 disabled:opacity-40"
            style={{ backgroundColor: accentColor }}
            aria-label="Add planner event"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
        <div className="flex gap-1.5 items-center">
          <input
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="flex-1 rounded-xl bg-[#F8F5F1] border border-[#E5D8C9] px-2.5 py-1.5 text-[11px] font-bold text-[#3F2C21] outline-none"
            aria-label="Event start time"
          />
          <select
            value={durationMin}
            onChange={(e) => setDurationMin(Number(e.target.value))}
            className="rounded-xl bg-[#F8F5F1] border border-[#E5D8C9] px-2.5 py-1.5 text-[11px] font-bold text-[#3F2C21] outline-none"
            aria-label="Event duration"
          >
            <option value={30}>30 min</option>
            <option value={60}>60 min</option>
            <option value={90}>90 min</option>
            <option value={120}>2 hrs</option>
          </select>
        </div>
      </form>

      {/* Scheduled Events List */}
      {sorted.length === 0 ? (
        <p className="text-xs text-[#8A6D57] pt-0.5">
          Nothing scheduled yet today. Add an event above and HeyPal will alert you right on time.
        </p>
      ) : (
        <div className="space-y-1.5 pt-0.5">
          {sorted.slice(0, 4).map((ev) => {
            const cat = CAT_COLORS[ev.category] || CAT_COLORS.personal;
            const timeLabel = formatTime12h(`${ev.startHour}:${String(ev.startMinute || 0).padStart(2, '0')}`);
            return (
              <button
                key={ev.id}
                type="button"
                onClick={() => toggleDone(ev)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-2xl border text-left active:scale-[0.99] transition-opacity ${
                  ev.done ? 'bg-[#F6F4F1] border-[#E5DDD2] opacity-65' : 'bg-[#FBF9F6] border-[#EDE3D8]'
                }`}
              >
                <span
                  className="w-5 h-5 rounded-lg flex items-center justify-center shrink-0 border"
                  style={{
                    backgroundColor: ev.done ? cat.dot : '#FFFFFF',
                    borderColor: cat.dot,
                  }}
                >
                  {ev.done && <Check className="w-3 h-3 text-white" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={`text-xs font-semibold truncate ${ev.done ? 'line-through text-[#8A7565]' : 'text-[#3F2C21]'}`}>
                    {ev.title}
                  </p>
                  <p className="text-[10px] text-[#7A6150]">
                    {timeLabel} • {ev.durationMin}m
                  </p>
                </div>
                <span
                  className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase shrink-0"
                  style={{ backgroundColor: cat.bg, color: cat.text }}
                >
                  {ev.category}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
});
