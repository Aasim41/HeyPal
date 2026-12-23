'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Settings,
  Wallet,
  HeartPulse,
  Timer,
  BookOpen,
  Flame,
  Plus,
  CheckSquare,
  ChevronRight,
  CalendarClock,
  Bell,
  Droplets,
  Check,
  Smile,
  Meh,
  Frown,
  Sun,
  Moon,
  MessageCircle,
  Footprints,
  X,
} from 'lucide-react';
import { BottomNav } from '@/components/BottomNav';
import { KoraAvatar } from '@/components/KoraAvatar';
import { CircularProgress } from '@/components/CircularProgress';
import { DynamicSkyBanner, getDayPhase, PHASE_THEMES } from '@/components/DynamicSkyBanner';
import { useKoraGsapEntrance } from '@/components/KoraGsapMotion';
import {
  addWater,
  awardXp,
  computeLevelFromXp,
  computePersonalizedPlan,
  ensureKoraProfile,
  formatLitres,
  getMoneySnapshot,
  getTodayHealthLog,
  isOnboardingDoneSync,
  type MoneySnapshot,
} from '@/lib/koraStore';
import { syncKoraWidgetSnapshot } from '@/lib/koraWidgetBridge';
import {
  db,
  generateId,
  nowISO,
  todayISO,
  type DBHabit,
  type DBHealthLog,
  type DBKoraProfile,
  type DBTask,
  type KoraMoodState,
} from '@/lib/db';
import { getProactiveFollowUp } from '@/lib/koraCompanionEngine';
import { emitDataUpdated, subscribeDataUpdated } from '@/lib/dataEvents';
import { executeVoiceQuickAdd } from '@/lib/voiceQuickAdd';
import { VoiceMicButton } from '@/components/VoiceMicButton';
import { appNavigate } from '@/lib/utils';
import toast from 'react-hot-toast';

const MOOD_CHOICES = [
  { score: 5, label: 'Great', mood: 'excited' as KoraMoodState, icon: Sun, color: '#C97A1D', bg: '#FFF3E0', border: '#F0CFA0' },
  { score: 4, label: 'Good', mood: 'happy' as KoraMoodState, icon: Smile, color: '#1D7A5F', bg: '#E6F5EF', border: '#BFE2D5' },
  { score: 3, label: 'Okay', mood: 'calm' as KoraMoodState, icon: Meh, color: '#2E6FA3', bg: '#EBF4FB', border: '#C2DDF2' },
  { score: 2, label: 'Low', mood: 'calm' as KoraMoodState, icon: Frown, color: '#824B7C', bg: '#F6EEF5', border: '#E0CBE0' },
];

type MoodSlot = 'morning' | 'afternoon' | 'evening';

function getMoodSlot(hour: number): MoodSlot {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  return 'evening';
}

function moodColorByScore(score: number): string {
  if (score >= 5) return '#C97A1D';
  if (score === 4) return '#1D7A5F';
  if (score === 3) return '#2E6FA3';
  return '#824B7C';
}

const DAILY_LINES = [
  'Small consistent days shape big years.',
  'Finish one calm thing before opening the next.',
  'Rest is part of progress, not a pause from it.',
  'Your pace today is enough.',
  'Clear plans keep a quiet mind.',
  'Notice one thing that went right today.',
  'Steady habits beat intense sprints.',
];

const COMPANION_TAPS = [
  'Right here with you. Keep going at your pace.',
  'Small steady steps beat big stressful sprints.',
  'Proud of you for showing up today.',
  'One calm action at a time is plenty.',
];

