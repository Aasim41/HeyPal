'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Download, CheckSquare, Timer, Dumbbell, Smile, Wallet, Droplets } from 'lucide-react';
import { BottomNav } from '@/components/BottomNav';
import { CircularProgress } from '@/components/CircularProgress';
import { useKoraGsapEntrance } from '@/components/KoraGsapMotion';
import { db, toLocalDateStr } from '@/lib/db';
import { currencySymbol, ensureKoraProfile, formatLitres } from '@/lib/koraStore';
import { downloadMonthlyPdfReport } from '@/lib/koraPdfReport';
import { subscribeDataUpdated } from '@/lib/dataEvents';
import { appNavigate } from '@/lib/utils';
import toast from 'react-hot-toast';

export default function WeeklyReviewPage() {
  const [stats, setStats] = useState({
    tasksDone: 0,
    tasksTotal: 0,
    focusMin: 0,
    workouts: 0,
    moodAvg: '—',
    moodPct: 0,
    spent: 0,
    waterAvg: 0,
    stepsAvg: 0,
    sleepAvg: 0,
    currency: '₹',
  });
  const [exporting, setExporting] = useState(false);
  const [yearInfo, setYearInfo] = useState<{ year: number; pct: number; daysLeft: number } | null>(null);
  const scopeRef = useKoraGsapEntrance([]);

  const loadStats = useCallback(() => {
    const now = new Date();
    const year = now.getFullYear();
    const start = new Date(year, 0, 1);
    const end = new Date(year + 1, 0, 1);
    const totalDays = Math.round((end.getTime() - start.getTime()) / 86400000);
    const elapsed = Math.min(totalDays, Math.max(1, Math.floor((now.getTime() - start.getTime()) / 86400000) + 1));
    setYearInfo({
      year,
      pct: Math.round((elapsed / totalDays) * 100),
      daysLeft: Math.max(0, totalDays - elapsed),
    });

    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 6); // last 7 calendar days including today
    const cutoffISO = toLocalDateStr(cutoff);

    Promise.all([
      ensureKoraProfile(),
      db.tasks.toArray().catch(() => []),
      db.focusSessions.toArray().catch(() => []),
      db.workouts.toArray().catch(() => []),
      db.moodEntries.toArray().catch(() => []),
      db.transactions.toArray().catch(() => []),
      db.healthLogs.toArray().catch(() => []),
    ]).then(([p, tasks, focus, workouts, moods, txs, health]) => {
      const recentFocus = focus
        .filter((f) => f.mode === 'focus' && toLocalDateStr(new Date(f.completedAt)) >= cutoffISO)
        .reduce((s, f) => s + f.durationMin, 0);
      const recentWorkouts = workouts.filter((w) => w.date >= cutoffISO).length;
      const recentMoods = moods.filter((m) => m.date >= cutoffISO);
      const moodMean = recentMoods.length
        ? recentMoods.reduce((s, m) => s + m.score, 0) / recentMoods.length
        : 0;
      const recentSpentPaise = txs
        .filter((t) => t.date >= cutoffISO && t.status !== 'cancelled' && t.type !== 'credit')
        .reduce((s, t) => {
          const paise =
            t.amount_paise && Number.isFinite(t.amount_paise)
              ? Math.abs(Math.round(t.amount_paise))
              : Math.round(Math.abs(Number(t.amount || 0)) * 100);
          return s + paise;
        }, 0);
      const recentWaterLogs = health.filter((h) => h.date >= cutoffISO && h.waterMl > 0);
      const waterAvg = recentWaterLogs.length
        ? Math.round(recentWaterLogs.reduce((s, h) => s + h.waterMl, 0) / recentWaterLogs.length)
        : 0;
      const recentStepsLogs = health.filter((h) => h.date >= cutoffISO && h.steps > 0);
      const stepsAvg = recentStepsLogs.length
        ? Math.round(recentStepsLogs.reduce((s, h) => s + h.steps, 0) / recentStepsLogs.length)
        : 0;
      const recentSleepLogs = health.filter((h) => h.date >= cutoffISO && h.sleepHours > 0);
      const sleepAvg = recentSleepLogs.length
        ? Number((recentSleepLogs.reduce((s, h) => s + h.sleepHours, 0) / recentSleepLogs.length).toFixed(1))
        : 0;

      setStats({
        tasksDone: tasks.filter((t) => t.completed).length,
        tasksTotal: tasks.length,
        focusMin: recentFocus,
        workouts: recentWorkouts,
        moodAvg: moodMean > 0 ? `${moodMean.toFixed(1)}/5` : '—',
        moodPct: Math.round((moodMean / 5) * 100),
        spent: Math.round(recentSpentPaise / 100),
        waterAvg,
        stepsAvg,
        sleepAvg,
        currency: currencySymbol(p.currency),
      });
    });
  }, []);

  useEffect(() => {
    loadStats();
    return subscribeDataUpdated(() => loadStats());
  }, [loadStats]);

  const handlePdf = async () => {
    setExporting(true);
    try {
      await downloadMonthlyPdfReport();
      toast.success('Monthly PDF report downloaded');
    } catch {
      toast.error('Could not generate PDF report');
    } finally {
      setExporting(false);
    }
  };

  const items = [
    { label: 'Tasks Done', value: `${stats.tasksDone}/${stats.tasksTotal}`, icon: CheckSquare, pct: stats.tasksTotal ? Math.round((stats.tasksDone / stats.tasksTotal) * 100) : 0, color: '#3B628A' },
    { label: 'Focus Time', value: `${stats.focusMin} min`, icon: Timer, pct: Math.min(100, Math.round((stats.focusMin / 150) * 100)), color: '#B56338' },
    { label: 'Workouts', value: `${stats.workouts} sessions`, icon: Dumbbell, pct: Math.min(100, stats.workouts * 25), color: '#1D7A5F' },
    { label: 'Mood Average', value: stats.moodAvg, icon: Smile, pct: stats.moodPct, color: '#6B518A' },
    { label: 'Avg Water', value: formatLitres(stats.waterAvg), icon: Droplets, pct: Math.min(100, Math.round((stats.waterAvg / 2500) * 100)), color: '#1E7585' },
    { label: '7-Day Spend', value: `${stats.currency}${stats.spent.toLocaleString()}`, icon: Wallet, pct: Math.min(100, stats.spent > 0 ? 60 : 0), color: '#2A6B4F' },
  ];

  return (
    <div ref={scopeRef} className="min-h-screen bg-[#F7ECD4] text-[#3B2A14] pb-28">
      <header className="sticky top-0 z-30 bg-[#F0E1C0] border-b border-[#DFCB9E] px-5 pt-5 pb-3.5 safe-pt flex items-center gap-3">
        <button type="button" onClick={() => appNavigate('/life/')} className="w-9 h-9 rounded-full bg-white border border-[#E8D7B8] flex items-center justify-center text-[#9E6E2B] active:scale-95" aria-label="Back to Life">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h1 className="font-display font-bold text-xl text-[#35261A]">Weekly Review</h1>
          <p className="text-xs text-[#79624E]">Last 7 days in one clear summary</p>
        </div>
      </header>

      <main className="px-4 pt-4 space-y-4">
        {/* Year Progress Flat Card */}
        {yearInfo && (
          <div className="bg-white border border-[#E8D7B8] rounded-3xl p-4 space-y-2" data-gsap="card">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#3B2A14]">{yearInfo.year} Progress</span>
              <span className="text-xs font-bold text-[#9E6E2B]">{yearInfo.pct}% • {yearInfo.daysLeft} days left</span>
            </div>
            <div className="h-2.5 rounded-full bg-[#F5EAD3] overflow-hidden">
              <div className="h-full rounded-full bg-[#9E6E2B] transition-all duration-500" style={{ width: `${yearInfo.pct}%` }} />
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.label} data-gsap="card" className="bg-white border border-[#E3D9CA] rounded-3xl p-4 flex flex-col items-center text-center gap-2">
                <CircularProgress value={item.pct} size={66} strokeWidth={6} color={item.color} trackColor="#EFE8DD">
                  <Icon className="w-5 h-5" style={{ color: item.color }} />
                </CircularProgress>
                <p className="text-sm font-bold text-[#35261A]">{item.value}</p>
                <p className="text-[11px] text-[#79624E]">{item.label}</p>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-3" data-gsap="card">
          <div className="bg-white border border-[#E3D9CA] rounded-2xl px-4 py-3 text-center">
            <p className="text-sm font-bold text-[#1D7A5F]">{stats.stepsAvg > 0 ? stats.stepsAvg.toLocaleString() : '—'}</p>
            <p className="text-[11px] text-[#79624E]">Avg steps / day</p>
          </div>
          <div className="bg-white border border-[#E3D9CA] rounded-2xl px-4 py-3 text-center">
            <p className="text-sm font-bold text-[#6B518A]">{stats.sleepAvg > 0 ? `${stats.sleepAvg} hrs` : '—'}</p>
            <p className="text-[11px] text-[#79624E]">Avg sleep / night</p>
          </div>
        </div>

        <div className="bg-white border border-[#E3D9CA] rounded-3xl p-4 space-y-3" data-gsap="card">
          <h2 className="text-sm font-bold text-[#35261A]">Monthly PDF Statement</h2>
          <p className="text-xs text-[#79624E]">
            Export a clean printable PDF combining your monthly money summary, health averages, workouts, focus time, and mood score.
          </p>
          <button
            type="button"
            onClick={handlePdf}
            disabled={exporting}
            className="w-full py-3 rounded-2xl bg-[#4E3B2B] text-white text-xs font-bold flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            {exporting ? 'Generating PDF...' : 'Download Monthly PDF'}
          </button>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
