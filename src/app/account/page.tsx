'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  User,
  Wallet,
  Bell,
  FileText,
  RefreshCw,
  Check,
  ChevronRight,
  ChevronDown,
  ShieldCheck,
  MessageCircle,
  Lock,
  Fingerprint,
  Clock,
  HelpCircle,
  ArrowRight,
  Copy,
  Download,
  Upload,
  ShieldAlert,
} from 'lucide-react';
import { BottomNav } from '@/components/BottomNav';
import { KoraAvatar } from '@/components/KoraAvatar';
import { PageSkeleton } from '@/components/ui/PageSkeleton';
import { ClockTimePicker } from '@/components/ClockTimePicker';
import { useKoraGsapEntrance } from '@/components/KoraGsapMotion';
import { type DBKoraProfile, type FitnessGoal, type UserGender } from '@/lib/db';
import {
  cmToFtIn,
  computeLevelFromXp,
  ensureKoraProfile,
  ftInToCm,
  formatHeight,
  formatLitres,
  litresToMl,
  updateKoraProfile,
} from '@/lib/koraStore';
import {
  checkBatteryOptimizationIgnored,
  getKoraNotificationPermissionState,
  requestIgnoreBatteryOptimization,
  requestKoraNotificationPermission,
  scheduleStaggeredDailyFlow,
} from '@/lib/koraNotifications';
import {
  exportLocalBackup,
  isBackupEncrypted,
  restoreLocalBackup,
} from '@/lib/localBackup';
import { downloadMonthlyPdfReport } from '@/lib/koraPdfReport';
import {
  checkBiometricAvailable,
  isBiometricPlatform,
  promptBiometricUnlock,
} from '@/lib/nativeBiometric';
import {
  PROACTIVE_OPTIONS,
  TONE_OPTIONS,
  type CompanionTone,
  type ProactiveFrequency,
} from '@/lib/koraCompanionEngine';
import { isMinorUser } from '@/lib/koraSafety';
import { getStorageHealthReport, type StorageHealthReport } from '@/lib/storageHealth';
import {
  clearQuietMode,
  formatQuietRemaining,
  getQuietModeState,
  setQuietModeForHours,
  setQuietModeUntilDate,
  setQuietModeUntilEndOfDay,
  type QuietModeState,
} from '@/lib/quietMode';
import { getWidgetTheme, setWidgetTheme, type WidgetThemeMode } from '@/lib/koraWidgetBridge';
import { appNavigate } from '@/lib/utils';
import toast from 'react-hot-toast';

type SectionKey = null | 'profile' | 'money' | 'companion' | 'routine' | 'reports';

const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const GOAL_LIST: Array<{ id: 'health' | 'focus' | 'wellness'; label: string }> = [
  { id: 'health', label: 'Health' },
  { id: 'focus', label: 'Focus & Tasks' },
  { id: 'wellness', label: 'Mood & Journal' },
];
const OCCUPATIONS: Array<{ id: NonNullable<DBKoraProfile['occupation']>; label: string }> = [
  { id: 'student', label: 'Student' },
  { id: 'working', label: 'Full-Time' },
  { id: 'freelancer', label: 'Freelancer' },
  { id: 'business', label: 'Business' },
  { id: 'other', label: 'Other' },
];

