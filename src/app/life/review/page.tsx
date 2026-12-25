'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Download, CheckSquare, Timer, Dumbbell, Smile, Wallet, Droplets, Flame, Footprints, Moon, Smartphone, Lightbulb } from 'lucide-react';
import { BottomNav } from '@/components/BottomNav';
import { CircularProgress } from '@/components/CircularProgress';
import { useKoraGsapEntrance } from '@/components/KoraGsapMotion';
import { db, toLocalDateStr } from '@/lib/db';
import { currencySymbol, ensureKoraProfile, estimateCaloriesFromSteps, formatLitres } from '@/lib/koraStore';
import { computeCrossPillarInsights, type CrossPillarInsight } from '@/lib/adaptiveEngine';
import { downloadMonthlyPdfReport } from '@/lib/koraPdfReport';
import { subscribeDataUpdated } from '@/lib/dataEvents';
import { appNavigate } from '@/lib/utils';
import toast from 'react-hot-toast';

interface CompareMetric {
  id: string;
  label: string;
  icon: typeof Footprints;
  color: string;
  thisWeek: number;
  lastWeek: number;
  format: (v: number) => string;
  lowerIsBetter?: boolean;
  unitHint: string;
}

function formatScreenTime(min: number): string {
  if (min <= 0) return '0m';
  const hrs = Math.floor(min / 60);
  const rem = Math.round(min % 60);
  return hrs > 0 ? `${hrs}h ${rem}m` : `${rem}m`;
}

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
  const [compare, setCompare] = useState<CompareMetric[]>([]);
  const [crossInsights, setCrossInsights] = useState<CrossPillarInsight[]>([]);
  const [selectedMetricId, setSelectedMetricId] = useState<string>('steps');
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

    const todayISO = toLocalDateStr(now);
    const cutoff = new Date(now);
    cutoff.setDate(cutoff.getDate() - 6); // last 7 calendar days: -6..0
    const cutoffISO = toLocalDateStr(cutoff);
    const prevEnd = new Date(now);
    prevEnd.setDate(prevEnd.getDate() - 7); // previous 7 days: -13..-7
    const prevEndISO = toLocalDateStr(prevEnd);
    const prevStart = new Date(now);
    prevStart.setDate(prevStart.getDate() - 13);
    const prevStartISO = toLocalDateStr(prevStart);

    Promise.all([
      ensureKoraProfile(),
      db.tasks.toArray().catch(() => []),
      db.focusSessions.toArray().catch(() => []),
      db.workouts.toArray().catch(() => []),
      db.moodEntries.toArray().catch(() => []),
      db.transactions.toArray().catch(() => []),
      db.healthLogs.toArray().catch(() => []),
    ]).then(([p, tasks, focus, workouts, moods, txs, health]) => {
      const inThisWeek = (iso: string) => iso >= cutoffISO && iso <= todayISO;
      const inLastWeek = (iso: string) => iso >= prevStartISO && iso <= prevEndISO;
      const cur = currencySymbol(p.currency);
      const latestWeightLog = health
        .filter((h) => h.weightKg && h.weightKg > 0)
        .sort((a, b) => b.date.localeCompare(a.date))[0];
      const weightKg = latestWeightLog?.weightKg || p.weightGoalKg || 68;

      const sumTxPaise = (list: typeof txs) =>
        list
          .filter((t) => t.status !== 'cancelled' && t.type !== 'credit')
          .reduce((s, t) => {
            const paise =
              t.amount_paise && Number.isFinite(t.amount_paise)
                ? Math.abs(Math.round(t.amount_paise))
                : Math.round(Math.abs(Number(t.amount || 0)) * 100);
            return s + paise;
          }, 0);

      const recentFocus = focus
        .filter((f) => f.mode === 'focus' && inThisWeek(toLocalDateStr(new Date(f.completedAt))))
        .reduce((s, f) => s + f.durationMin, 0);
      const prevFocus = focus
        .filter((f) => f.mode === 'focus' && inLastWeek(toLocalDateStr(new Date(f.completedAt))))
        .reduce((s, f) => s + f.durationMin, 0);

      const recentWorkoutsArr = workouts.filter((w) => inThisWeek(w.date));
      const prevWorkoutsArr = workouts.filter((w) => inLastWeek(w.date));
      const recentWorkouts = recentWorkoutsArr.length;

      const recentMoods = moods.filter((m) => inThisWeek(m.date));
      const moodMean = recentMoods.length
        ? recentMoods.reduce((s, m) => s + m.score, 0) / recentMoods.length
        : 0;

      const recentSpentPaise = sumTxPaise(txs.filter((t) => inThisWeek(t.date)));
      const prevSpentPaise = sumTxPaise(txs.filter((t) => inLastWeek(t.date)));
      const spentThis = Math.round(recentSpentPaise / 100);
      const spentLast = Math.round(prevSpentPaise / 100);

      const thisHealth = health.filter((h) => inThisWeek(h.date));
      const lastHealth = health.filter((h) => inLastWeek(h.date));

      const avgPositive = (arr: number[]) =>
        arr.length ? arr.reduce((s, n) => s + n, 0) / arr.length : 0;

      const waterAvg = Math.round(avgPositive(thisHealth.filter((h) => h.waterMl > 0).map((h) => h.waterMl)));
      const prevWaterAvg = Math.round(avgPositive(lastHealth.filter((h) => h.waterMl > 0).map((h) => h.waterMl)));

      const stepsAvg = Math.round(avgPositive(thisHealth.filter((h) => h.steps > 0).map((h) => h.steps)));
      const prevStepsAvg = Math.round(avgPositive(lastHealth.filter((h) => h.steps > 0).map((h) => h.steps)));

      const sleepAvg = Number(avgPositive(thisHealth.filter((h) => h.sleepHours > 0).map((h) => h.sleepHours)).toFixed(1));
      const prevSleepAvg = Number(avgPositive(lastHealth.filter((h) => h.sleepHours > 0).map((h) => h.sleepHours)).toFixed(1));

      const screenAvg = Math.round(
        avgPositive(thisHealth.filter((h) => (h.screenTimeMin || 0) > 0).map((h) => h.screenTimeMin || 0))
      );
      const prevScreenAvg = Math.round(
        avgPositive(lastHealth.filter((h) => (h.screenTimeMin || 0) > 0).map((h) => h.screenTimeMin || 0))
      );

      const calThis =
        thisHealth.reduce((s, h) => s + estimateCaloriesFromSteps(h.steps || 0, weightKg), 0) +
        recentWorkoutsArr.reduce((s, w) => s + (w.caloriesEst || 0), 0);
      const calLast =
        lastHealth.reduce((s, h) => s + estimateCaloriesFromSteps(h.steps || 0, weightKg), 0) +
        prevWorkoutsArr.reduce((s, w) => s + (w.caloriesEst || 0), 0);

      setCompare([
        {
          id: 'steps',
          label: 'Steps',
          icon: Footprints,
          color: '#1D7A5F',
          thisWeek: stepsAvg,
          lastWeek: prevStepsAvg,
          format: (v) => (v > 0 ? Math.round(v).toLocaleString() : '0'),
          unitHint: 'avg / day',
        },
        {
          id: 'calories',
          label: 'Auto Calories',
          icon: Flame,
          color: '#C0622D',
          thisWeek: calThis,
          lastWeek: calLast,
          format: (v) => `${Math.round(v).toLocaleString()} kcal`,
          unitHint: 'steps + workouts',
        },
        {
          id: 'sleep',
          label: 'Sleep',
          icon: Moon,
          color: '#6B518A',
          thisWeek: sleepAvg,
          lastWeek: prevSleepAvg,
          format: (v) => `${v.toFixed(1)} h`,
          unitHint: 'avg / night',
        },
        {
          id: 'screen',
          label: 'Screen Time',
          icon: Smartphone,
          color: '#3B628A',
          thisWeek: screenAvg,
          lastWeek: prevScreenAvg,
          format: (v) => formatScreenTime(v),
          lowerIsBetter: true,
          unitHint: 'avg / day',
        },
        {
          id: 'water',
          label: 'Water',
          icon: Droplets,
          color: '#1E7585',
          thisWeek: waterAvg,
          lastWeek: prevWaterAvg,
          format: (v) => formatLitres(v),
          unitHint: 'avg / day',
        },
        {
          id: 'focus',
          label: 'Focus',
          icon: Timer,
          color: '#B56338',
          thisWeek: recentFocus,
          lastWeek: prevFocus,
          format: (v) => `${Math.round(v)} min`,
          unitHint: 'weekly total',
        },
        {
          id: 'spend',
          label: 'Spend',
          icon: Wallet,
          color: '#2A6B4F',
          thisWeek: spentThis,
          lastWeek: spentLast,
          format: (v) => `${cur}${Math.round(v).toLocaleString()}`,
          lowerIsBetter: true,
          unitHint: 'weekly total',
        },
      ]);

      setStats({
        tasksDone: tasks.filter((t) => t.completed).length,
        tasksTotal: tasks.length,
        focusMin: recentFocus,
        workouts: recentWorkouts,
        moodAvg: moodMean > 0 ? `${moodMean.toFixed(1)}/5` : '—',
        moodPct: Math.round((moodMean / 5) * 100),
        spent: spentThis,
        waterAvg,
        stepsAvg,
        sleepAvg,
        currency: cur,
      });
    });

    computeCrossPillarInsights()
      .then((list) => setCrossInsights(list))
      .catch(() => {});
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

        {/* Interactive Weekly Comparison Card */}
        {compare.length > 0 && (() => {
          const active = compare.find((m) => m.id === selectedMetricId) || compare[0];
          const activeDiff = active.thisWeek - active.lastWeek;
          const activeGood = active.lowerIsBetter ? activeDiff <= 0 : activeDiff >= 0;
          return (
            <div className="bg-white border border-[#E3D9CA] rounded-3xl p-4 space-y-3.5" data-gsap="card">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#35261A]">This Week vs. Last Week</h2>
                  <p className="text-[11px] text-[#79624E]">Tap any row to compare details</p>
                </div>
                <div className="flex items-center gap-2.5 text-[10px] font-semibold text-[#79624E] shrink-0 pt-0.5">
                  <span className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#D8C7B6] inline-block" /> Last wk
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#2A6B4F] inline-block" /> This wk
                  </span>
                </div>
              </div>

              {/* Selected metric summary strip */}
              <div className="rounded-2xl bg-[#FAF4E8] border border-[#E8D7B8] px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-[#79624E]">
                    {active.label} · {active.unitHint}
                  </p>
                  <p className="text-xs font-bold text-[#35261A] mt-0.5 truncate">
                    {active.format(active.thisWeek)} <span className="font-normal text-[#79624E]">vs</span>{' '}
                    {active.format(active.lastWeek)}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 ${
                    activeDiff === 0
                      ? 'bg-[#EFE6DC] text-[#6F584A]'
                      : activeGood
                        ? 'bg-[#E3F1EA] text-[#1D7A5F]'
                        : 'bg-[#FBEAE7] text-[#9E3E2F]'
                  }`}
                >
                  {activeDiff === 0
                    ? 'Same'
                    : `${activeDiff > 0 ? '+' : '-'}${active.format(Math.abs(activeDiff))}`}
                </span>
              </div>

              <div className="space-y-2.5">
                {compare.map((m) => {
                  const Icon = m.icon;
                  const maxVal = Math.max(m.thisWeek, m.lastWeek, 1);
                  const thisPct = m.thisWeek > 0 ? Math.max(4, Math.round((m.thisWeek / maxVal) * 100)) : 0;
                  const lastPct = m.lastWeek > 0 ? Math.max(4, Math.round((m.lastWeek / maxVal) * 100)) : 0;
                  const selected = m.id === active.id;

                  let deltaLabel = '=';
                  let deltaGood = true;
                  if (m.lastWeek === 0 && m.thisWeek > 0) {
                    deltaLabel = 'New';
                    deltaGood = !m.lowerIsBetter;
                  } else if (m.lastWeek === 0 && m.thisWeek === 0) {
                    deltaLabel = '=';
                    deltaGood = true;
                  } else {
                    const pct = Math.round(((m.thisWeek - m.lastWeek) / m.lastWeek) * 100);
                    if (pct === 0) {
                      deltaLabel = '=';
                      deltaGood = true;
                    } else {
                      deltaLabel = `${pct > 0 ? '+' : ''}${pct}%`;
                      deltaGood = m.lowerIsBetter ? pct < 0 : pct > 0;
                    }
                  }

                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMetricId(m.id)}
                      className={`w-full text-left rounded-2xl p-2.5 border transition-colors ${
                        selected ? 'bg-[#FCF8F1] border-[#CBB591]' : 'bg-white border-[#EFE6D8]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
                            style={{ backgroundColor: '#F4EDE2' }}
                          >
                            <Icon className="w-3.5 h-3.5" style={{ color: m.color }} />
                          </span>
                          <span className="text-xs font-bold text-[#35261A] truncate">{m.label}</span>
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] font-bold text-[#35261A]">{m.format(m.thisWeek)}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              deltaLabel === '='
                                ? 'bg-[#EFE6DC] text-[#6F584A]'
                                : deltaGood
                                  ? 'bg-[#E3F1EA] text-[#1D7A5F]'
                                  : 'bg-[#FBEAE7] text-[#9E3E2F]'
                            }`}
                          >
                            {deltaLabel}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1 pl-8">
                        <div className="h-2 rounded-full bg-[#F2ECE3] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{ width: `${thisPct}%`, backgroundColor: m.color }}
                          />
                        </div>
                        <div className="h-1.5 rounded-full bg-[#F5F1EB] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#D8C7B6] transition-all duration-500"
                            style={{ width: `${lastPct}%` }}
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* Cross-Pillar Life Insights Card */}
        {crossInsights.length > 0 && (
          <div className="bg-white border border-[#E3D9CA] rounded-3xl p-4 space-y-3" data-gsap="card">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-xl bg-[#FAF0DD] text-[#9E6E2B] flex items-center justify-center">
                  <Lightbulb className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-[#35261A] leading-tight">Cross-Pillar Insights</h2>
                  <p className="text-[11px] text-[#79624E]">Patterns noticed privately on your device</p>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              {crossInsights.map((ins) => (
                <div
                  key={ins.id}
                  className="rounded-2xl border p-3 space-y-0.5"
                  style={{ backgroundColor: ins.bg, borderColor: ins.border }}
                >
                  <p className="text-xs font-bold" style={{ color: ins.color }}>
                    {ins.headline}
                  </p>
                  <p className="text-[11px] text-[#4E3B2B] leading-snug">{ins.detail}</p>
                  {ins.sampleDays > 0 && ins.category !== 'starter' && (
                    <p className="text-[9px] font-bold uppercase tracking-wide text-[#79624E] pt-0.5">
                      Based on {ins.sampleDays} logged days
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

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
