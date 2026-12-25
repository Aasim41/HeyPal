'use client';

import React, { useState } from 'react';
import { Moon, Check, Sparkles, ChevronDown, ChevronUp, Smile, Meh, Frown, Sun } from 'lucide-react';
import { db, generateId, nowISO, toLocalDateStr, todayISO, type DBKoraProfile } from '@/lib/db';
import { awardXp, updateKoraProfile } from '@/lib/koraStore';
import { emitDataUpdated } from '@/lib/dataEvents';
import toast from 'react-hot-toast';

interface CloseTheDayCardProps {
  profile: DBKoraProfile;
  onSaved: () => void;
}

const MOOD_OPTIONS = [
  { score: 5, label: 'Great', icon: Sun, bg: '#E3F1EA', border: '#9ECDB6', color: '#1D7A5F' },
  { score: 4, label: 'Good', icon: Smile, bg: '#EAF1F8', border: '#AFC7E0', color: '#3B628A' },
  { score: 3, label: 'Okay', icon: Meh, bg: '#FBF1DE', border: '#E4C892', color: '#9E6E2B' },
  { score: 2, label: 'Low', icon: Frown, bg: '#F6ECF3', border: '#D7B9CF', color: '#6B518A' },
];

function parseMinutes(hhmm?: string, fallback = 23 * 60): number {
  const [h, m] = (hhmm || '').split(':').map((n) => parseInt(n, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return fallback;
  return h * 60 + m;
}

/**
 * Gently appears inside the 2.5-hour window before sleepTime (or from 20:00 onward).
 * Takes ~60 seconds: mood + 3 good things + tomorrow's top task.
 */
export function CloseTheDayCard({ profile, onSaved }: CloseTheDayCardProps) {
  const today = todayISO();
  const alreadyClosed = profile.lastClosedDate === today;

  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const sleepMin = parseMinutes(profile.sleepTime, 23 * 60);
  const windowStart = Math.max(19 * 60, sleepMin - 150);
  const inWindDownWindow = nowMin >= windowStart || nowMin < 3 * 60;

  const [expanded, setExpanded] = useState(!alreadyClosed && inWindDownWindow);
  const [moodScore, setMoodScore] = useState(4);
  const [good1, setGood1] = useState('');
  const [good2, setGood2] = useState('');
  const [good3, setGood3] = useState('');
  const [tomorrowTask, setTomorrowTask] = useState('');
  const [saving, setSaving] = useState(false);

  // Only show card gently during wind-down window (or keep quiet collapsed strip if closed today)
  if (!inWindDownWindow && !alreadyClosed) {
    return null;
  }

  if (alreadyClosed) {
    return (
      <div
        data-gsap="card"
        className="rounded-2xl bg-[#EEEAF5] border border-[#D4CBE4] px-4 py-2.5 flex items-center justify-between"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-6 h-6 rounded-lg bg-[#6B518A] text-white flex items-center justify-center shrink-0">
            <Check className="w-3.5 h-3.5" />
          </span>
          <p className="text-xs font-bold text-[#3D2E52] truncate">Day closed — rest well tonight</p>
        </div>
        <span className="text-[10px] font-bold text-[#6B518A] shrink-0">Saved</span>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const goods = [good1.trim(), good2.trim(), good3.trim()].filter(Boolean);
    const taskTitle = tomorrowTask.trim();
    const moodMeta = MOOD_OPTIONS.find((m) => m.score === moodScore) || MOOD_OPTIONS[1];

    setSaving(true);
    try {
      // 1. Save mood entry
      await db.moodEntries.put({
        id: generateId(),
        score: moodScore,
        energy: moodScore,
        tags: [moodMeta.label, 'Bedtime'],
        note: goods.length ? `Close the day: ${goods.join(' · ')}` : 'Close the day check-in',
        date: today,
        created_at: nowISO(),
      });

      // 2. Save 3 good things to Journal
      if (goods.length > 0) {
        await db.journalEntries.put({
          id: generateId(),
          title: '3 Good Things Tonight',
          content: goods.map((g, i) => `${i + 1}. ${g}`).join('\n'),
          gratitude: goods.join(' • '),
          prompt: 'Close the Day reflection',
          moodScore,
          date: today,
          created_at: nowISO(),
        });
      }

      // 3. Save tomorrow's top task to Planner / Tasks
      if (taskTitle) {
        const tmrw = new Date();
        tmrw.setDate(tmrw.getDate() + 1);
        await db.tasks.put({
          id: generateId(),
          title: taskTitle,
          priority: 'high',
          category: 'personal',
          dueDate: toLocalDateStr(tmrw),
          completed: false,
          created_at: nowISO(),
        });
      }

      // 4. Mark closed today + award XP
      await updateKoraProfile({ lastClosedDate: today });
      await awardXp(18, 3);
      emitDataUpdated('mood');
      emitDataUpdated('journal');
      emitDataUpdated('tasks');
      toast.success('Day closed! +18 XP');
      onSaved();
    } catch {
      toast.error('Could not save tonight’s recap');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      data-gsap="card"
      className="bg-[#F6F2FA] border border-[#D8CCE6] rounded-3xl p-4 space-y-3"
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between gap-2 text-left"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#6B518A] text-white flex items-center justify-center shrink-0">
            <Moon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[#312345] leading-tight">Close the Day</h2>
            <p className="text-[11px] text-[#6B5B82] truncate">60-second wind-down before sleep</p>
          </div>
        </div>
        {expanded ? (
          <ChevronUp className="w-4 h-4 text-[#6B518A] shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-[#6B518A] shrink-0" />
        )}
      </button>

      {expanded && (
        <form onSubmit={handleSave} className="space-y-3 pt-1">
          {/* 1. Lock today's mood */}
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-[#6B5B82] mb-1.5">
              1. Tonight’s mood
            </p>
            <div className="grid grid-cols-4 gap-1.5">
              {MOOD_OPTIONS.map((m) => {
                const Icon = m.icon;
                const active = moodScore === m.score;
                return (
                  <button
                    key={m.score}
                    type="button"
                    onClick={() => setMoodScore(m.score)}
                    className="py-2 rounded-xl border flex flex-col items-center gap-0.5 text-[10px] font-bold active:scale-95"
                    style={{
                      backgroundColor: active ? m.color : m.bg,
                      borderColor: active ? m.color : m.border,
                      color: active ? '#FFFFFF' : m.color,
                    }}
                  >
                    <Icon className="w-4 h-4" />
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. 3 good things */}
          <div className="space-y-1.5">
            <p className="text-[10px] font-bold uppercase tracking-wide text-[#6B5B82]">
              2. Three good things today
            </p>
            {[
              { val: good1, set: setGood1, ph: 'One small win today...' },
              { val: good2, set: setGood2, ph: 'Something that felt calm...' },
              { val: good3, set: setGood3, ph: 'Someone or something good...' },
            ].map((item, idx) => (
              <input
                key={idx}
                value={item.val}
                onChange={(e) => item.set(e.target.value)}
                placeholder={item.ph}
                className="w-full rounded-xl bg-white border border-[#DED4EB] px-3 py-2 text-xs text-[#312345] outline-none placeholder:text-[#9A8CAD]"
              />
            ))}
          </div>

          {/* 3. Tomorrow's top task */}
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-[#6B5B82] mb-1">
              3. Tomorrow’s #1 task
            </p>
            <input
              value={tomorrowTask}
              onChange={(e) => setTomorrowTask(e.target.value)}
              placeholder="Pick one priority for tomorrow..."
              className="w-full rounded-xl bg-white border border-[#DED4EB] px-3 py-2 text-xs text-[#312345] outline-none placeholder:text-[#9A8CAD]"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-2xl bg-[#6B518A] text-white text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98] disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Close Day & Save'}
          </button>
        </form>
      )}
    </section>
  );
}