export default function KoraHomePage() {
  const [profile, setProfile] = useState<DBKoraProfile | null>(null);
  const [health, setHealth] = useState<DBHealthLog | null>(null);
  const [money, setMoney] = useState<MoneySnapshot | null>(null);
  const [openTasks, setOpenTasks] = useState<DBTask[]>([]);
  const [doneTasksCount, setDoneTasksCount] = useState(0);
  const [totalTasksCount, setTotalTasksCount] = useState(0);
  const [habits, setHabits] = useState<DBHabit[]>([]);
  const [todayFocusMin, setTodayFocusMin] = useState(0);
  const [slotMoods, setSlotMoods] = useState<Partial<Record<MoodSlot, number>>>({});
  const [mood, setMood] = useState<KoraMoodState>('happy');
  const [tapLine, setTapLine] = useState<string | null>(null);
  const [proactiveLine, setProactiveLine] = useState<string | null>(null);
  const [recapOpen, setRecapOpen] = useState(false);

  const scopeRef = useKoraGsapEntrance([Boolean(profile)]);
  const now = new Date();
  const phase = getDayPhase(now.getHours());
  const theme = PHASE_THEMES[phase];
  const currentSlot = getMoodSlot(now.getHours());
  const currentSlotLogged = Boolean(slotMoods[currentSlot]);
  const dateTag = now.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase();

  const loadAll = useCallback(async () => {
    const p = await ensureKoraProfile();
    if (!p.onboardingCompleted && !isOnboardingDoneSync()) {
      appNavigate('/onboarding/', { replace: true });
      return;
    }
    const today = todayISO();
    const [h, m, allTasks, allHabits, focusList, todayMoods] = await Promise.all([
      getTodayHealthLog(),
      getMoneySnapshot(),
      db.tasks.toArray().catch(() => []),
      db.habits.toArray().catch(() => []),
      db.focusSessions.toArray().catch(() => []),
      db.moodEntries.where('date').equals(today).toArray().catch(() => []),
    ]);

    const open = allTasks.filter((t) => !t.completed);
    const done = allTasks.length - open.length;
    const focusToday = focusList
      .filter((f) => f.mode === 'focus' && f.completedAt.startsWith(today))
      .reduce((s, f) => s + f.durationMin, 0);

    const bySlot: Partial<Record<MoodSlot, number>> = {};
    for (const entry of todayMoods) {
      bySlot[getMoodSlot(new Date(entry.created_at).getHours())] = entry.score;
    }

    setProfile(p);
    setHealth(h);
    setMoney(m);
    setOpenTasks(open);
    setDoneTasksCount(done);
    setTotalTasksCount(allTasks.length);
    setHabits(allHabits);
    setTodayFocusMin(focusToday);
    setSlotMoods(bySlot);
    getProactiveFollowUp(p).then((fu) => setProactiveLine(fu?.text || null)).catch(() => {});
    syncKoraWidgetSnapshot();

    const hr = new Date().getHours();
    const sleepHr = parseInt((p.sleepTime || '23:00').split(':')[0], 10) || 23;
    if (hr >= sleepHr || hr < 5) setMood('sleepy');
    else if (open.length === 0 && h.waterMl >= (p.waterGoalMl || 2500)) setMood('proud');
    else setMood('happy');
  }, []);

  useEffect(() => {
    loadAll();
    return subscribeDataUpdated(() => {
      loadAll();
    });
  }, [loadAll]);

  const handleCompanionTap = async () => {
    setTapLine(COMPANION_TAPS[Math.floor(Math.random() * COMPANION_TAPS.length)]);
    setMood('excited');
    try {
      const res = await awardXp(2, 1, { totalPetCount: (profile?.totalPetCount || 0) + 1 });
      setProfile(res.profile);
    } catch {}
    window.setTimeout(() => setMood('happy'), 1800);
  };

  const handleQuickMood = async (score: number, label: string, nextMood: KoraMoodState) => {
    await db.moodEntries.put({
      id: generateId(),
      date: todayISO(),
      score,
      energy: score,
      tags: [label],
      note: '',
      created_at: nowISO(),
    });
    const res = await awardXp(8, 2, { totalCheckIns: (profile?.totalCheckIns || 0) + 1 });
    setProfile(res.profile);
    setSlotMoods((prev) => ({ ...prev, [currentSlot]: score }));
    setMood(nextMood);
    setTapLine(score >= 4 ? `Glad your ${currentSlot} is going well.` : `Take this ${currentSlot} gently — one small win is enough.`);
    toast.success(`${currentSlot[0].toUpperCase() + currentSlot.slice(1)} mood: ${label}`);
  };

  const handleQuickWater = async (e?: React.MouseEvent) => {
    e?.stopPropagation();
    const next = await addWater(250);
    setHealth(next);
    setMood('proud');
    setTapLine('Nice — another 0.25 L logged.');
    toast.success('+0.25 L water');
  };

  if (!profile) {
    return <div className="min-h-screen bg-[#FAF6F1] flex items-center justify-center text-sm text-[#8A6D57]">Loading...</div>;
  }

  const today = todayISO();
  const goals = profile.primaryGoals || ['money', 'health', 'focus', 'wellness'];
  const buddyName = profile.companionName?.trim() || 'HeyPal';
  const firstName = profile.userName.split(' ')[0] || 'there';

  const waterGoal = profile.waterGoalMl || 2500;
  const waterMl = health?.waterMl || 0;
  const waterPct = Math.min(100, Math.round((waterMl / Math.max(1, waterGoal)) * 100));

  const stepGoal = profile.stepGoal || 8000;
  const stepsVal = health?.steps || 0;
  const stepPct = Math.min(100, Math.round((stepsVal / Math.max(1, stepGoal)) * 100));

  const habitsDone = habits.filter((h) => h.completedDates?.includes(today)).length;
  const habitsPct = habits.length > 0 ? Math.round((habitsDone / habits.length) * 100) : 0;
  const tasksPct = totalTasksCount > 0 ? Math.round((doneTasksCount / totalTasksCount) * 100) : 100;
  const isRestDay = (profile.restDays || []).includes(now.getDay());

  const scoreParts: number[] = [];
  if (goals.includes('health')) scoreParts.push(waterPct, stepPct);
  if (!isRestDay) scoreParts.push(tasksPct, habitsPct);
  if (goals.includes('wellness')) scoreParts.push(currentSlotLogged ? 100 : 0);
  const dailyScore = scoreParts.length ? Math.round(scoreParts.reduce((a, b) => a + b, 0) / scoreParts.length) : 0;

  const budgetPct = money && money.monthlyBudget > 0 ? Math.min(100, Math.round((money.monthSpent / money.monthlyBudget) * 100)) : 0;
  const remainingToday = money && money.dailySafeLimit > 0 ? Math.max(0, money.dailySafeLimit - money.todaySpent) : 0;

  const lvl = computeLevelFromXp(profile.xp || 0);
  const bondPct = Math.min(100, Math.max(0, profile.bond || 10));

  const femaleCycle =
    profile.gender === 'female' && profile.periodTrackerEnabled
      ? computePersonalizedPlan({
          age: profile.age,
          gender: profile.gender,
          heightCm: profile.heightCm,
          weightKg: health?.weightKg || profile.weightGoalKg || 60,
          activityLevel: profile.activityLevel,
          lastPeriodStartDate: profile.lastPeriodStartDate,
          cycleLengthDays: profile.cycleLengthDays,
        }).cyclePhase
      : null;

  let companionMsg = isRestDay
    ? `Planned rest day, ${firstName}. Tasks and habits are paused — recharge gently.`
    : `Everything looks calm, ${firstName}. Take today at your own pace.`;
  if (tapLine) companionMsg = tapLine;
  else if (proactiveLine) companionMsg = proactiveLine;
  else if (isRestDay) companionMsg = `Planned rest day, ${firstName}. Tasks and habits are paused — recharge gently.`;
  else if (goals.includes('health') && waterPct < 50) companionMsg = `You're at ${formatLitres(waterMl)} of ${formatLitres(waterGoal)} water. Quick sip?`;
  else if (goals.includes('focus') && openTasks.length > 0) companionMsg = `Next up: "${openTasks[0].title}".`;
  else if (femaleCycle) companionMsg = `${femaleCycle.phase} phase (Day ${femaleCycle.dayOfCycle}): ${femaleCycle.tip}`;

  const lastSlotScore = slotMoods[currentSlot] || slotMoods.afternoon || slotMoods.morning || slotMoods.evening;
  const moodLabel = lastSlotScore ? (lastSlotScore >= 5 ? 'Great' : lastSlotScore === 4 ? 'Good' : lastSlotScore === 3 ? 'Okay' : 'Low') : 'Log';

  return (
    <div ref={scopeRef} className="min-h-screen bg-[#FAF6F1] text-[#3F2C21] pb-28">
      {/* Slim Top Brand Bar */}
      <header className="px-5 pt-5 pb-3 flex items-center justify-between safe-pt" data-gsap="hero">
        <div className="flex items-center gap-2">
          <span className="font-display font-bold text-lg text-[#3F2C21]">HeyPal</span>
          <span className="px-2 py-0.5 rounded-full bg-[#EFE4D8] text-[10px] font-bold text-[#7A543B]">
            {isRestDay ? 'Rest Day' : dateTag}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFF6EB] border border-[#E8CBB0] text-xs font-bold text-[#B5673B]">
            <Flame className="w-3.5 h-3.5" /> {profile.streak}
          </div>
          <button type="button" onClick={() => appNavigate('/account/')} className="w-9 h-9 rounded-full bg-white border border-[#E3D4C5] flex items-center justify-center text-[#7A543B] active:scale-95" aria-label="Account and settings">
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="px-4 space-y-3.5">
        {/* DYNAMIC TIME-OF-DAY SKY HERO BANNER */}
        <div data-gsap="card">
          <DynamicSkyBanner phase={phase}>
            <div className="space-y-3.5">
              {/* Row 1: Greeting + Daily Completion Ring */}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <span
                    className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: theme.accent }}
                  >
                    {phase === 'night' ? <Moon className="w-3 h-3" /> : <Sun className="w-3 h-3" />}
                    {theme.label} • Lv {lvl.level}
                  </span>
                  <h1 className="font-display font-bold text-[22px] leading-tight truncate" style={{ color: theme.text }}>
                    Good {theme.label.toLowerCase()}, {firstName}
                  </h1>
                  <p className="text-[12px] leading-snug line-clamp-2" style={{ color: theme.subText }}>
                    {companionMsg}
                  </p>
                </div>

                <CircularProgress
                  value={dailyScore}
                  size={66}
                  strokeWidth={6}
                  color={theme.accent}
                  trackColor={theme.ringTrack}
                >
                  <span className="font-display font-bold text-sm leading-none" style={{ color: theme.text }}>{dailyScore}%</span>
                  <span className="text-[8px] font-bold uppercase mt-0.5" style={{ color: theme.subText }}>Today</span>
                </CircularProgress>
              </div>

              {/* Row 2: Compact 4-KPI Strip */}
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { label: 'Tasks', val: `${doneTasksCount}/${totalTasksCount}` },
                  { label: 'Focus', val: `${todayFocusMin}m` },
                  { label: 'Habits', val: `${habitsDone}/${habits.length}` },
                  { label: 'Mood', val: moodLabel },
                ].map((k) => (
                  <div
                    key={k.label}
                    className="rounded-2xl px-2 py-1.5 border text-center"
                    style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorder }}
                  >
                    <p className="text-[9px] font-bold uppercase tracking-wide" style={{ color: theme.subText }}>{k.label}</p>
                    <p className="text-xs font-bold mt-0.5 truncate" style={{ color: theme.text }}>{k.val}</p>
                  </div>
                ))}
              </div>

              {/* Row 3: Interactive Buddy + Chat & Close the Day CTAs */}
              <div className="flex items-center gap-2.5 pt-0.5">
                <KoraAvatar
                  mood={mood}
                  paletteId={profile.palette}
                  auraId={profile.aura}
                  accessoryId={profile.accessory}
                  size={50}
                  onTap={handleCompanionTap}
                />
                <div className="flex-1 flex flex-col gap-1.5 min-w-0">
                  <div className="flex items-center justify-between text-[10px] font-bold" style={{ color: theme.subText }}>
                    <span className="truncate">{buddyName} (AI) • Bond {bondPct}%</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => appNavigate('/chat/')}
                      className="flex-1 py-2 px-3 rounded-xl text-white text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98]"
                      style={{ backgroundColor: phase === 'night' ? '#B5673B' : theme.accent }}
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span className="truncate">Chat</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecapOpen(true)}
                      className="py-2 px-3 rounded-xl border text-xs font-bold active:scale-[0.98] shrink-0"
                      style={{
                        backgroundColor: theme.cardBg,
                        borderColor: theme.cardBorder,
                        color: theme.text,
                      }}
                    >
                      Close day
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </DynamicSkyBanner>
        </div>

        {/* 2×2 DYNAMIC QUICK-ACTION STRIP (Strictly filtered by selected goals) */}
        <div className="grid grid-cols-2 gap-2.5" data-gsap="card">
          {goals.includes('health') && (
            <div
              onClick={() => appNavigate('/life/health/')}
              role="button"
              tabIndex={0}
              className="bg-[#E8F5F7] border border-[#C6E2E7] rounded-3xl p-3.5 space-y-2.5 cursor-pointer active:scale-[0.98]"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#1E7585] flex items-center gap-1"><Droplets className="w-3.5 h-3.5" /> Water</span>
                <button
                  type="button"
                  onClick={handleQuickWater}
                  className="px-2 py-0.5 rounded-full bg-[#1E7585] text-white text-[10px] font-bold active:scale-95"
                >
                  +0.25L
                </button>
              </div>
              <div>
                <p className="font-display font-bold text-lg text-[#17424A] leading-none">{formatLitres(waterMl)}</p>
                <p className="text-[10px] text-[#3F6B73] mt-1">of {formatLitres(waterGoal)}</p>
              </div>
              <div className="h-1.5 rounded-full bg-[#CDE5E9] overflow-hidden">
                <div className="h-full rounded-full bg-[#1E7585] transition-all duration-300" style={{ width: `${waterPct}%` }} />
              </div>
            </div>
          )}

          {goals.includes('health') && (
            <div
              onClick={() => appNavigate('/life/health/')}
              role="button"
              tabIndex={0}
              className="bg-[#E4F2EC] border border-[#C3E0D4] rounded-3xl p-3.5 space-y-2.5 cursor-pointer active:scale-[0.98]"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#1D7A5F] flex items-center gap-1"><Footprints className="w-3.5 h-3.5" /> Steps</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#D7ECE3] text-[#1D7A5F]">Auto</span>
              </div>
              <div>
                <p className="font-display font-bold text-lg text-[#193A30] leading-none">{stepsVal.toLocaleString()}</p>
                <p className="text-[10px] text-[#456B5E] mt-1">of {stepGoal.toLocaleString()}</p>
              </div>
              <div className="h-1.5 rounded-full bg-[#CBE3D9] overflow-hidden">
                <div className="h-full rounded-full bg-[#1D7A5F] transition-all duration-300" style={{ width: `${stepPct}%` }} />
              </div>
            </div>
          )}

          {goals.includes('money') && (
            <div
              onClick={() => appNavigate('/money/')}
              role="button"
              tabIndex={0}
              className="bg-[#F1F7F3] border border-[#CFE3D6] rounded-3xl p-3.5 space-y-2.5 cursor-pointer active:scale-[0.98]"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#2A6B4F] flex items-center gap-1"><Wallet className="w-3.5 h-3.5" /> Spent</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#DFECE4] text-[#2A6B4F]">Auto</span>
              </div>
              <div>
                <p className="font-display font-bold text-lg text-[#1A382B] leading-none truncate">
                  {money?.currency || '₹'}{money?.todaySpent ?? 0}
                </p>
                <p className="text-[10px] text-[#4B6E5C] mt-1 truncate">
                  {money && money.dailySafeLimit > 0 ? `${money.currency}${remainingToday} safe left` : 'View budget'}
                </p>
              </div>
              <div className="h-1.5 rounded-full bg-[#D7E8DD] overflow-hidden">
                <div className="h-full rounded-full bg-[#2A6B4F] transition-all duration-300" style={{ width: `${budgetPct}%` }} />
              </div>
            </div>
          )}

          <div
            onClick={() => appNavigate('/life/focus/')}
            role="button"
            tabIndex={0}
            className="bg-[#FDF3EC] border border-[#ECCEB9] rounded-3xl p-3.5 space-y-2.5 cursor-pointer active:scale-[0.98]"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-[#B56338] flex items-center gap-1"><Timer className="w-3.5 h-3.5" /> Focus</span>
              <span className="px-2 py-0.5 rounded-full bg-[#B56338] text-white text-[10px] font-bold">
                {profile.defaultFocusMin || 25}m
              </span>
            </div>
            <div>
              <p className="font-display font-bold text-lg text-[#422616] leading-none">
                {openTasks.length ? `${openTasks.length} open` : 'Clear'}
              </p>
              <p className="text-[10px] text-[#8C5E44] mt-1">{todayFocusMin} min today</p>
            </div>
            <div className="h-1.5 rounded-full bg-[#F1DECE] overflow-hidden">
              <div className="h-full rounded-full bg-[#B56338] transition-all duration-300" style={{ width: `${tasksPct}%` }} />
            </div>
          </div>
        </div>

        {/* 3x DAILY COLOR-CODED MOOD CHECK-IN */}
        {goals.includes('wellness') && (
          <section data-gsap="card" className="bg-white border border-[#E5D8C9] rounded-3xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => appNavigate('/life/mind/')} className="text-xs font-bold text-[#3F2C21] flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-[#6B518A]" />
                {currentSlotLogged ? `${currentSlot[0].toUpperCase() + currentSlot.slice(1)} check-in logged` : `How is your ${currentSlot}?`}
              </button>
              <div className="flex items-center gap-2">
                {(['morning', 'afternoon', 'evening'] as MoodSlot[]).map((slot) => {
                  const sScore = slotMoods[slot];
                  return (
                    <span key={slot} className="inline-flex items-center gap-1 text-[9px] font-bold uppercase text-[#8A6850]">
                      <span
                        className="w-2.5 h-2.5 rounded-full border"
                        style={{
                          backgroundColor: sScore ? moodColorByScore(sScore) : '#FFFFFF',
                          borderColor: sScore ? moodColorByScore(sScore) : '#DFC9B1',
                        }}
                      />
                      {slot[0]}
                    </span>
                  );
                })}
              </div>
            </div>

            {!currentSlotLogged && (
              <div className="grid grid-cols-4 gap-1.5">
                {MOOD_CHOICES.map((m) => {
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.label}
                      type="button"
                      onClick={() => handleQuickMood(m.score, m.label, m.mood)}
                      className="py-2 rounded-xl border flex flex-col items-center gap-0.5 text-[10px] font-bold active:scale-95"
                      style={{ backgroundColor: m.bg, borderColor: m.border, color: m.color }}
                    >
                      <Icon className="w-4 h-4" />
                      {m.label}
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* UP NEXT TASKS (Max 3, clean & calm) */}
        <section data-gsap="card" className="bg-white border border-[#E5D8C9] rounded-3xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold text-[#3F2C21] flex items-center gap-1.5">
              <CheckSquare className="w-3.5 h-3.5 text-[#3B628A]" />
              Up Next
            </h2>
            <div className="flex items-center gap-2">
              <VoiceMicButton
                accentColor="#3B628A"
                className="!w-7 !h-7"
                onFinalText={async (text) => {
                  const res = await executeVoiceQuickAdd(text);
                  toast.success(res.message);
                  loadAll();
                }}
              />
              <button
                type="button"
                onClick={() => appNavigate('/life/tasks/')}
                className="text-[11px] font-bold text-[#3B628A] flex items-center gap-0.5"
              >
                {openTasks.length > 0 ? 'All tasks' : 'Add task'} <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          {openTasks.length === 0 ? (
            <p className="text-xs text-[#8A6D57]">
              Your task list is clear. Add a priority or start a {profile.defaultFocusMin || 25}-minute focus session.
            </p>
          ) : (
            <div className="space-y-1.5">
              {openTasks.slice(0, 3).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={async () => {
                    await db.tasks.update(t.id, { completed: true });
                    await awardXp(10, 2);
                    emitDataUpdated('tasks');
                    toast.success(`Done: ${t.title}`);
                    loadAll();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-[#F8F5F1] border border-[#EDE3D8] text-left active:scale-[0.99]"
                >
                  <span className="w-4 h-4 rounded-full border-2 border-[#3B628A] shrink-0" />
                  <span className="text-xs font-semibold text-[#3F2C21] truncate flex-1">{t.title}</span>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Female-only quick cycle badge on Home */}
        {profile.gender === 'female' && profile.periodTrackerEnabled && femaleCycle && (
          <button
            type="button"
            onClick={() => appNavigate('/life/cycle/')}
            data-gsap="card"
            className="w-full bg-[#FCF1F4] border border-[#EBD0D8] rounded-2xl px-4 py-3 flex items-center justify-between text-left active:scale-[0.99]"
          >
            <div className="flex items-center gap-2.5">
              <HeartPulse className="w-4 h-4 text-[#A84D64]" />
              <span className="text-xs font-bold text-[#7A3246]">
                {femaleCycle.phase} Phase • Day {femaleCycle.dayOfCycle}
              </span>
            </div>
            <span className="text-[11px] font-bold text-[#A84D64]">Open</span>
          </button>
        )}

        {/* Calm Daily Note + Quick Shortcuts */}
        <section data-gsap="card" className="bg-[#F4ECE2] border border-[#E3D4C5] rounded-3xl p-4 space-y-3">
          <p className="text-xs font-medium text-[#5C4434] leading-relaxed">
            &ldquo;{DAILY_LINES[now.getDay() % DAILY_LINES.length]}&rdquo;
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => appNavigate('/life/planner/')}
              className="py-2 px-3 rounded-2xl bg-white border border-[#E3D4C5] text-[11px] font-bold text-[#7A543B] flex items-center justify-center gap-1.5 active:scale-95"
            >
              <CalendarClock className="w-3.5 h-3.5" /> Day Planner
            </button>
            <button
              type="button"
              onClick={() => appNavigate('/life/reminders/')}
              className="py-2 px-3 rounded-2xl bg-white border border-[#C6E2E7] text-[11px] font-bold text-[#1E7585] flex items-center justify-center gap-1.5 active:scale-95"
            >
              <Bell className="w-3.5 h-3.5" /> Alarms
            </button>
          </div>
        </section>
      </main>

      {/* CLOSE THE DAY RECAP SHEET */}
      {recapOpen && (
        <div className="fixed inset-0 z-[120] bg-[#252A3D]/50 flex items-end justify-center p-4" onClick={() => setRecapOpen(false)}>
          <div className="w-full max-w-md bg-white rounded-3xl border border-[#E3D4C5] p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display font-bold text-lg text-[#3F2C21]">Today&apos;s Recap</h2>
                <p className="text-xs text-[#8A6D57]">No pressure on what is left — tomorrow is fresh.</p>
              </div>
              <button type="button" onClick={() => setRecapOpen(false)} aria-label="Close recap" className="p-2 rounded-full bg-[#FAF6F1] text-[#7A543B]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-center">
              <div className="p-3 rounded-2xl bg-[#E8F5F7] border border-[#C6E2E7]">
                <p className="text-base font-bold text-[#17424A]">{formatLitres(waterMl)}</p>
                <p className="text-[10px] text-[#3F6B73]">Water</p>
              </div>
              <div className="p-3 rounded-2xl bg-[#E4F2EC] border border-[#C3E0D4]">
                <p className="text-base font-bold text-[#193A30]">{stepsVal.toLocaleString()}</p>
                <p className="text-[10px] text-[#456B5E]">Steps</p>
              </div>
              <div className="p-3 rounded-2xl bg-[#FDF3EC] border border-[#ECCEB9]">
                <p className="text-base font-bold text-[#422616]">{doneTasksCount}/{totalTasksCount} tasks</p>
                <p className="text-[10px] text-[#8C5E44]">{todayFocusMin} min focus</p>
              </div>
              <div className="p-3 rounded-2xl bg-[#F1F7F3] border border-[#CFE3D6]">
                <p className="text-base font-bold text-[#1A382B]">{money?.currency || '₹'}{money?.todaySpent ?? 0}</p>
                <p className="text-[10px] text-[#4B6E5C]">Spent today</p>
              </div>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => { setRecapOpen(false); appNavigate('/life/planner/?tab=routine'); }} className="flex-1 py-3 rounded-2xl bg-[#FAF6F1] border border-[#E3D4C5] text-xs font-bold text-[#7A543B] flex items-center justify-center gap-1">
                <Check className="w-3.5 h-3.5" /> Night Checklist
              </button>
              <button type="button" onClick={() => { setRecapOpen(false); appNavigate('/life/mind/'); }} className="flex-1 py-3 rounded-2xl bg-[#6B518A] text-white text-xs font-bold">
                Three Good Things
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
