'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Plus,
  Trash2,
  Droplets,
  Moon,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { BottomNav } from '@/components/BottomNav';
import { ClockTimePicker } from '@/components/ClockTimePicker';
import { useKoraGsapEntrance } from '@/components/KoraGsapMotion';
import {
  db,
  generateId,
  nowISO,
  todayISO,
  type DBKoraProfile,
  type DBReminder,
  type ReminderCategory,
} from '@/lib/db';
import { ensureKoraProfile, updateKoraProfile } from '@/lib/koraStore';
import {
  cancelNotificationById,
  formatTriggerPreview,
  getKoraNotificationPermissionState,
  makeNumericId,
  requestKoraNotificationPermission,
  scheduleSleepWindDown,
  scheduleSmartWaterReminders,
  scheduleUserReminder,
} from '@/lib/koraNotifications';
import { appNavigate } from '@/lib/utils';
import toast from 'react-hot-toast';

const CATEGORIES: Array<{ id: ReminderCategory; label: string }> = [
  { id: 'custom', label: 'General' },
  { id: 'water', label: 'Water' },
  { id: 'medicine', label: 'Medicine' },
  { id: 'habit', label: 'Habit' },
  { id: 'task', label: 'Task' },
  { id: 'bill', label: 'Bill' },
];

const REPEATS: Array<{ id: DBReminder['repeat']; label: string }> = [
  { id: 'none', label: 'Once' },
  { id: 'daily', label: 'Daily' },
  { id: 'weekdays', label: 'Weekdays' },
  { id: 'weekly', label: 'Weekly' },
];

const ADVANCE_OPTIONS = [
  { mins: 0, label: 'At time' },
  { mins: 5, label: '5m before' },
  { mins: 10, label: '10m before' },
  { mins: 15, label: '15m before' },
  { mins: 30, label: '30m before' },
  { mins: 60, label: '1h before' },
];

