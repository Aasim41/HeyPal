'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Wallet,
  HeartPulse,
  Smile,
  BookOpen,
  Timer,
  CheckSquare,
  Bell,
  Gamepad2,
  CalendarClock,
  HardDrive,
  Calendar,
  ShieldCheck,
} from 'lucide-react';
import { LuminaLogo } from '@/components/LuminaLogo';
import { ClockTimePicker } from '@/components/ClockTimePicker';
import { CircularProgress } from '@/components/CircularProgress';
import {
  cmToFtIn,
  completeOnboarding,
  computePersonalizedPlan,
  ensureKoraProfile,
  ftInToCm,
  formatLitres,
  litresToMl,
  type PersonalizedPlan,
} from '@/lib/koraStore';
import { db, generateId, nowISO, todayISO, type FitnessGoal, type KoraPersona, type UserGender } from '@/lib/db';
import { requestAllOnboardingPermissions } from '@/lib/onboardingPermissions';
import {
  backupAllToGoogleDrive,
  connectGoogleCore,
  isGoogleAuthNativePlatform,
  loadGoogleSyncState,
  syncGoogleCalendarTwoWay,
} from '@/lib/googleEcosystem';
import { appNavigate } from '@/lib/utils';
import toast from 'react-hot-toast';

type GoalId = 'money' | 'health' | 'focus' | 'wellness';
type OccupationId = 'student' | 'working' | 'freelancer' | 'business' | 'other';
type ActivityId = 'sedentary' | 'light' | 'moderate' | 'active';
type StepId = 'welcome' | 'about' | 'goals' | 'role' | 'money' | 'health' | 'routine' | 'google';

const INCLUDED_FEATURES = [
  { title: 'Money & Expenses', sub: 'Auto SMS/UPI & safe daily limit', icon: Wallet, color: '#2A6B4F', bg: '#E8F3EC' },
  { title: 'Health & Meds', sub: 'Auto steps, sleep, water & doses', icon: HeartPulse, color: '#1D7A5F', bg: '#EEF7F5' },
  { title: 'Habits & Trends', sub: 'Heatmap grid, streaks & links', icon: CheckSquare, color: '#3B628A', bg: '#F1F6FB' },
  { title: 'Focus & Planner', sub: 'Timer, sounds & event alerts', icon: Timer, color: '#B56338', bg: '#FDF3EC' },
  { title: 'Daily Journal', sub: 'Mood check-ins, notes & breathe', icon: BookOpen, color: '#6B518A', bg: '#F5F2FA' },
  { title: 'Reminders & Games', sub: 'Exact alerts, buddy & rewards', icon: Gamepad2, color: '#9E6E2B', bg: '#FCF6EB' },
];

const OCCUPATIONS: Array<{ id: OccupationId; label: string }> = [
  { id: 'student', label: 'Student' },
  { id: 'working', label: 'Full-Time' },
  { id: 'freelancer', label: 'Freelancer' },
  { id: 'business', label: 'Business' },
  { id: 'other', label: 'Other' },
];

const CURRENCIES = [
  { code: 'INR', sym: '₹' },
  { code: 'USD', sym: '$' },
  { code: 'EUR', sym: '€' },
  { code: 'GBP', sym: '£' },
  { code: 'AED', sym: 'AED ' },
];

const CUSTOMIZE_STAGES = [
  'Calculating calories, protein & water',
  'Building your role schedule',
  'Setting safe daily budget limit',
  'Preparing quiet daily reminders',
  'Saving privately on this device',
];

