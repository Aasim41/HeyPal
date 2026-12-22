'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Calendar, Plus, Trash2 } from 'lucide-react';
import { BottomNav } from '@/components/BottomNav';
import { useKoraGsapEntrance } from '@/components/KoraGsapMotion';
import { db, generateId, nowISO, todayISO, type DBCycleLog, type DBKoraProfile } from '@/lib/db';
import { ensureKoraProfile, updateKoraProfile } from '@/lib/koraStore';
import { appNavigate } from '@/lib/utils';
import toast from 'react-hot-toast';

const SYMPTOMS = ['Cramps', 'Fatigue', 'Headache', 'Mood change', 'Bloating', 'Back pain', 'Fine'];

export default function CyclePage() {
  const [profile, setProfile] = useState<DBKoraProfile | null>(null);
  const [logs, setLogs] = useState<DBCycleLog[]>([]);
  const [startDate, setStartDate] = useState(todayISO());
  const [flow, setFlow] = useState<'light' | 'medium' | 'heavy'>('medium');
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [cycleLen, setCycleLen] = useState('28');
  const scopeRef = useKoraGsapEntrance([]);

  const load = useCallback(async () => {
    const p = await ensureKoraProfile();
    if (p.gender !== 'female') {
      appNavigate('/life/health/', { replace: true });
      return;
    }
    const list = await db.cycleLogs.orderBy('startDate').reverse().toArray().catch(() => []);
    setProfile(p);
    setLogs(list);
    setCycleLen(String(p.cycleLengthDays || 28));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleLog = async (e: React.FormEvent) => {
    e.preventDefault();
    await db.cycleLogs.put({
      id: generateId(),
      startDate,
      flow,
      symptoms,
      created_at: nowISO(),
    });
    const latest = await db.cycleLogs.orderBy('startDate').reverse().first().catch(() => undefined);
    if (latest?.startDate) {
      await updateKoraProfile({ lastPeriodStartDate: latest.startDate, periodTrackerEnabled: true });
    }
    setSymptoms([]);
    toast.success('Cycle entry saved');
    load();
  };

  const handleSaveLen = async () => {
    const val = Math.max(20, Math.min(45, parseInt(cycleLen, 10) || 28));
    const updated = await updateKoraProfile({ cycleLengthDays: val, periodTrackerEnabled: true });
    setProfile(updated);
    toast.success(`Cycle length set to ${val} days`);
  };

  // Prediction calculation
  const lastLog = logs[0];
  const nextPredicted = (() => {
    if (!lastLog) return null;
    const [y, m, d] = lastLog.startDate.slice(0, 10).split('-').map((n) => parseInt(n, 10));
    if (!y || !m || !d) return null;
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + (profile?.cycleLengthDays || 28));
    return dt;
  })();
  const todayMidnight = (() => {
    const t = new Date();
    return new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime();
  })();
  const daysUntil = nextPredicted
    ? Math.round((nextPredicted.getTime() - todayMidnight) / 86400000)
    : null;

  // Current month calendar dots
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const loggedDays = new Set(
    logs.filter((l) => l.startDate.startsWith(`${year}-${String(month + 1).padStart(2, '0')}`)).map((l) => parseInt(l.startDate.slice(8), 10))
  );
  const predictedDay =
    nextPredicted && nextPredicted.getFullYear() === year && nextPredicted.getMonth() === month
      ? nextPredicted.getDate()
      : null;

  return (
    <div ref={scopeRef} className="min-h-screen bg-[#F7E6EC] text-[#3F2029] pb-28">
      <header className="sticky top-0 z-30 bg-[#F0D8E0] border-b border-[#E2C2CE] px-5 pt-5 pb-3.5 safe-pt flex items-center gap-3">
        <button type="button" onClick={() => appNavigate('/life/')} className="w-9 h-9 rounded-full bg-white border border-[#E8D1D5] flex items-center justify-center text-[#7C4251] active:scale-95" aria-label="Back to Life">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h1 className="font-display font-bold text-xl text-[#3F2029]">Cycle Tracker</h1>
          <p className="text-xs text-[#7C5660]">Simple calendar prediction and symptom log</p>
        </div>
      </header>

      <main className="px-4 pt-4 space-y-4">
        {/* Prediction Banner */}
        <div className="bg-white border border-[#E8D1D5] rounded-3xl p-4 space-y-2" data-gsap="card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#7C4251] flex items-center gap-1.5">
              <Calendar className="w-4 h-4" /> Next Estimate
            </span>
            <div className="flex items-center gap-1.5">
              <input type="number" value={cycleLen} onChange={(e) => setCycleLen(e.target.value)} className="w-12 rounded-lg bg-[#FAF2F3] border border-[#E8D1D5] px-2 py-1 text-xs font-bold text-center text-[#3F2029] outline-none" />
              <button type="button" onClick={handleSaveLen} className="text-[11px] font-bold text-[#7C4251]">days</button>
            </div>
          </div>
          {nextPredicted ? (
            <p className="font-display font-bold text-lg text-[#3F2029]">
              {nextPredicted.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
              <span className="text-xs font-medium text-[#7C5660] ml-2">
                ({daysUntil !== null && daysUntil >= 0 ? `in ${daysUntil} days` : 'check & log'})
              </span>
            </p>
          ) : (
            <p className="text-xs text-[#7C5660]">Log your last start date below to see predictions.</p>
          )}

          {/* Month Calendar */}
          <div className="grid grid-cols-7 gap-1 pt-2">
            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
              const isLogged = loggedDays.has(day);
              const isPred = predictedDay === day;
              return (
                <div
                  key={day}
                  className={`h-8 rounded-lg flex items-center justify-center text-[11px] font-semibold border ${
                    isLogged
                      ? 'bg-[#7C4251] text-white border-[#7C4251]'
                      : isPred
                      ? 'bg-[#F3E1E4] text-[#7C4251] border-[#7C4251] border-dashed'
                      : 'bg-[#FAF2F3] text-[#5C3A43] border-transparent'
                  }`}
                >
                  {day}
                </div>
              );
            })}
          </div>
        </div>

        {/* Log Form */}
        <form onSubmit={handleLog} className="bg-white border border-[#E8D1D5] rounded-3xl p-4 space-y-3" data-gsap="card">
          <h2 className="text-sm font-bold text-[#3F2029]">Log Start Date</h2>
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full rounded-xl bg-[#FAF2F3] border border-[#E8D1D5] px-3 py-2 text-xs text-[#3F2029] outline-none" />
          <div className="grid grid-cols-3 gap-2">
            {(['light', 'medium', 'heavy'] as const).map((f) => (
              <button key={f} type="button" onClick={() => setFlow(f)} className={`py-2 rounded-xl text-xs font-bold capitalize border ${flow === f ? 'bg-[#7C4251] border-[#7C4251] text-white' : 'bg-[#FAF2F3] border-[#E8D1D5] text-[#6E4450]'}`}>
                {f}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SYMPTOMS.map((s) => (
              <button key={s} type="button" onClick={() => setSymptoms((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]))} className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${symptoms.includes(s) ? 'bg-[#7C4251] border-[#7C4251] text-white' : 'bg-[#FAF2F3] border-[#E8D1D5] text-[#6E4450]'}`}>
                {s}
              </button>
            ))}
          </div>
          <button type="submit" className="w-full py-2.5 rounded-2xl bg-[#7C4251] text-white text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98]">
            <Plus className="w-4 h-4" /> Save Entry
          </button>
        </form>

        {/* History */}
        <div className="space-y-2" data-gsap="card">
          {logs.map((l) => (
            <div key={l.id} className="bg-white border border-[#E8D1D5] rounded-2xl p-3.5 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-[#3F2029]">{l.startDate} • {l.flow} flow</p>
                {l.symptoms.length > 0 && <p className="text-[11px] text-[#7C5660] mt-0.5">{l.symptoms.join(', ')}</p>}
              </div>
              <button type="button" onClick={async () => {
                await db.cycleLogs.delete(l.id);
                const latest = await db.cycleLogs.orderBy('startDate').reverse().first().catch(() => undefined);
                await updateKoraProfile({ lastPeriodStartDate: latest?.startDate });
                load();
              }} className="p-1.5 text-[#9B7580] hover:text-[#8B3A3A]" aria-label="Delete entry">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