export default function RemindersPage() {
  const [profile, setProfile] = useState<DBKoraProfile | null>(null);
  const [reminders, setReminders] = useState<DBReminder[]>([]);

  // Minimal clean alarm-style reminder form
  const [title, setTitle] = useState('');
  const [timeHHMM, setTimeHHMM] = useState('09:00');
  const [advanceMinutes, setAdvanceMinutes] = useState(0);
  const [repeat, setRepeat] = useState<DBReminder['repeat']>('none');
  const [dateISO, setDateISO] = useState(todayISO());
  const [category, setCategory] = useState<ReminderCategory>('custom');
  const [note, setNote] = useState('');
  const [permState, setPermState] = useState<'granted' | 'denied' | 'prompt' | 'unsupported'>('prompt');

  const scopeRef = useKoraGsapEntrance([]);

  const load = useCallback(async () => {
    const [p, list, state] = await Promise.all([
      ensureKoraProfile(),
      db.reminders.orderBy('created_at').reverse().toArray().catch(() => []),
      getKoraNotificationPermissionState(),
    ]);
    setProfile(p);
    setReminders(list);
    setPermState(state);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleAddReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error('Please enter a reminder title.');
      return;
    }
    const notifId = makeNumericId();
    const rem: DBReminder = {
      id: generateId(),
      title: title.trim(),
      timeHHMM,
      dateISO: repeat === 'none' ? dateISO : undefined,
      remindAt: new Date(`${dateISO}T${timeHHMM}:00`).toISOString(),
      repeat,
      advanceMinutes,
      category,
      enabled: true,
      note: note.trim() || undefined,
      notifId,
      completed: false,
      created_at: nowISO(),
    };
    await db.reminders.put(rem);
    await scheduleUserReminder(rem);
    setTitle('');
    setNote('');
    toast.success('Reminder scheduled');
    load();
  };

  const toggleReminder = async (rem: DBReminder) => {
    const nextEnabled = rem.enabled === false;
    const updated: DBReminder = { ...rem, enabled: nextEnabled };
    await db.reminders.put(updated);
    if (nextEnabled) await scheduleUserReminder(updated);
    else await cancelNotificationById(updated.notifId);
    load();
  };

  const deleteReminder = async (rem: DBReminder) => {
    await cancelNotificationById(rem.notifId);
    await db.reminders.delete(rem.id);
    load();
  };

  const handleWaterToggle = async () => {
    if (!profile) return;
    const next = !profile.waterRemindersEnabled;
    if (next) await requestKoraNotificationPermission();
    const updated = await updateKoraProfile({ waterRemindersEnabled: next });
    const count = await scheduleSmartWaterReminders(updated);
    setProfile(updated);
    toast.success(next ? `Scheduled ${count} water reminders between ${updated.wakeTime} and ${updated.sleepTime}` : 'Water reminders turned off');
  };

  const handleWaterInterval = async (hours: number) => {
    if (!profile) return;
    const updated = await updateKoraProfile({ waterIntervalHours: hours });
    const count = await scheduleSmartWaterReminders(updated);
    setProfile(updated);
    if (updated.waterRemindersEnabled) toast.success(`Updated to every ${hours}h (${count} nudges/day)`);
  };

  const handleSleepToggle = async () => {
    if (!profile) return;
    const next = !profile.sleepWindDownReminder;
    const updated = await updateKoraProfile({ sleepWindDownReminder: next });
    await scheduleSleepWindDown(updated);
    setProfile(updated);
    toast.success(next ? 'Bedtime wind-down reminder enabled' : 'Wind-down reminder off');
  };

  const handleEnableAlerts = async () => {
    const ok = await requestKoraNotificationPermission();
    const state = await getKoraNotificationPermissionState();
    setPermState(state);
    if (ok) {
      if (profile) {
        await scheduleSmartWaterReminders(profile);
        await scheduleSleepWindDown(profile);
      }
      toast.success('Notifications enabled');
    } else {
      toast.error('Please allow notifications in your phone settings.');
    }
  };

  return (
    <div ref={scopeRef} className="min-h-screen bg-[#F1F6F6] text-[#1D393B] pb-28">
      <header className="sticky top-0 z-30 bg-[#F1F6F6] border-b border-[#CFE0E0] px-5 pt-5 pb-3.5 safe-pt flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => appNavigate('/life/')}
            className="w-9 h-9 rounded-full bg-white border border-[#C6DBDB] flex items-center justify-center text-[#2A585A] active:scale-95"
            aria-label="Back to Life"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-display font-bold text-xl text-[#1D393B]">Reminders &amp; Alarms</h1>
            <p className="text-xs text-[#4C7072]">Rings at or before scheduled time</p>
          </div>
        </div>
        {permState === 'granted' ? (
          <span className="px-3 py-1.5 rounded-full bg-[#E3F0EC] border border-[#BFD9D1] text-[11px] font-bold text-[#255244]">
            Alerts On
          </span>
        ) : (
          <button
            type="button"
            onClick={handleEnableAlerts}
            className="px-3 py-1.5 rounded-full bg-[#2A585A] text-[11px] font-bold text-white active:scale-95"
          >
            Enable Alerts
          </button>
        )}
      </header>

      <main className="px-4 pt-4 space-y-4">
        {/* New Reminder Form — Minimal, Clean Fields */}
        <form onSubmit={handleAddReminder} className="bg-white border border-[#CFE0E0] rounded-3xl p-4 space-y-3" data-gsap="card">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#2A585A]" />
            <h2 className="text-sm font-bold text-[#1D393B]">New Reminder</h2>
          </div>

          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What should I remind you about?"
            className="w-full rounded-xl bg-[#F2F7F7] border border-[#CFE0E0] px-3.5 py-2.5 text-sm text-[#1D393B] outline-none"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <ClockTimePicker label="Time" value={timeHHMM} onChange={setTimeHHMM} accentColor="#2A585A" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[#4C7072] block mb-1">Repeat</label>
              <select
                value={repeat}
                onChange={(e) => setRepeat(e.target.value as DBReminder['repeat'])}
                className="w-full rounded-xl bg-[#F2F7F7] border border-[#CFE0E0] px-3 py-3 text-sm font-semibold text-[#1D393B] outline-none"
              >
                {REPEATS.map((r) => (
                  <option key={r.id} value={r.id}>{r.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {repeat === 'none' ? (
              <div>
                <label className="text-[11px] font-semibold text-[#4C7072] block mb-1">Date</label>
                <input
                  type="date"
                  value={dateISO}
                  onChange={(e) => setDateISO(e.target.value)}
                  className="w-full rounded-xl bg-[#F2F7F7] border border-[#CFE0E0] px-3 py-2 text-xs text-[#1D393B] outline-none"
                />
              </div>
            ) : (
              <div>
                <label className="text-[11px] font-semibold text-[#4C7072] block mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ReminderCategory)}
                  className="w-full rounded-xl bg-[#F2F7F7] border border-[#CFE0E0] px-3 py-2 text-xs text-[#1D393B] outline-none"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="text-[11px] font-semibold text-[#4C7072] block mb-1">Short note (optional)</label>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Extra detail"
                className="w-full rounded-xl bg-[#F2F7F7] border border-[#CFE0E0] px-3 py-2 text-xs text-[#1D393B] outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#4C7072]">
              <span>Alarm rings</span>
              <span className="text-[#2A585A] font-bold">
                {formatTriggerPreview(timeHHMM, advanceMinutes)}
              </span>
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {ADVANCE_OPTIONS.map((opt) => (
                <button
                  key={opt.mins}
                  type="button"
                  onClick={() => setAdvanceMinutes(opt.mins)}
                  className={`px-2.5 py-1.5 rounded-full text-[11px] font-bold border ${
                    advanceMinutes === opt.mins
                      ? 'bg-[#2A585A] border-[#2A585A] text-white'
                      : 'bg-[#F2F7F7] border-[#CFE0E0] text-[#2A585A]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-2xl bg-[#2A585A] text-white text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" /> Set Alarm Reminder
          </button>
        </form>

        {/* Smart Water Reminders */}
        {profile && (
          <div className="bg-white border border-[#CFE0E0] rounded-3xl p-4 space-y-3" data-gsap="card">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#E5F0F0] flex items-center justify-center text-[#2A585A]">
                  <Droplets className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#1D393B]">Automatic Quick Check-Ins</h3>
                  <p className="text-[11px] text-[#4C7072]">
                    Action buttons for water, mood, steps &amp; sleep between {profile.wakeTime || '07:00'}–{profile.sleepTime || '23:00'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleWaterToggle}
                className={`w-11 h-6 rounded-full p-0.5 transition-colors ${profile.waterRemindersEnabled ? 'bg-[#2A585A]' : 'bg-[#C4D4D4]'}`}
                aria-label="Toggle water reminders"
              >
                <div className={`w-5 h-5 rounded-full bg-white transition-transform ${profile.waterRemindersEnabled ? 'translate-x-5' : ''}`} />
              </button>
            </div>
            <div className="flex gap-2">
              {[1, 2, 3].map((hrs) => (
                <button
                  key={hrs}
                  type="button"
                  onClick={() => handleWaterInterval(hrs)}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold border ${
                    (profile.waterIntervalHours || 2) === hrs
                      ? 'bg-[#2A585A] border-[#2A585A] text-white'
                      : 'bg-[#F2F7F7] border-[#CFE0E0] text-[#2A585A]'
                  }`}
                >
                  Every {hrs}h
                </button>
              ))}
            </div>

            <div className="pt-2 border-t border-[#E4EEEE] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Moon className="w-4 h-4 text-[#2A585A]" />
                <div>
                  <p className="text-xs font-bold text-[#1D393B]">Sleep Wind-Down Alert</p>
                  <p className="text-[11px] text-[#4C7072]">30 min before {profile.sleepTime || '23:00'}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSleepToggle}
                className={`w-11 h-6 rounded-full p-0.5 transition-colors ${profile.sleepWindDownReminder ? 'bg-[#2A585A]' : 'bg-[#C4D4D4]'}`}
                aria-label="Toggle sleep wind-down reminder"
              >
                <div className={`w-5 h-5 rounded-full bg-white transition-transform ${profile.sleepWindDownReminder ? 'translate-x-5' : ''}`} />
              </button>
            </div>
          </div>
        )}

        {/* Saved Reminders List */}
        <div className="space-y-2.5" data-gsap="card">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#4C7072] px-1">
            Your Reminders ({reminders.length})
          </h3>
          {reminders.length === 0 ? (
            <div className="bg-white border border-[#CFE0E0] rounded-2xl p-5 text-center text-xs text-[#4C7072]">
              No reminders set yet. Add your first one above.
            </div>
          ) : (
            reminders.map((rem) => {
              const on = rem.enabled !== false;
              return (
                <div key={rem.id} className="bg-white border border-[#CFE0E0] rounded-2xl p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${on ? 'text-[#2A585A]' : 'text-[#A0B8B8]'}`} />
                      <p className={`text-sm font-bold truncate ${on ? 'text-[#1D393B]' : 'text-[#7A9496] line-through'}`}>
                        {rem.title}
                      </p>
                    </div>
                    <p className="text-[11px] text-[#4C7072] mt-0.5 flex items-center gap-1.5 flex-wrap">
                      <Clock className="w-3 h-3" />
                      <span>
                        {rem.advanceMinutes
                          ? `Rings ${formatTriggerPreview(rem.timeHHMM, rem.advanceMinutes)} (${rem.advanceMinutes}m before ${formatTriggerPreview(rem.timeHHMM, 0)})`
                          : formatTriggerPreview(rem.timeHHMM, 0)}
                      </span>
                      <span>• {rem.repeat === 'none' ? rem.dateISO || 'Once' : rem.repeat}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleReminder(rem)}
                      className={`w-10 h-5 rounded-full p-0.5 transition-colors ${on ? 'bg-[#2A585A]' : 'bg-[#C4D4D4]'}`}
                      aria-label="Toggle reminder"
                    >
                      <div className={`w-4 h-4 rounded-full bg-white transition-transform ${on ? 'translate-x-5' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteReminder(rem)}
                      className="p-1.5 text-[#7A9496] hover:text-[#8B3A3A]"
                      aria-label="Delete reminder"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