export default function OnboardingPage() {
  const [stepIdx, setStepIdx] = useState(0);
  const [phase, setPhase] = useState<'form' | 'building' | 'ready'>('form');
  const [buildPct, setBuildPct] = useState(0);
  const [buildStageIdx, setBuildStageIdx] = useState(0);
  const [finalPlan, setFinalPlan] = useState<PersonalizedPlan | null>(null);

  const [userName, setUserName] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<UserGender | ''>('');
  const [occupation, setOccupation] = useState<OccupationId>('student');
  const [primaryGoals, setPrimaryGoals] = useState<GoalId[]>(['money', 'health', 'wellness']);

  const [roleFocusLabel, setRoleFocusLabel] = useState('');
  const [dailyTargetHours, setDailyTargetHours] = useState('4');
  const [workStartTime, setWorkStartTime] = useState('09:00');
  const [workEndTime, setWorkEndTime] = useState('18:00');
  const [invoiceReminderDay, setInvoiceReminderDay] = useState('1');

  const [currency, setCurrency] = useState('INR');
  const [monthlyBudget, setMonthlyBudget] = useState('10000');

  const [heightUnit, setHeightUnit] = useState<'ft' | 'cm'>('ft');
  const [heightCm, setHeightCm] = useState('170');
  const [heightFt, setHeightFt] = useState('5');
  const [heightIn, setHeightIn] = useState('7');
  const [currentWeightKg, setCurrentWeightKg] = useState('');
  const [weightGoalKg, setWeightGoalKg] = useState('');
  const [activityLevel, setActivityLevel] = useState<ActivityId>('moderate');
  const [fitnessGoal, setFitnessGoal] = useState<FitnessGoal>('maintain');
  const [waistCm, setWaistCm] = useState('');
  const [lastPeriodStartDate, setLastPeriodStartDate] = useState(todayISO());
  const [cycleLengthDays, setCycleLengthDays] = useState('28');
  const [periodTrackerEnabled, setPeriodTrackerEnabled] = useState(true);

  const [wakeTime, setWakeTime] = useState('07:00');
  const [sleepTime, setSleepTime] = useState('23:00');
  const [defaultFocusMin, setDefaultFocusMin] = useState(25);
  const [dailyReminders, setDailyReminders] = useState(true);
  const [persona] = useState<KoraPersona>('bestie');
  const [selectedHabits, setSelectedHabits] = useState<string[]>([]);
  const [googleEmail, setGoogleEmail] = useState<string>('');
  const [googleBusy, setGoogleBusy] = useState(false);

  const contentRef = useRef<HTMLDivElement>(null);

  const steps = useMemo<StepId[]>(() => {
    return ['welcome', 'about', 'goals', 'money', 'health', 'routine', 'google'];
  }, []);

  const currentStep: StepId = steps[Math.min(stepIdx, steps.length - 1)];

  const suggestedHabits = useMemo(() => {
    const h: string[] = [];
    if (occupation === 'student') h.push('Study 30 min');
    if (occupation === 'working') h.push('Top 3 work tasks');
    if (occupation === 'freelancer') h.push('Track billable hours');
    if (occupation === 'business') h.push('Daily priority check');
    if (primaryGoals.includes('health')) h.push('Hit water goal', 'Daily walk');
    if (primaryGoals.includes('wellness')) h.push('Mood check-in');
    return Array.from(new Set(h));
  }, [occupation, primaryGoals]);

  useEffect(() => {
    // Select ALL suggested habit pills by default
    setSelectedHabits(suggestedHabits);
  }, [suggestedHabits]);

  useEffect(() => {
    ensureKoraProfile().then((p) => {
      if (p.userName) setUserName(p.userName);
      if (p.age) setAge(String(p.age));
      if (p.gender) setGender(p.gender);
      if (p.occupation) setOccupation(p.occupation);
      if (p.roleFocusLabel) setRoleFocusLabel(p.roleFocusLabel);
      if (p.dailyTargetHours) setDailyTargetHours(String(p.dailyTargetHours));
      if (p.workStartTime) setWorkStartTime(p.workStartTime);
      if (p.workEndTime) setWorkEndTime(p.workEndTime);
      if (p.invoiceReminderDay) setInvoiceReminderDay(String(p.invoiceReminderDay));
      if (p.primaryGoals?.length) setPrimaryGoals(p.primaryGoals.filter((g) => g !== 'focus'));
      if (p.currency) setCurrency(p.currency);
      if (p.monthlyBudget) setMonthlyBudget(String(p.monthlyBudget));
      if (p.heightCm) {
        setHeightCm(String(p.heightCm));
        const conv = cmToFtIn(p.heightCm);
        setHeightFt(String(conv.ft));
        setHeightIn(String(conv.inches));
      }
      if (p.weightGoalKg) setWeightGoalKg(String(p.weightGoalKg));
      if (p.activityLevel) setActivityLevel(p.activityLevel);
      if (p.fitnessGoal) setFitnessGoal(p.fitnessGoal);
      if (p.waistCm) setWaistCm(String(p.waistCm));
      if (p.lastPeriodStartDate) setLastPeriodStartDate(p.lastPeriodStartDate);
      if (p.cycleLengthDays) setCycleLengthDays(String(p.cycleLengthDays));
      if (p.wakeTime) setWakeTime(p.wakeTime);
      if (p.sleepTime) setSleepTime(p.sleepTime);
      if (p.defaultFocusMin) setDefaultFocusMin(p.defaultFocusMin);
    });
    const gs = loadGoogleSyncState();
    if (gs.email) setGoogleEmail(gs.email);
  }, []);

  useEffect(() => {
    if (!contentRef.current) return;
    gsap.fromTo(contentRef.current, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.34, ease: 'power3.out', clearProps: 'transform' });
  }, [currentStep, phase]);

  const theme = useMemo(() => {
    if (currentStep === 'money') return { bg: '#F4F7F4', accent: '#2D5241', soft: '#E5EFE8' };
    if (currentStep === 'google') return { bg: '#F3F7F4', accent: '#2A6B4F', soft: '#E5F0E8' };
    if (currentStep === 'health') {
      return gender === 'female'
        ? { bg: '#FAF2F4', accent: '#8A4557', soft: '#F3E3E7' }
        : { bg: '#F4F8F6', accent: '#1E6B52', soft: '#E5F2EC' };
    }
    if (currentStep === 'role') return { bg: '#F4F6F9', accent: '#38506B', soft: '#E6EDF4' };
    if (currentStep === 'goals') return { bg: '#F8F5F1', accent: '#7A543B', soft: '#EFE6DC' };
    return { bg: '#FAF6F1', accent: '#7A543B', soft: '#F1E7DC' };
  }, [currentStep, gender]);

  const switchUnit = (unit: 'ft' | 'cm') => {
    if (unit === heightUnit) return;
    if (unit === 'cm') setHeightCm(String(ftInToCm(parseInt(heightFt, 10) || 5, parseInt(heightIn, 10) || 7)));
    else {
      const conv = cmToFtIn(parseFloat(heightCm) || 170);
      setHeightFt(String(conv.ft));
      setHeightIn(String(conv.inches));
    }
    setHeightUnit(unit);
  };

  const getHeightCm = () =>
    heightUnit === 'cm' ? Math.round(parseFloat(heightCm) || 0) : ftInToCm(parseInt(heightFt, 10) || 0, parseInt(heightIn, 10) || 0);

  const validate = (): boolean => {
    if (currentStep === 'about') {
      if (!userName.trim()) { toast.error('Enter your name.'); return false; }
      const n = parseInt(age, 10);
      if (!Number.isFinite(n) || n < 10 || n > 100) { toast.error('Enter age between 10 and 100.'); return false; }
      if (!gender) { toast.error('Select your gender.'); return false; }
    }
    if (currentStep === 'money' && (!Number.isFinite(parseFloat(monthlyBudget)) || parseFloat(monthlyBudget) <= 0)) {
      toast.error('Enter your monthly budget.'); return false;
    }
    if (currentStep === 'health') {
      const h = getHeightCm();
      if (h < 100 || h > 250) { toast.error('Enter valid height.'); return false; }
      if (!Number.isFinite(parseFloat(currentWeightKg)) || parseFloat(currentWeightKg) < 20) { toast.error('Enter current weight (kg).'); return false; }
      if (!Number.isFinite(parseFloat(weightGoalKg)) || parseFloat(weightGoalKg) < 20) { toast.error('Enter goal weight (kg).'); return false; }
    }
    if (currentStep === 'routine' && selectedHabits.length === 0) {
      toast.error('Select at least one habit.'); return false;
    }
    return true;
  };

  const handleFinish = async () => {
    if (!validate()) return;
    setPhase('building');
    setBuildPct(15);
    setBuildStageIdx(0);

    const hCm = primaryGoals.includes('health') ? getHeightCm() : (parseFloat(heightCm) || 170);
    const wKg = parseFloat(currentWeightKg) || 68;
    const plan = computePersonalizedPlan({
      age: parseInt(age, 10) || 25,
      gender: (gender || 'other') as UserGender,
      heightCm: hCm,
      weightKg: wKg,
      activityLevel,
      fitnessGoal,
      waistCm: waistCm ? parseFloat(waistCm) : undefined,
      lastPeriodStartDate: gender === 'female' ? lastPeriodStartDate : undefined,
      cycleLengthDays: parseInt(cycleLengthDays, 10) || 28,
    });
    setFinalPlan(plan);

    window.setTimeout(() => { setBuildPct(40); setBuildStageIdx(1); }, 320);
    window.setTimeout(() => { setBuildPct(65); setBuildStageIdx(2); }, 640);
    window.setTimeout(() => { setBuildPct(85); setBuildStageIdx(3); }, 960);

    try {
      const prof = await completeOnboarding({
        userName: userName.trim(),
        age: parseInt(age, 10) || 25,
        gender: (gender || 'other') as UserGender,
        occupation,
        roleFocusLabel: roleFocusLabel.trim(),
        dailyTargetHours: parseFloat(dailyTargetHours) || 4,
        workStartTime: occupation === 'working' || occupation === 'business' ? workStartTime : undefined,
        workEndTime: occupation === 'working' || occupation === 'business' ? workEndTime : undefined,
        invoiceReminderDay: occupation === 'freelancer' ? parseInt(invoiceReminderDay, 10) || 1 : undefined,
        fitnessGoal,
        lastPeriodStartDate: gender === 'female' && periodTrackerEnabled ? lastPeriodStartDate : undefined,
        cycleLengthDays: parseInt(cycleLengthDays, 10) || 28,
        // Keep every core area enabled on Home & Life so Focus, Journal, Habits, and Health are never hidden
        primaryGoals: ['money', 'health', 'focus', 'wellness'] as GoalId[],
        currency,
        monthlyBudget: parseFloat(monthlyBudget) || 0,
        heightCm: hCm,
        currentWeightKg: wKg,
        weightGoalKg: parseFloat(weightGoalKg) || wKg,
        activityLevel,
        waterGoalMl: litresToMl(plan.waterGoalMl / 1000),
        stepGoal: plan.stepGoal,
        sleepGoalHours: plan.sleepGoalHours,
        wakeTime,
        sleepTime,
        defaultFocusMin,
        dailyReminders,
        periodTrackerEnabled: gender === 'female' && periodTrackerEnabled,
        persona,
        starterHabits: selectedHabits,
      });

      if (gender === 'female' && periodTrackerEnabled && lastPeriodStartDate) {
        const exists = await db.cycleLogs.where('startDate').equals(lastPeriodStartDate).count().catch(() => 0);
        if (exists === 0) {
          await db.cycleLogs.put({ id: generateId(), startDate: lastPeriodStartDate, flow: 'medium', symptoms: [], created_at: nowISO() });
        }
      }

      await requestAllOnboardingPermissions(prof);

      window.setTimeout(() => {
        setBuildPct(100);
        setBuildStageIdx(4);
        window.setTimeout(() => setPhase('ready'), 380);
      }, 1250);
    } catch {
      toast.error('Could not save setup.');
      setPhase('form');
    }
  };

  if (phase === 'building') {
    return (
      <div className="min-h-screen bg-[#FAF6F1] text-[#3F2C21] flex flex-col items-center justify-center px-6 text-center space-y-6">
        <CircularProgress value={buildPct} size={132} strokeWidth={9} color="#7A543B" trackColor="#EADFCE" label={`${buildPct}%`} />
        <div>
          <h1 className="font-display font-bold text-xl">Customizing your space</h1>
          <p className="text-xs text-[#8A6D57] mt-1">{CUSTOMIZE_STAGES[buildStageIdx]}</p>
        </div>
        <div className="w-full max-w-xs space-y-2 text-left">
          {CUSTOMIZE_STAGES.map((label, idx) => (
            <div key={label} className={`flex items-center gap-2.5 text-xs ${idx <= buildStageIdx ? 'text-[#3F2C21] font-semibold' : 'text-[#A89280]'}`}>
              <div className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${idx < buildStageIdx ? 'bg-[#1E6B52] text-white' : idx === buildStageIdx ? 'bg-[#7A543B] text-white' : 'bg-[#EAE0D5]'}`}>
                {idx <= buildStageIdx && <Check className="w-2.5 h-2.5" />}
              </div>
              <span>{label}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (phase === 'ready' && finalPlan) {
    return (
      <div className="min-h-screen bg-[#FAF6F1] text-[#3F2C21] flex flex-col justify-between px-6 py-10 safe-pt">
        <div className="space-y-6">
          <LuminaLogo size={42} />
          <div>
            <h1 className="font-display font-bold text-3xl">Ready, {userName}.</h1>
            <p className="text-sm text-[#8A6D57] mt-1">Here are your calculated daily targets.</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="p-4 rounded-2xl bg-white border border-[#CBE0D6]"><p className="text-[11px] text-[#1E6B52] font-bold">Calories</p><p className="font-display font-bold text-xl mt-1">{finalPlan.calorieTarget}</p><p className="text-[10px] text-[#547063]">kcal / day</p></div>
            <div className="p-4 rounded-2xl bg-white border border-[#CBE0D6]"><p className="text-[11px] text-[#1E6B52] font-bold">Protein</p><p className="font-display font-bold text-xl mt-1">{finalPlan.proteinGrams} g</p><p className="text-[10px] text-[#547063]">per day</p></div>
            <div className="p-4 rounded-2xl bg-white border border-[#CFE0E0]"><p className="text-[11px] text-[#246166] font-bold">Water</p><p className="font-display font-bold text-xl mt-1">{formatLitres(finalPlan.waterGoalMl)}</p><p className="text-[10px] text-[#4C7072]">daily target</p></div>
            <div className="p-4 rounded-2xl bg-white border border-[#E3D4C5]"><p className="text-[11px] text-[#7A543B] font-bold">Steps &amp; Sleep</p><p className="font-display font-bold text-lg mt-1">{finalPlan.stepGoal.toLocaleString()}</p><p className="text-[10px] text-[#8A6D57]">{finalPlan.sleepGoalHours} hrs sleep</p></div>
          </div>
          {finalPlan.cyclePhase && (
            <div className="p-4 rounded-2xl bg-[#FAF2F4] border border-[#E8CFD6] text-xs text-[#6E3444]">
              <strong>{finalPlan.cyclePhase.phase} Phase (Day {finalPlan.cyclePhase.dayOfCycle}):</strong> {finalPlan.cyclePhase.tip}
            </div>
          )}
        </div>
        <button type="button" onClick={() => appNavigate('/kora/', { replace: true })} className="w-full h-13 py-3.5 rounded-full bg-[#7A543B] text-white font-bold text-sm flex items-center justify-center gap-2 active:scale-95">
          Open HeyPal <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  const curSym = CURRENCIES.find((c) => c.code === currency)?.sym || '₹';

  return (
    <div className="min-h-screen flex flex-col px-6 pt-6 pb-10 safe-pt transition-colors duration-300" style={{ backgroundColor: theme.bg, color: '#3F2C21' }}>
      {/* Top minimal progress bar */}
      <div className="flex items-center justify-between mb-6">
        <span className="text-xs font-bold tracking-wide uppercase" style={{ color: theme.accent }}>
          {currentStep === 'welcome' ? 'HeyPal' : `${stepIdx} / ${steps.length - 1}`}
        </span>
        <div className="flex gap-1.5">
          {steps.map((s, i) => (
            <span key={s} className="h-1.5 rounded-full transition-all duration-300" style={{ width: i === stepIdx ? 20 : 6, backgroundColor: i <= stepIdx ? theme.accent : '#DDD3C9' }} />
          ))}
        </div>
      </div>

      {/* DISTINCT LAYOUT PER STEP */}
      <div ref={contentRef} className="flex-1 flex flex-col justify-center">
        {/* 1. WELCOME — Full-bleed editorial (no box!) */}
        {currentStep === 'welcome' && (
          <div className="space-y-6 py-4">
            <LuminaLogo size={54} />
            <h1 className="font-display font-bold text-4xl leading-[1.1] text-[#3F2C21]">
              One calm space for your day.
            </h1>
            <p className="text-sm text-[#7A6150] leading-relaxed max-w-xs">
              An AI companion for money, health, and mood — tailored once to your age, gender, and role. Private on your device. Not a human or therapist.
            </p>
          </div>
        )}

        {/* 2. ABOUT — Open underline minimalist form (no outer card!) */}
        {currentStep === 'about' && (
          <div className="space-y-6">
            <h2 className="font-display font-bold text-2xl">First, about you.</h2>
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-[#8A6D57]">Your name *</label>
              <input value={userName} onChange={(e) => setUserName(e.target.value)} placeholder="Type your first name" className="w-full bg-transparent border-b-2 border-[#D8C7B6] focus:border-[#7A543B] py-2.5 text-xl font-bold outline-none" />
            </div>
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-[#8A6D57]">Age *</label>
              <input type="number" inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value)} placeholder="22" className="w-full bg-transparent border-b-2 border-[#D8C7B6] focus:border-[#7A543B] py-2.5 text-xl font-bold outline-none" />
            </div>
            <div className="space-y-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-[#8A6D57]">Gender *</label>
              <div className="flex gap-2">
                {(['male', 'female', 'other'] as UserGender[]).map((g) => (
                  <button key={g} type="button" onClick={() => setGender(g)} className={`flex-1 py-2.5 rounded-full text-xs font-bold capitalize border transition-colors ${gender === g ? 'bg-[#7A543B] border-[#7A543B] text-white' : 'bg-white border-[#E3D4C5] text-[#6B4D38]'}`}>
                    {g}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-[#8A6D57]">Role *</label>
              <div className="flex flex-wrap gap-2">
                {OCCUPATIONS.map((o) => (
                  <button key={o.id} type="button" onClick={() => setOccupation(o.id)} className={`px-3.5 py-2 rounded-full text-xs font-bold border ${occupation === o.id ? 'bg-[#7A543B] border-[#7A543B] text-white' : 'bg-white border-[#E3D4C5] text-[#6B4D38]'}`}>
                    {o.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 3. WHAT HEYPAL OFFERS — Read-only feature showcase (no selection!) */}
        {currentStep === 'goals' && (
          <div className="space-y-4">
            <div>
              <h2 className="font-display font-bold text-2xl">Everything included.</h2>
              <p className="text-xs text-[#8A6D57] mt-1">All tools are ready out of the box and adapt to you privately.</p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {INCLUDED_FEATURES.map((f) => {
                const Icon = f.icon;
                return (
                  <div
                    key={f.title}
                    className="rounded-2xl p-3.5 border border-[#E6DACD] space-y-2"
                    style={{ backgroundColor: f.bg }}
                  >
                    <div className="w-8 h-8 rounded-xl bg-white flex items-center justify-center border border-[#E6DACD]" style={{ color: f.color }}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold leading-tight" style={{ color: f.color }}>{f.title}</p>
                      <p className="text-[10px] text-[#5C534C] mt-0.5 leading-snug">{f.sub}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 5. MONEY — Calculator Hero Display Input */}
        {currentStep === 'money' && (
          <div className="text-center space-y-6">
            <h2 className="font-display font-bold text-2xl text-[#1D3529]">Monthly spending budget</h2>
            <div className="flex justify-center gap-1.5 flex-wrap">
              {CURRENCIES.map((c) => (
                <button key={c.code} type="button" onClick={() => setCurrency(c.code)} className={`px-3.5 py-1.5 rounded-full text-xs font-bold border ${currency === c.code ? 'bg-[#2D5241] border-[#2D5241] text-white' : 'bg-white border-[#D0DFD4] text-[#2D5241]'}`}>
                  {c.code}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-center gap-1 border-b-2 border-[#2D5241] pb-2 mx-4">
              <span className="font-display font-bold text-3xl text-[#2D5241]">{curSym}</span>
              <input type="number" inputMode="decimal" value={monthlyBudget} onChange={(e) => setMonthlyBudget(e.target.value)} className="w-44 bg-transparent text-center font-display font-bold text-4xl text-[#1D3529] outline-none" />
            </div>
            <p className="text-xs text-[#546B5D]">
              {(() => {
                const amt = parseFloat(monthlyBudget) || 0;
                const now = new Date();
                const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
                const left = Math.max(1, daysInMonth - now.getDate() + 1);
                return amt > 0
                  ? `About ${curSym}${Math.round(amt / left).toLocaleString()} per day for the ${left} days left this month.`
                  : 'We divide this cleanly across the remaining days of the month.';
              })()}
            </p>
          </div>
        )}

        {/* 6. HEALTH — Split Metric Cards (Distinct Male vs Female!) */}
        {currentStep === 'health' && (
          <div className="space-y-3.5">
            <h2 className="font-display font-bold text-2xl" style={{ color: theme.accent }}>
              {gender === 'female' ? 'Her health profile' : gender === 'male' ? 'His health profile' : 'Your body profile'}
            </h2>
            <div className="bg-white rounded-2xl p-3.5 border space-y-2" style={{ borderColor: theme.soft }}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">Height *</span>
                <div className="flex rounded-full border overflow-hidden text-[10px] font-bold" style={{ borderColor: theme.accent }}>
                  <button type="button" onClick={() => switchUnit('ft')} className="px-2.5 py-0.5" style={{ backgroundColor: heightUnit === 'ft' ? theme.accent : '#FFFFFF', color: heightUnit === 'ft' ? '#FFFFFF' : theme.accent }}>ft/in</button>
                  <button type="button" onClick={() => switchUnit('cm')} className="px-2.5 py-0.5" style={{ backgroundColor: heightUnit === 'cm' ? theme.accent : '#FFFFFF', color: heightUnit === 'cm' ? '#FFFFFF' : theme.accent }}>cm</button>
                </div>
              </div>
              {heightUnit === 'ft' ? (
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" value={heightFt} onChange={(e) => setHeightFt(e.target.value)} placeholder="ft" className="rounded-xl bg-[#FAF6F1] px-3 py-2 text-base font-bold text-center outline-none" />
                  <input type="number" value={heightIn} onChange={(e) => setHeightIn(e.target.value)} placeholder="in" className="rounded-xl bg-[#FAF6F1] px-3 py-2 text-base font-bold text-center outline-none" />
                </div>
              ) : (
                <input type="number" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} placeholder="cm" className="w-full rounded-xl bg-[#FAF6F1] px-3 py-2 text-base font-bold text-center outline-none" />
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="bg-white rounded-2xl p-3.5 border" style={{ borderColor: theme.soft }}>
                <label className="text-[10px] font-bold uppercase text-[#6E5340]">Weight (kg) *</label>
                <input type="number" step="0.1" value={currentWeightKg} onChange={(e) => setCurrentWeightKg(e.target.value)} placeholder="68" className="w-full mt-1 bg-transparent text-2xl font-display font-bold outline-none" />
              </div>
              <div className="bg-white rounded-2xl p-3.5 border" style={{ borderColor: theme.soft }}>
                <label className="text-[10px] font-bold uppercase text-[#6E5340]">Goal (kg) *</label>
                <input type="number" step="0.1" value={weightGoalKg} onChange={(e) => setWeightGoalKg(e.target.value)} placeholder="65" className="w-full mt-1 bg-transparent text-2xl font-display font-bold outline-none" />
              </div>
            </div>

            <div className="flex gap-1.5">
              {(['sedentary', 'light', 'moderate', 'active'] as ActivityId[]).map((a) => (
                <button key={a} type="button" onClick={() => setActivityLevel(a)} className="flex-1 py-2 rounded-xl text-[10px] font-bold capitalize border" style={{ backgroundColor: activityLevel === a ? theme.accent : '#FFFFFF', borderColor: activityLevel === a ? theme.accent : '#DDD3C9', color: activityLevel === a ? '#FFFFFF' : '#3F2C21' }}>
                  {a}
                </button>
              ))}
            </div>

            {gender === 'female' ? (
              <div className="bg-white border border-[#E8CFD6] rounded-2xl p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-[#8A4557]">
                  <span className="flex items-center gap-1.5"><CalendarClock className="w-3.5 h-3.5" /> Cycle tracking</span>
                  <button type="button" onClick={() => setPeriodTrackerEnabled((v) => !v)} className={`w-10 h-5 rounded-full p-0.5 ${periodTrackerEnabled ? 'bg-[#8A4557]' : 'bg-[#D9BDC5]'}`}>
                    <div className={`w-4 h-4 rounded-full bg-white transition-transform ${periodTrackerEnabled ? 'translate-x-5' : ''}`} />
                  </button>
                </div>
                {periodTrackerEnabled && (
                  <div className="grid grid-cols-2 gap-2">
                    <input type="date" value={lastPeriodStartDate} onChange={(e) => setLastPeriodStartDate(e.target.value)} className="rounded-lg bg-[#FAF2F4] px-2.5 py-1.5 text-xs outline-none" />
                    <input type="number" min={20} max={45} value={cycleLengthDays} onChange={(e) => setCycleLengthDays(e.target.value)} placeholder="Days" className="rounded-lg bg-[#FAF2F4] px-2.5 py-1.5 text-xs font-bold outline-none" />
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-white border border-[#CBE0D6] rounded-2xl p-3.5 space-y-2">
                <div className="grid grid-cols-3 gap-1.5">
                  {(['lose', 'maintain', 'gain'] as FitnessGoal[]).map((fg) => (
                    <button key={fg} type="button" onClick={() => setFitnessGoal(fg)} className={`py-2 rounded-xl text-[11px] font-bold capitalize border ${fitnessGoal === fg ? 'bg-[#1E6B52] border-[#1E6B52] text-white' : 'bg-[#F4F8F6] border-[#CBE0D6] text-[#1E6B52]'}`}>
                      {fg}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 7. ROUTINE — Clean vertical timeline */}
        {currentStep === 'routine' && (
          <div className="space-y-5">
            <h2 className="font-display font-bold text-2xl">Your daily rhythm.</h2>
            <div className="relative pl-5 space-y-4 border-l-2 border-[#DFCFC0]">
              <div><ClockTimePicker label="Wake up" value={wakeTime} onChange={setWakeTime} accentColor="#7A543B" /></div>
              <div><ClockTimePicker label="Sleep" value={sleepTime} onChange={setSleepTime} accentColor="#7A543B" /></div>
            </div>
            <div className="flex flex-wrap gap-2">
              {suggestedHabits.map((h) => (
                <button key={h} type="button" onClick={() => setSelectedHabits((prev) => prev.includes(h) ? prev.filter((x) => x !== h) : [...prev, h])} className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${selectedHabits.includes(h) ? 'bg-[#7A543B] border-[#7A543B] text-white' : 'bg-white border-[#E3D4C5] text-[#6B4D38]'}`}>
                  {h}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between text-xs font-bold">
              <span>Quiet water &amp; bedtime reminders</span>
              <button type="button" onClick={() => setDailyReminders((r) => !r)} className={`w-11 h-6 rounded-full p-0.5 ${dailyReminders ? 'bg-[#7A543B]' : 'bg-[#D6C5B5]'}`}>
                <div className={`w-5 h-5 rounded-full bg-white transition-transform ${dailyReminders ? 'translate-x-5' : ''}`} />
              </button>
            </div>
          </div>
        )}

        {/* 8. GOOGLE DRIVE & CALENDAR (Optional, onboarding-only connection) */}
        {currentStep === 'google' && (
          <div className="space-y-4">
            <div>
              <h2 className="font-display font-bold text-2xl">Connect Google?</h2>
              <p className="text-xs text-[#4B6E5C] mt-1 leading-relaxed">
                Optional — link your own Google Drive and Calendar once here so everything stays backed up and synced automatically.
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="p-3.5 rounded-2xl bg-white border border-[#CFE0D2] flex items-start gap-3">
                <span className="w-9 h-9 rounded-xl bg-[#EAF4F6] text-[#1E7585] flex items-center justify-center shrink-0">
                  <HardDrive className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-xs font-bold text-[#1A382B]">Google Drive Backup</p>
                  <p className="text-[11px] text-[#4B6E5C]">Saves your encrypted backup, reminders &amp; monthly PDFs to your own Drive.</p>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-white border border-[#CFE0D2] flex items-start gap-3">
                <span className="w-9 h-9 rounded-xl bg-[#EEF4FA] text-[#3B628A] flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-xs font-bold text-[#1A382B]">2-Way Google Calendar</p>
                  <p className="text-[11px] text-[#4B6E5C]">Syncs Day Planner events, exams, reminders &amp; buddy focus prep alerts.</p>
                </div>
              </div>
            </div>

            {googleEmail ? (
              <div className="p-3.5 rounded-2xl bg-[#E3F1EA] border border-[#9ECDB6] flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#1D7A5F] flex items-center gap-1.5 truncate">
                  <Check className="w-4 h-4 shrink-0" /> Connected: {googleEmail}
                </span>
              </div>
            ) : (
              <button
                type="button"
                disabled={googleBusy}
                onClick={async () => {
                  if (!isGoogleAuthNativePlatform()) {
                    toast('Google Sign-In runs inside the HeyPal Android APK');
                    return;
                  }
                  setGoogleBusy(true);
                  try {
                    const st = await connectGoogleCore();
                    setGoogleEmail(st.email || 'Google account linked');
                    toast.success('Drive & Calendar connected');
                    // Kick off initial backup & calendar sync silently
                    backupAllToGoogleDrive().catch(() => {});
                    syncGoogleCalendarTwoWay().catch(() => {});
                  } catch (err: any) {
                    toast.error(err?.message || 'Could not connect Google');
                  } finally {
                    setGoogleBusy(false);
                  }
                }}
                className="w-full py-3.5 rounded-2xl bg-[#2A6B4F] text-white text-sm font-bold flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-60"
              >
                <ShieldCheck className="w-4 h-4" />
                {googleBusy ? 'Connecting...' : 'Connect Drive & Calendar'}
              </button>
            )}

            <p className="text-[10px] text-[#5D7466] leading-relaxed text-center">
              Zero third-party servers. You can revoke access anytime inside Google Account settings or skip and finish setup now.
            </p>
          </div>
        )}
      </div>

      {/* Bottom CTA */}
      <div className="flex items-center gap-3 mt-8">
        {stepIdx > 0 && (
          <button type="button" onClick={() => setStepIdx((i) => Math.max(0, i - 1))} className="h-12 px-5 rounded-full bg-white border border-[#E3D4C5] text-[#6B4D38] font-bold text-sm flex items-center gap-1 active:scale-95">
            <ArrowLeft className="w-4 h-4" />
          </button>
        )}
        {stepIdx < steps.length - 1 ? (
          <button type="button" onClick={() => { if (validate()) setStepIdx((i) => i + 1); }} className="flex-1 h-12 rounded-full text-white font-bold text-sm flex items-center justify-center gap-2 active:scale-95" style={{ backgroundColor: theme.accent }}>
            {currentStep === 'welcome' ? 'Start Setup' : 'Continue'} <ArrowRight className="w-4 h-4" />
          </button>
        ) : (
          <button type="button" onClick={handleFinish} className="flex-1 h-12 rounded-full text-white font-bold text-sm flex items-center justify-center gap-2 active:scale-95" style={{ backgroundColor: theme.accent }}>
            <Check className="w-4 h-4" /> {googleEmail ? 'Build My Plan' : 'Skip & Build Plan'}
          </button>
        )}
      </div>
    </div>
  );
}