export default function AccountPage() {
  const [form, setForm] = useState<DBKoraProfile | null>(null);
  const [openSection, setOpenSection] = useState<SectionKey>(null);
  const [waterGoalL, setWaterGoalL] = useState('2.5');
  const [heightUnit, setHeightUnit] = useState<'ft' | 'cm'>('ft');
  const [heightFt, setHeightFt] = useState('5');
  const [heightIn, setHeightIn] = useState('7');
  const [saving, setSaving] = useState(false);
  const [permState, setPermState] = useState<'granted' | 'denied' | 'prompt' | 'unsupported'>('prompt');
  const [batteryOk, setBatteryOk] = useState(true);
  const [backupPass, setBackupPass] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);
  const [faqOpen, setFaqOpen] = useState(false);
  const [storageHealth, setStorageHealth] = useState<StorageHealthReport | null>(null);
  const [quietState, setQuietState] = useState<QuietModeState>({ untilIso: null, label: '' });
  const [quietDate, setQuietDate] = useState('');
  const [widgetTheme, setWidgetThemeState] = useState<WidgetThemeMode>('cream');

  const scopeRef = useKoraGsapEntrance([Boolean(form)]);

  const load = useCallback(async () => {
    const [p, perm, batt] = await Promise.all([
      ensureKoraProfile(),
      getKoraNotificationPermissionState(),
      checkBatteryOptimizationIgnored(),
    ]);
    setForm(p);
    setWaterGoalL(String(parseFloat(((p.waterGoalMl || 2500) / 1000).toFixed(2))));
    const conv = cmToFtIn(p.heightCm || 170);
    setHeightFt(String(conv.ft));
    setHeightIn(String(conv.inches));
    setPermState(perm);
    setBatteryOk(batt);
    setQuietState(getQuietModeState());
    setWidgetThemeState(getWidgetTheme());
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggleGoal = (id: 'health' | 'focus' | 'wellness') => {
    if (!form) return;
    const cur = form.primaryGoals || [];
    const optionalCount = cur.filter((g) => g !== 'money').length;
    if (cur.includes(id)) {
      if (optionalCount <= 1) {
        toast('Keep at least one life area.');
        return;
      }
      setForm({ ...form, primaryGoals: cur.filter((g) => g !== id) });
    } else {
      setForm({ ...form, primaryGoals: Array.from(new Set([...cur, 'money' as const, id])) });
    }
  };

  const toggleRestDay = (idx: number) => {
    if (!form) return;
    const cur = form.restDays || [];
    if (cur.includes(idx)) setForm({ ...form, restDays: cur.filter((d) => d !== idx) });
    else if (cur.length >= 2) toast('Max 2 planned rest days per week.');
    else setForm({ ...form, restDays: [...cur, idx] });
  };

  const switchUnit = (unit: 'ft' | 'cm') => {
    if (!form || unit === heightUnit) return;
    if (unit === 'cm') {
      setForm({ ...form, heightCm: ftInToCm(parseInt(heightFt, 10) || 5, parseInt(heightIn, 10) || 7) });
    } else {
      const conv = cmToFtIn(form.heightCm || 170);
      setHeightFt(String(conv.ft));
      setHeightIn(String(conv.inches));
    }
    setHeightUnit(unit);
  };

  const handleSave = async () => {
    if (!form) return;
    if (!form.userName.trim()) {
      toast.error('Please enter your name.');
      return;
    }
    const resolvedCm =
      heightUnit === 'cm'
        ? Math.max(100, Math.min(250, Number(form.heightCm) || 170))
        : ftInToCm(parseInt(heightFt, 10) || 5, parseInt(heightIn, 10) || 7);

    setSaving(true);
    try {
      const updated = await updateKoraProfile({
        userName: form.userName.trim(),
        age: form.age,
        gender: form.gender,
        occupation: form.occupation,
        roleFocusLabel: form.roleFocusLabel?.trim() || undefined,
        dailyTargetHours: form.dailyTargetHours ? Math.max(0.5, Math.min(16, Number(form.dailyTargetHours))) : undefined,
        workStartTime: form.occupation === 'working' || form.occupation === 'business' ? form.workStartTime : undefined,
        workEndTime: form.occupation === 'working' || form.occupation === 'business' ? form.workEndTime : undefined,
        invoiceReminderDay: form.occupation === 'freelancer' ? Math.max(1, Math.min(28, Number(form.invoiceReminderDay) || 1)) : undefined,
        fitnessGoal: form.fitnessGoal || 'maintain',
        workoutsEnabled: Boolean(form.workoutsEnabled),
        workoutDaysPerWeek: Math.max(1, Math.min(7, Number(form.workoutDaysPerWeek) || 4)),
        waistCm: form.gender === 'male' && form.waistCm ? Math.max(40, Math.min(200, Number(form.waistCm))) : undefined,
        lastPeriodStartDate: form.gender === 'female' ? form.lastPeriodStartDate : undefined,
        companionName: form.companionName?.trim() || 'HeyPal',
        companionTone: form.companionTone || 'warm',
        memoryEnabled: form.memoryEnabled !== false,
        encryptionEnabled: form.encryptionEnabled !== false,
        proactiveFrequency: form.proactiveFrequency || 'light',
        primaryGoals: Array.from(new Set([...(form.primaryGoals || []), 'money' as const])),
        currency: form.currency,
        monthlyBudget: Math.max(0, Number(form.monthlyBudget) || 0),
        waterGoalMl: Math.max(500, litresToMl(parseFloat(waterGoalL) || 2.5)),
        stepGoal: Math.max(1000, Number(form.stepGoal) || 8000),
        sleepGoalHours: Math.max(4, Math.min(12, Number(form.sleepGoalHours) || 8)),
        heightCm: resolvedCm,
        weightGoalKg: form.weightGoalKg,
        wakeTime: form.wakeTime || '07:00',
        sleepTime: form.sleepTime || '23:00',
        defaultFocusMin: Math.max(5, Math.min(120, Number(form.defaultFocusMin) || 25)),
        waterRemindersEnabled: Boolean(form.waterRemindersEnabled),
        waterIntervalHours: Number(form.waterIntervalHours) || 2,
        sleepWindDownReminder: Boolean(form.sleepWindDownReminder),
        periodTrackerEnabled: form.gender === 'female' ? Boolean(form.periodTrackerEnabled) : false,
        cycleLengthDays: Math.max(20, Math.min(45, Number(form.cycleLengthDays) || 28)),
        restDays: form.restDays || [0],
      });
      await scheduleStaggeredDailyFlow(updated);
      setForm(updated);
      toast.success('Settings saved');
    } catch {
      toast.error('Could not save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleEnableAlerts = async () => {
    const ok = await requestKoraNotificationPermission();
    setPermState(await getKoraNotificationPermissionState());
    if (ok && form) {
      await scheduleStaggeredDailyFlow(form);
      toast.success('Alerts & quick actions enabled');
    } else if (!ok) {
      toast.error('Allow notifications in phone settings.');
    }
  };

  if (!form) {
    return (
      <PageSkeleton
        bgClass="bg-[#FAF6F1]"
        cardClass="bg-white border border-[#E5D7C8]"
        barClass="bg-[#EAE0D5]"
        heroHeightClass="h-32"
        rows={5}
      />
    );
  }

  const lvl = computeLevelFromXp(form.xp || 0);
  const toggleSection = (key: SectionKey) => setOpenSection((prev) => (prev === key ? null : key));

  const rowHeader = (key: Exclude<SectionKey, null>, icon: React.ReactNode, title: string, sub: string, iconBg: string) => {
    const open = openSection === key;
    return (
      <button
        type="button"
        onClick={() => toggleSection(key)}
        className="w-full p-4 flex items-center gap-3 text-left"
      >
        <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: iconBg }}>
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-[#3F2C21]">{title}</p>
          <p className="text-[11px] text-[#8A6D57] truncate">{sub}</p>
        </div>
        {open ? <ChevronDown className="w-4 h-4 text-[#8A6D57] shrink-0" /> : <ChevronRight className="w-4 h-4 text-[#B39B87] shrink-0" />}
      </button>
    );
  };

  return (
    <div ref={scopeRef} className="min-h-screen bg-[#FAF6F1] text-[#3F2C21] pb-28">
      <header className="sticky top-0 z-30 bg-[#FAF6F1] border-b border-[#E3D4C5] px-5 pt-5 pb-3.5 safe-pt flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => appNavigate('/kora/')} className="w-9 h-9 rounded-full bg-white border border-[#E3D4C5] flex items-center justify-center text-[#7A543B] active:scale-95" aria-label="Back to Home">
            <ArrowLeft className="w-4 h-4" />
          </button>
          <h1 className="font-display font-bold text-xl text-[#3F2C21]">Settings</h1>
        </div>
        <button type="button" onClick={handleSave} disabled={saving} className="px-4 py-2 rounded-full bg-[#7A543B] text-white text-xs font-bold flex items-center gap-1.5 active:scale-95 disabled:opacity-50">
          <Check className="w-3.5 h-3.5" /> {saving ? 'Saving' : 'Save'}
        </button>
      </header>

      <main className="px-4 pt-4 space-y-3">
        {/* Compact Profile Summary + Level Progress */}
        <section className="bg-white border border-[#E3D4C5] rounded-3xl p-4 flex items-center gap-3.5" data-gsap="card">
          <KoraAvatar paletteId={form.palette} auraId={form.aura} accessoryId={form.accessory} eyeStyle={form.eyeStyle} cheekStyle={form.cheekStyle} size={56} interactive={false} />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-display font-bold text-lg text-[#3F2C21] truncate leading-tight">{form.userName}</p>
            <p className="text-[11px] text-[#8A6D57]">
              Level {lvl.level} • {lvl.currentLevelXp}/{lvl.nextLevelXp} XP • {form.streak}d streak
            </p>
            <div className="h-1.5 rounded-full bg-[#F1E6DA] overflow-hidden">
              <div className="h-full rounded-full bg-[#7A543B]" style={{ width: `${Math.round(lvl.progress * 100)}%` }} />
            </div>
            <p className="text-[10px] text-[#1D7A5F] font-semibold flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" /> Private on this device
            </p>
          </div>
        </section>

        {/* Minimal Grouped Settings Accordion */}
        <section className="bg-white border border-[#E3D4C5] rounded-3xl overflow-hidden divide-y divide-[#F0E6DA]" data-gsap="card">
          {/* 1. Profile & Body */}
          <div>
            {rowHeader(
              'profile',
              <User className="w-4 h-4 text-[#7A543B]" />,
              'Profile & Body',
              `${form.age || '—'} yrs • ${form.gender || '—'} • ${formatHeight(form.heightCm)}`,
              '#F4EAE0'
            )}
            {openSection === 'profile' && (
              <div className="px-4 pb-4 space-y-3 border-t border-[#F4ECE2] pt-3">
                <input value={form.userName} onChange={(e) => setForm({ ...form, userName: e.target.value })} className="w-full rounded-xl coffee-input px-3.5 py-2 text-sm outline-none" placeholder="Your name" />
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] font-semibold text-[#8A6D57]">Age</label>
                    <input type="number" value={form.age || ''} onChange={(e) => setForm({ ...form, age: Number(e.target.value) })} className="w-full mt-0.5 rounded-xl coffee-input px-2.5 py-2 text-xs font-bold outline-none" />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-[#8A6D57]">Gender</label>
                    <select value={form.gender || 'other'} onChange={(e) => setForm({ ...form, gender: e.target.value as UserGender })} className="w-full mt-0.5 rounded-xl coffee-input px-1.5 py-2 text-xs font-bold outline-none">
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-[#8A6D57]">Role</label>
                    <select value={form.occupation || 'student'} onChange={(e) => setForm({ ...form, occupation: e.target.value as DBKoraProfile['occupation'] })} className="w-full mt-0.5 rounded-xl coffee-input px-1.5 py-2 text-xs font-bold outline-none">
                      {OCCUPATIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                    </select>
                  </div>
                </div>

                {/* Height unit + Water/Steps/Sleep targets */}
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] font-semibold text-[#8A6D57]">Height</span>
                  <div className="flex rounded-lg border border-[#E3D4C5] overflow-hidden text-[10px] font-bold">
                    <button type="button" onClick={() => switchUnit('ft')} className={`px-2 py-0.5 ${heightUnit === 'ft' ? 'bg-[#7A543B] text-white' : 'bg-[#FAF6F1] text-[#7A543B]'}`}>ft/in</button>
                    <button type="button" onClick={() => switchUnit('cm')} className={`px-2 py-0.5 ${heightUnit === 'cm' ? 'bg-[#7A543B] text-white' : 'bg-[#FAF6F1] text-[#7A543B]'}`}>cm</button>
                  </div>
                </div>
                {heightUnit === 'ft' ? (
                  <div className="grid grid-cols-2 gap-2">
                    <input type="number" min={3} max={8} value={heightFt} onChange={(e) => setHeightFt(e.target.value)} placeholder="ft" className="rounded-xl coffee-input px-3 py-1.5 text-xs font-bold outline-none" />
                    <input type="number" min={0} max={11} value={heightIn} onChange={(e) => setHeightIn(e.target.value)} placeholder="in" className="rounded-xl coffee-input px-3 py-1.5 text-xs font-bold outline-none" />
                  </div>
                ) : (
                  <input type="number" value={form.heightCm || 170} onChange={(e) => setForm({ ...form, heightCm: Number(e.target.value) })} className="w-full rounded-xl coffee-input px-3 py-1.5 text-xs font-bold outline-none" />
                )}

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] font-semibold text-[#8A6D57]">Water ({formatLitres(litresToMl(parseFloat(waterGoalL) || 0))})</label>
                    <input type="number" step="0.1" value={waterGoalL} onChange={(e) => setWaterGoalL(e.target.value)} className="w-full mt-0.5 rounded-xl coffee-input px-2 py-1.5 text-xs font-bold outline-none" />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-[#8A6D57]">Steps</label>
                    <input type="number" value={form.stepGoal} onChange={(e) => setForm({ ...form, stepGoal: Number(e.target.value) })} className="w-full mt-0.5 rounded-xl coffee-input px-2 py-1.5 text-xs font-bold outline-none" />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-[#8A6D57]">Sleep (h)</label>
                    <input type="number" step="0.5" value={form.sleepGoalHours} onChange={(e) => setForm({ ...form, sleepGoalHours: Number(e.target.value) })} className="w-full mt-0.5 rounded-xl coffee-input px-2 py-1.5 text-xs font-bold outline-none" />
                  </div>
                </div>

                {/* Gender-specific */}
                {form.gender === 'female' ? (
                  <div className="p-2.5 rounded-xl bg-[#FCF1F4] border border-[#EBD0D8] flex items-center justify-between">
                    <span className="text-xs font-bold text-[#7A3246]">Cycle Tracker</span>
                    <button type="button" onClick={() => setForm({ ...form, periodTrackerEnabled: !form.periodTrackerEnabled })} className={`w-10 h-5 rounded-full p-0.5 ${form.periodTrackerEnabled ? 'bg-[#A84D64]' : 'bg-[#DEC7CC]'}`}>
                      <div className={`w-4 h-4 rounded-full bg-white transition-transform ${form.periodTrackerEnabled ? 'translate-x-5' : ''}`} />
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['lose', 'maintain', 'gain'] as FitnessGoal[]).map((fg) => (
                      <button key={fg} type="button" onClick={() => setForm({ ...form, fitnessGoal: fg })} className={`py-1.5 rounded-lg text-[11px] font-bold capitalize border ${(form.fitnessGoal || 'maintain') === fg ? 'bg-[#1D7A5F] border-[#1D7A5F] text-white' : 'bg-[#EEF7F5] border-[#C7E3DB] text-[#1D7A5F]'}`}>{fg}</button>
                    ))}
                  </div>
                )}

                {/* Dedicated Workout Tab Toggle */}
                <div className="p-2.5 rounded-xl bg-[#EEF7F4] border border-[#C4DDD3] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#154C3D]">Workout Tab</span>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, workoutsEnabled: !form.workoutsEnabled })}
                      className={`w-10 h-5 rounded-full p-0.5 transition-colors ${form.workoutsEnabled ? 'bg-[#1D7A5F]' : 'bg-[#C4D7CF]'}`}
                      aria-label="Toggle Workout tab"
                    >
                      <div className={`w-4 h-4 rounded-full bg-white transition-transform ${form.workoutsEnabled ? 'translate-x-5' : ''}`} />
                    </button>
                  </div>
                  {form.workoutsEnabled && (
                    <div className="grid grid-cols-4 gap-1.5">
                      {[3, 4, 5, 6].map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setForm({ ...form, workoutDaysPerWeek: d })}
                          className={`py-1 rounded-lg text-[10px] font-bold border ${(form.workoutDaysPerWeek || 4) === d ? 'bg-[#1D7A5F] border-[#1D7A5F] text-white' : 'bg-white border-[#C4DDD3] text-[#1D7A5F]'}`}
                        >
                          {d}d/wk
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Optional life areas (Money is always built in) */}
                <div className="pt-1 space-y-1.5">
                  <p className="text-[10px] font-semibold text-[#8A6D57]">Extra Home &amp; Life Sections (Money is built in)</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {GOAL_LIST.map((g) => {
                      const active = (form.primaryGoals || []).includes(g.id);
                      return (
                        <button key={g.id} type="button" onClick={() => toggleGoal(g.id)} className={`py-1.5 px-2 rounded-xl text-[10px] font-bold border ${active ? 'bg-[#7A543B] border-[#7A543B] text-white' : 'bg-[#FAF6F1] border-[#E3D4C5] text-[#6B4D38]'}`}>
                          {g.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 2. Money & Budget */}
          <div>
            {rowHeader(
              'money',
              <Wallet className="w-4 h-4 text-[#2A6B4F]" />,
              'Money & Budget',
              `${form.currency || 'INR'} • ${Number(form.monthlyBudget || 0).toLocaleString()} / month`,
              '#E5F1EA'
            )}
            {openSection === 'money' && (
              <div className="px-4 pb-4 pt-3 border-t border-[#F4ECE2] grid grid-cols-2 gap-2.5">
                <select value={form.currency || 'INR'} onChange={(e) => setForm({ ...form, currency: e.target.value })} className="rounded-xl bg-[#F1F7F3] border border-[#C5DEC9] px-3 py-2 text-xs font-bold text-[#1A382B] outline-none">
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                  <option value="AED">AED</option>
                </select>
                <input type="number" value={form.monthlyBudget} onChange={(e) => setForm({ ...form, monthlyBudget: Number(e.target.value) })} className="rounded-xl bg-[#F1F7F3] border border-[#C5DEC9] px-3 py-2 text-xs font-bold text-[#1A382B] outline-none" placeholder="Monthly budget" />
              </div>
            )}
          </div>

          {/* 3. Companion & Privacy */}
          <div>
            {rowHeader(
              'companion',
              <MessageCircle className="w-4 h-4 text-[#B5673B]" />,
              'Companion & Privacy',
              `${form.companionName || 'HeyPal'} • ${TONE_OPTIONS.find((t) => t.id === (form.companionTone || 'warm'))?.label}`,
              '#FFF1E2'
            )}
            {openSection === 'companion' && (
              <div className="px-4 pb-4 pt-3 border-t border-[#F4ECE2] space-y-2.5">
                <p className="text-[11px] text-[#7A6150]">AI companion — not a human or therapist.{isMinorUser(form.age) ? ' Under-18 teen safety limits active.' : ''}</p>
                <div className="grid grid-cols-2 gap-2">
                  <input value={form.companionName || 'HeyPal'} onChange={(e) => setForm({ ...form, companionName: e.target.value })} placeholder="Buddy name" className="rounded-xl coffee-input px-3 py-2 text-xs font-bold outline-none" />
                  <select value={form.companionTone || 'warm'} onChange={(e) => setForm({ ...form, companionTone: e.target.value as CompanionTone })} className="rounded-xl coffee-input px-2 py-2 text-xs font-bold outline-none">
                    {TONE_OPTIONS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {PROACTIVE_OPTIONS.map((o) => (
                    <button key={o.id} type="button" onClick={() => setForm({ ...form, proactiveFrequency: o.id as ProactiveFrequency })} className={`py-1.5 rounded-xl text-[10px] font-bold border ${(form.proactiveFrequency || 'light') === o.id ? 'bg-[#1D7A5F] border-[#1D7A5F] text-white' : 'bg-[#EEF7F5] border-[#C7E3DB] text-[#1D7A5F]'}`}>{o.label}</button>
                  ))}
                </div>
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>Remember chat details</span>
                  <button type="button" onClick={() => setForm({ ...form, memoryEnabled: form.memoryEnabled === false })} className={`w-10 h-5 rounded-full p-0.5 ${form.memoryEnabled !== false ? 'bg-[#6B518A]' : 'bg-[#D6CEDE]'}`}>
                    <div className={`w-4 h-4 rounded-full bg-white transition-transform ${form.memoryEnabled !== false ? 'translate-x-5' : ''}`} />
                  </button>
                </div>
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="flex items-center gap-1"><Lock className="w-3.5 h-3.5 text-[#1D7A5F]" /> Encrypt chats &amp; memories</span>
                  <button type="button" onClick={() => setForm({ ...form, encryptionEnabled: form.encryptionEnabled === false })} className={`w-10 h-5 rounded-full p-0.5 ${form.encryptionEnabled !== false ? 'bg-[#1D7A5F]' : 'bg-[#C4D6CF]'}`}>
                    <div className={`w-4 h-4 rounded-full bg-white transition-transform ${form.encryptionEnabled !== false ? 'translate-x-5' : ''}`} />
                  </button>
                </div>
                <div className="flex items-center justify-between text-xs font-semibold">
                  <div className="pr-2">
                    <span className="flex items-center gap-1"><Fingerprint className="w-3.5 h-3.5 text-[#2A6B4F]" /> App lock (Fingerprint / PIN)</span>
                    <span className="text-[10px] font-normal text-[#7A6150]">Protects Journal, Chats &amp; Money</span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const next = !form.biometricLockEnabled;
                      if (next) {
                        if (!isBiometricPlatform()) {
                          toast('Fingerprint lock activates on the Android app');
                          return;
                        }
                        const avail = await checkBiometricAvailable();
                        if (!avail) {
                          toast.error('Set up fingerprint or screen lock on your phone first');
                          return;
                        }
                        const res = await promptBiometricUnlock(
                          'Enable App Lock',
                          'Verify once to protect HeyPal'
                        );
                        if (!res.verified) {
                          toast.error('Verification cancelled');
                          return;
                        }
                      }
                      const updated = { ...form, biometricLockEnabled: next };
                      setForm(updated);
                      await updateKoraProfile({ biometricLockEnabled: next });
                      toast.success(next ? 'App lock enabled' : 'App lock turned off');
                    }}
                    className={`w-10 h-5 rounded-full p-0.5 shrink-0 ${form.biometricLockEnabled ? 'bg-[#2A6B4F]' : 'bg-[#C4D6CF]'}`}
                    aria-label="Toggle fingerprint or PIN app lock"
                  >
                    <div className={`w-4 h-4 rounded-full bg-white transition-transform ${form.biometricLockEnabled ? 'translate-x-5' : ''}`} />
                  </button>
                </div>
                <button type="button" onClick={() => appNavigate('/chat/')} className="w-full py-2 rounded-xl bg-[#FFF1E2] border border-[#EBCFB0] text-xs font-bold text-[#B5673B] flex items-center justify-center gap-1">
                  Open Chat &amp; Memories <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* 4. Routine & Alarms */}
          <div>
            {rowHeader(
              'routine',
              <Bell className="w-4 h-4 text-[#1E7585]" />,
              'Routine & Alarms',
              `${form.wakeTime || '07:00'}–${form.sleepTime || '23:00'} • ${permState === 'granted' ? 'Alerts On' : 'Alerts Off'}`,
              '#E8F5F7'
            )}
            {openSection === 'routine' && (
              <div className="px-4 pb-4 pt-3 border-t border-[#F4ECE2] space-y-3">
                <div className="flex items-center justify-between">
                  <button type="button" onClick={() => appNavigate('/life/reminders/')} className="text-xs font-bold text-[#1E7585] flex items-center gap-1">Manage Alarms <ArrowRight className="w-3.5 h-3.5" /></button>
                  {permState !== 'granted' && (
                    <button type="button" onClick={handleEnableAlerts} className="px-2.5 py-1 rounded-full bg-[#1E7585] text-white text-[10px] font-bold">Enable Alerts</button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <ClockTimePicker label="Wake up" value={form.wakeTime || '07:00'} onChange={(v) => setForm({ ...form, wakeTime: v })} accentColor="#1E7585" />
                  <ClockTimePicker label="Sleep" value={form.sleepTime || '23:00'} onChange={(v) => setForm({ ...form, sleepTime: v })} accentColor="#1E7585" />
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold flex items-center gap-1.5"><Clock className="w-3.5 h-3.5 text-[#1E7585]" /> Focus length</span>
                  <select value={form.defaultFocusMin || 25} onChange={(e) => setForm({ ...form, defaultFocusMin: Number(e.target.value) })} className="rounded-xl bg-[#F2F7F7] border border-[#CFE0E0] px-2.5 py-1.5 text-xs font-bold outline-none">
                    <option value={15}>15 min</option>
                    <option value={25}>25 min</option>
                    <option value={50}>50 min</option>
                  </select>
                </div>
                <div>
                  <p className="text-[10px] font-semibold text-[#8A6D57] mb-1">Planned Rest Days (max 2)</p>
                  <div className="grid grid-cols-7 gap-1">
                    {DAY_LABELS.map((d, i) => (
                      <button key={i} type="button" onClick={() => toggleRestDay(i)} className={`h-8 rounded-lg text-[11px] font-bold border ${(form.restDays || []).includes(i) ? 'bg-[#7A543B] border-[#7A543B] text-white' : 'bg-[#FAF6F1] border-[#E3D4C5] text-[#6B4D38]'}`}>{d}</button>
                    ))}
                  </div>
                </div>

                {/* Quiet Hours / Exam Mode */}
                <div className="p-3 rounded-xl bg-[#FAF6F1] border border-[#E5D7C8] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-bold text-[#3F2C21]">Quiet Hours / Exam Mode</p>
                      <p className="text-[10px] text-[#8A6D57]">
                        {quietState.untilIso
                          ? `${quietState.label} · ${formatQuietRemaining(quietState.untilIso)}`
                          : 'Mutes nudges only — exact alarms & medicines still ring'}
                      </p>
                    </div>
                    {quietState.untilIso && (
                      <button
                        type="button"
                        onClick={async () => {
                          setQuietState(clearQuietMode());
                          if (form) await scheduleStaggeredDailyFlow(form);
                          toast.success('Daily nudges resumed');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#2A6B4F] text-white text-[10px] font-bold shrink-0"
                      >
                        Resume
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const s = setQuietModeForHours(2, 'Quiet 2h');
                        setQuietState(s);
                        if (form) await scheduleStaggeredDailyFlow(form);
                        toast.success('Nudges muted for 2 hours');
                      }}
                      className="flex-1 py-1.5 rounded-lg bg-white border border-[#DECDBE] text-[10px] font-bold text-[#5E402B]"
                    >
                      2h
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const s = setQuietModeUntilEndOfDay();
                        setQuietState(s);
                        if (form) await scheduleStaggeredDailyFlow(form);
                        toast.success('Nudges muted for today');
                      }}
                      className="flex-1 py-1.5 rounded-lg bg-white border border-[#DECDBE] text-[10px] font-bold text-[#5E402B]"
                    >
                      Today
                    </button>
                    <input
                      type="date"
                      value={quietDate}
                      onChange={async (e) => {
                        const v = e.target.value;
                        setQuietDate(v);
                        if (!v) return;
                        const s = setQuietModeUntilDate(v);
                        setQuietState(s);
                        if (form) await scheduleStaggeredDailyFlow(form);
                        toast.success(`Exam Mode until ${v}`);
                      }}
                      className="rounded-lg bg-white border border-[#DECDBE] px-2 py-1 text-[10px] font-bold text-[#5E402B] outline-none"
                      aria-label="Mute nudges until date"
                    />
                  </div>
                </div>

                {/* Home Screen Widgets Theme Toggle */}
                <div className="p-3 rounded-xl bg-[#F4F7F3] border border-[#CFE3D6] flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold text-[#1A382B]">Home Widget Theme</p>
                    <p className="text-[10px] text-[#5D7466]">Updates all 5 Android widgets instantly</p>
                  </div>
                  <div className="flex p-0.5 rounded-xl bg-white border border-[#C6DCCB] shrink-0">
                    {([
                      { id: 'cream', label: 'Cream' },
                      { id: 'pine', label: 'Dark Pine' },
                    ] as Array<{ id: WidgetThemeMode; label: string }>).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={async () => {
                          setWidgetThemeState(opt.id);
                          await setWidgetTheme(opt.id);
                          toast.success(`Widgets set to ${opt.label}`);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors ${
                          widgetTheme === opt.id
                            ? opt.id === 'pine'
                              ? 'bg-[#0E2F26] text-[#7CE0B9]'
                              : 'bg-[#FAF6F1] text-[#3F2C21] border border-[#E0CFC0]'
                            : 'text-[#6A8174]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                {!batteryOk && (
                  <div className="p-3 rounded-xl bg-[#F2F7F7] border border-[#CFE0E0] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-[#1A3B42] flex items-center gap-1">
                        <ShieldAlert className="w-3.5 h-3.5 text-[#1E7585] shrink-0" /> Keep Alarms Reliable
                      </p>
                      <p className="text-[10px] text-[#557379] leading-snug">
                        Disable battery optimization for HeyPal so alarms ring on time.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await requestIgnoreBatteryOptimization();
                        window.setTimeout(() => checkBatteryOptimizationIgnored().then(setBatteryOk), 1500);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[#1E7585] text-white text-[10px] font-bold shrink-0"
                    >
                      Allow
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 5. Reports & Setup */}
          <div>
            {rowHeader(
              'reports',
              <FileText className="w-4 h-4 text-[#9E6E2B]" />,
              'Reports & Setup',
              'Monthly PDF report, setup & app info',
              '#FCF3E1'
            )}
            {openSection === 'reports' && (
              <div className="px-4 pb-4 pt-3 border-t border-[#F4ECE2] space-y-2.5">
                <div className="p-3 rounded-2xl bg-[#F4F7F3] border border-[#CFE3D6] space-y-2">
                  <p className="text-[11px] font-bold text-[#1A382B]">Encrypted Local Backup (.heypal)</p>
                  <input
                    type="password"
                    value={backupPass}
                    onChange={(e) => setBackupPass(e.target.value)}
                    placeholder="Optional passphrase (min 4 chars for AES-256)"
                    className="w-full rounded-xl bg-white border border-[#CFE3D6] px-3 py-2 text-xs outline-none"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={backupBusy}
                      onClick={async () => {
                        setBackupBusy(true);
                        try {
                          const res = await exportLocalBackup(backupPass);
                          toast.success(
                            `${res.encrypted ? 'Encrypted backup' : 'Backup'} saved (${res.recordCount} items)`
                          );
                        } catch (err: any) {
                          toast.error(err?.message || 'Backup failed');
                        } finally {
                          setBackupBusy(false);
                        }
                      }}
                      className="py-2 rounded-xl bg-[#2A6B4F] text-white text-[11px] font-bold flex items-center justify-center gap-1 disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" /> Save Backup
                    </button>
                    <label className="py-2 rounded-xl bg-white border border-[#2A6B4F] text-[#2A6B4F] text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" /> Restore File
                      <input
                        type="file"
                        accept=".heypal,.json,application/json"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          setBackupBusy(true);
                          try {
                            const txt = await file.text();
                            const enc = await isBackupEncrypted(txt);
                            if (enc && !backupPass.trim()) {
                              toast.error('Enter the passphrase above first, then pick the file again');
                              return;
                            }
                            const res = await restoreLocalBackup(txt, backupPass);
                            toast.success(`Restored ${res.restoredRecords} records`);
                            load();
                          } catch (err: any) {
                            toast.error(err?.message || 'Restore failed');
                          } finally {
                            setBackupBusy(false);
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
                <button type="button" onClick={() => downloadMonthlyPdfReport().then(() => toast.success('PDF downloaded')).catch(() => toast.error('PDF failed'))} className="w-full py-2.5 rounded-xl bg-[#FCF6EB] border border-[#E8D7B8] text-xs font-bold text-[#9E6E2B] flex items-center justify-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" /> Monthly PDF Report
                </button>
                <button type="button" onClick={() => appNavigate('/onboarding/')} className="w-full py-2.5 rounded-xl coffee-soft text-xs font-bold text-[#7A543B] flex items-center justify-center gap-1.5">
                  <RefreshCw className="w-3.5 h-3.5" /> Re-run Setup
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !faqOpen;
                    setFaqOpen(next);
                    if (next && !storageHealth) {
                      getStorageHealthReport().then(setStorageHealth).catch(() => {});
                    }
                  }}
                  className="w-full py-2 text-xs font-semibold text-[#7A6150] flex items-center justify-center gap-1"
                >
                  <HelpCircle className="w-3.5 h-3.5" /> {faqOpen ? 'Hide info' : 'About HeyPal'}
                </button>
                {faqOpen && (
                  <div className="p-3 rounded-xl bg-[#FAF6F1] text-[11px] text-[#6E5340] space-y-1.5">
                    <p>HeyPal v1.0.0 — all your data stays privately on this device.</p>
                    {storageHealth && (
                      <p className="text-[10px] text-[#8B715F]">
                        Storage: {storageHealth.usageMb} MB used
                        {storageHealth.persisted ? ' · Protected' : ''} · {storageHealth.txCount} txns, {storageHealth.habitCount} habits, {storageHealth.reminderCount} alarms, {storageHealth.journalCount} notes
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const diag = storageHealth
                          ? `HeyPal v1.0.0 | Alerts: ${permState} | BatteryOK: ${batteryOk} | Storage: ${storageHealth.usageMb}MB (persisted=${storageHealth.persisted}) | Counts: tx=${storageHealth.txCount},h=${storageHealth.habitCount},r=${storageHealth.reminderCount},j=${storageHealth.journalCount}`
                          : `HeyPal v1.0.0 | Alerts: ${permState} | BatteryOK: ${batteryOk}`;
                        navigator.clipboard?.writeText(diag).catch(() => {});
                        toast.success('Diagnostics copied');
                      }}
                      className="inline-flex items-center gap-1 font-bold text-[#7A543B] underline"
                    >
                      <Copy className="w-3 h-3" /> Copy diagnostics
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </main>
      <BottomNav />
    </div>
  );
}
