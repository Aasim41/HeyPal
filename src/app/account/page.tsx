'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  User,
  Wallet,
  HeartPulse,
  Bell,
  Calendar,
  FileText,
  RefreshCw,
  HelpCircle,
  Check,
  Copy,
  ShieldCheck,
  ArrowRight,
  Clock,
  CheckSquare,
  MessageCircle,
  Lock,
} from 'lucide-react';
import { BottomNav } from '@/components/BottomNav';
import { KoraAvatar } from '@/components/KoraAvatar';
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
  getKoraNotificationPermissionState,
  requestKoraNotificationPermission,
  scheduleSleepWindDown,
  scheduleSmartWaterReminders,
} from '@/lib/koraNotifications';
import { downloadMonthlyPdfReport } from '@/lib/koraPdfReport';
import {
  PROACTIVE_OPTIONS,
  TONE_OPTIONS,
  type CompanionTone,
  type ProactiveFrequency,
} from '@/lib/koraCompanionEngine';
import { isMinorUser } from '@/lib/koraSafety';
import { appNavigate } from '@/lib/utils';
import toast from 'react-hot-toast';

const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const GOAL_LIST: Array<{ id: 'money' | 'health' | 'focus' | 'wellness'; label: string }> = [
  { id: 'money', label: 'Money' },
  { id: 'health', label: 'Health' },
  { id: 'focus', label: 'Focus & Tasks' },
  { id: 'wellness', label: 'Mood & Journal' },
];
const OCCUPATIONS: Array<{ id: NonNullable<DBKoraProfile['occupation']>; label: string }> = [
  { id: 'student', label: 'Student' },
  { id: 'working', label: 'Full-Time Job' },
  { id: 'freelancer', label: 'Freelancer' },
  { id: 'business', label: 'Business' },
  { id: 'other', label: 'Other' },
];

export default function AccountPage() {
  const [form, setForm] = useState<DBKoraProfile | null>(null);
  const [waterGoalL, setWaterGoalL] = useState('2.5');
  const [heightUnit, setHeightUnit] = useState<'ft' | 'cm'>('ft');
  const [heightFt, setHeightFt] = useState('5');
  const [heightIn, setHeightIn] = useState('7');
  const [saving, setSaving] = useState(false);
  const [permState, setPermState] = useState<'granted' | 'denied' | 'prompt' | 'unsupported'>('prompt');
  const [faqOpen, setFaqOpen] = useState(false);

  const scopeRef = useKoraGsapEntrance([Boolean(form)]);

  const load = useCallback(async () => {
    const [p, perm] = await Promise.all([
      ensureKoraProfile(),
      getKoraNotificationPermissionState(),
    ]);
    setForm(p);
    setWaterGoalL(String(parseFloat(((p.waterGoalMl || 2500) / 1000).toFixed(2))));
    const conv = cmToFtIn(p.heightCm || 170);
    setHeightFt(String(conv.ft));
    setHeightIn(String(conv.inches));
    setPermState(perm);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggleGoal = (id: 'money' | 'health' | 'focus' | 'wellness') => {
    if (!form) return;
    const cur = form.primaryGoals || [];
    if (cur.includes(id)) {
      if (cur.length === 1) {
        toast('Keep at least one tracked area.');
        return;
      }
      setForm({ ...form, primaryGoals: cur.filter((g) => g !== id) });
    } else {
      setForm({ ...form, primaryGoals: [...cur, id] });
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
        companionName: form.companionName?.trim() || 'HeyPal',
        companionTone: form.companionTone || 'warm',
        memoryEnabled: form.memoryEnabled !== false,
        encryptionEnabled: form.encryptionEnabled !== false,
        proactiveFrequency: form.proactiveFrequency || 'light',
        occupation: form.occupation,
        roleFocusLabel: form.roleFocusLabel?.trim() || undefined,
        dailyTargetHours: form.dailyTargetHours ? Math.max(0.5, Math.min(16, Number(form.dailyTargetHours))) : undefined,
        workStartTime: form.occupation === 'working' || form.occupation === 'business' ? form.workStartTime : undefined,
        workEndTime: form.occupation === 'working' || form.occupation === 'business' ? form.workEndTime : undefined,
        invoiceReminderDay: form.occupation === 'freelancer' ? Math.max(1, Math.min(28, Number(form.invoiceReminderDay) || 1)) : undefined,
        fitnessGoal: form.fitnessGoal || 'maintain',
        waistCm: form.gender === 'male' && form.waistCm ? Math.max(40, Math.min(200, Number(form.waistCm))) : undefined,
        lastPeriodStartDate: form.gender === 'female' ? form.lastPeriodStartDate : undefined,
        primaryGoals: form.primaryGoals,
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
      await scheduleSmartWaterReminders(updated);
      await scheduleSleepWindDown(updated);
      setForm(updated);
      toast.success('All settings saved');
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
      await scheduleSmartWaterReminders(form);
      await scheduleSleepWindDown(form);
      toast.success('Notifications enabled');
    } else if (!ok) {
      toast.error('Allow notifications in your device settings.');
    }
  };

  if (!form) {
    return (
      <div className="min-h-screen bg-[#FAF6F1] flex items-center justify-center">
        <p className="text-sm font-medium text-[#8A6D57]">Loading account...</p>
      </div>
    );
  }

  const lvl = computeLevelFromXp(form.xp || 0);

  return (
    <div ref={scopeRef} className="min-h-screen bg-[#FAF6F1] text-[#3F2C21] pb-32">
      <header className="sticky top-0 z-30 bg-[#FAF6F1] border-b border-[#E3D4C5] px-5 pt-5 pb-3.5 safe-pt flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => appNavigate('/kora/')} className="w-9 h-9 rounded-full bg-white border border-[#E3D4C5] flex items-center justify-center text-[#7A543B] active:scale-95" aria-label="Back to Home">
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-display font-bold text-xl text-[#3F2C21]">Account &amp; Settings</h1>
            <p className="text-xs text-[#8A6D57]">Saved automatically across the app</p>
          </div>
        </div>
        <button type="button" onClick={handleSave} disabled={saving} className="px-4 py-2 rounded-xl bg-[#7A543B] text-white text-xs font-bold flex items-center gap-1.5 active:scale-95 disabled:opacity-50">
          <Check className="w-3.5 h-3.5" /> {saving ? 'Saving' : 'Save'}
        </button>
      </header>

      <main className="px-4 pt-4 space-y-3.5">
        <section className="bg-white border border-[#E3D4C5] rounded-3xl p-4 flex items-center gap-3.5" data-gsap="card">
          <KoraAvatar paletteId={form.palette} auraId={form.aura} accessoryId={form.accessory} size={58} interactive={false} />
          <div className="min-w-0 flex-1">
            <p className="font-display font-bold text-lg text-[#3F2C21] truncate">{form.userName}</p>
            <p className="text-xs text-[#8A6D57]">Level {lvl.level} • {form.streak} day streak • {formatHeight(form.heightCm)}</p>
            <p className="text-[11px] text-[#4F6F58] font-semibold mt-0.5 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" /> Saved privately on this device
            </p>
          </div>
        </section>

        {/* Tracked Sections Checklist */}
        <section className="bg-white border border-[#E3D4C5] rounded-3xl p-4 space-y-2.5" data-gsap="card">
          <div className="flex items-center gap-2 text-sm font-bold text-[#3F2C21]">
            <CheckSquare className="w-4 h-4 text-[#7A543B]" /> Visible Sections
          </div>
          <p className="text-xs text-[#8A6D57]">Only selected areas appear in Home, Life, and the bottom bar.</p>
          <div className="grid grid-cols-2 gap-2">
            {GOAL_LIST.map((g) => {
              const active = (form.primaryGoals || []).includes(g.id);
              return (
                <button key={g.id} type="button" onClick={() => toggleGoal(g.id)} className={`py-2.5 px-3 rounded-xl text-xs font-bold border flex items-center justify-between ${active ? 'bg-[#7A543B] border-[#7A543B] text-white' : 'bg-[#FAF6F1] border-[#E3D4C5] text-[#6B4D38]'}`}>
                  <span>{g.label}</span>
                  {active && <Check className="w-3.5 h-3.5" />}
                </button>
              );
            })}
          </div>
        </section>

        {/* Profile */}
        <section className="bg-white border border-[#E3D4C5] rounded-3xl p-4 space-y-3" data-gsap="card">
          <div className="flex items-center gap-2 text-sm font-bold text-[#3F2C21]">
            <User className="w-4 h-4 text-[#7A543B]" /> Profile Details
          </div>
          <input value={form.userName} onChange={(e) => setForm({ ...form, userName: e.target.value })} className="w-full rounded-xl coffee-input px-3.5 py-2.5 text-sm outline-none" placeholder="Your name" />
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-[11px] font-semibold text-[#8A6D57]">Age</label>
              <input type="number" value={form.age || ''} onChange={(e) => setForm({ ...form, age: Number(e.target.value) })} className="w-full mt-1 rounded-xl coffee-input px-3 py-2 text-sm outline-none" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[#8A6D57]">Gender</label>
              <select value={form.gender || 'other'} onChange={(e) => setForm({ ...form, gender: e.target.value as UserGender })} className="w-full mt-1 rounded-xl coffee-input px-2 py-2 text-sm outline-none">
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[#8A6D57]">Role</label>
              <select value={form.occupation || 'student'} onChange={(e) => setForm({ ...form, occupation: e.target.value as DBKoraProfile['occupation'] })} className="w-full mt-1 rounded-xl coffee-input px-2 py-2 text-sm outline-none">
                {OCCUPATIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 border-t border-[#ECE1D5]">
            <div className="col-span-2">
              <label className="text-[11px] font-semibold text-[#8A6D57]">
                {form.occupation === 'student' ? 'Course / Exam focus' : form.occupation === 'working' ? 'Job role' : form.occupation === 'freelancer' ? 'Main skill' : form.occupation === 'business' ? 'Business focus' : 'Main focus'}
              </label>
              <input value={form.roleFocusLabel || ''} onChange={(e) => setForm({ ...form, roleFocusLabel: e.target.value })} placeholder="Main focus" className="w-full mt-1 rounded-xl coffee-input px-3 py-2 text-xs outline-none" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[#8A6D57]">Hrs / day</label>
              <input type="number" step="0.5" min={0.5} max={16} value={form.dailyTargetHours || ''} onChange={(e) => setForm({ ...form, dailyTargetHours: Number(e.target.value) })} className="w-full mt-1 rounded-xl coffee-input px-2.5 py-2 text-xs font-bold outline-none" />
            </div>
          </div>

          {(form.occupation === 'working' || form.occupation === 'business') && (
            <div className="grid grid-cols-2 gap-2">
              <ClockTimePicker label="Shift start" value={form.workStartTime || '09:00'} onChange={(v) => setForm({ ...form, workStartTime: v })} accentColor="#38506B" />
              <ClockTimePicker label="Shift end" value={form.workEndTime || '18:00'} onChange={(v) => setForm({ ...form, workEndTime: v })} accentColor="#38506B" />
            </div>
          )}

          {form.occupation === 'freelancer' && (
            <div>
              <label className="text-[11px] font-semibold text-[#8A6D57]">Invoice reminder day (1–28)</label>
              <input type="number" min={1} max={28} value={form.invoiceReminderDay || 1} onChange={(e) => setForm({ ...form, invoiceReminderDay: Number(e.target.value) })} className="w-full mt-1 rounded-xl coffee-input px-3 py-2 text-xs font-bold outline-none" />
            </div>
          )}
        </section>

        {/* Money */}
        <section className="bg-white border border-[#D4E2D8] rounded-3xl p-4 space-y-3" data-gsap="card">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-bold text-[#1D3529]"><Wallet className="w-4 h-4 text-[#2D5241]" /> Money &amp; Budget</span>
            <button type="button" onClick={() => appNavigate('/bills/')} className="text-xs font-bold text-[#2D5241] flex items-center gap-1">Bills <ArrowRight className="w-3.5 h-3.5" /></button>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <select value={form.currency || 'INR'} onChange={(e) => setForm({ ...form, currency: e.target.value })} className="rounded-xl bg-[#F4F7F4] border border-[#CFE0D4] px-3 py-2 text-sm text-[#1D3529] outline-none">
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
              <option value="AED">AED</option>
            </select>
            <input type="number" value={form.monthlyBudget} onChange={(e) => setForm({ ...form, monthlyBudget: Number(e.target.value) })} className="rounded-xl bg-[#F4F7F4] border border-[#CFE0D4] px-3 py-2 text-sm text-[#1D3529] outline-none" placeholder="Monthly budget" />
          </div>
        </section>

        {/* Health Targets */}
        <section className="bg-white border border-[#D4E2D8] rounded-3xl p-4 space-y-3" data-gsap="card">
          <div className="flex items-center gap-2 text-sm font-bold text-[#1F3528]"><HeartPulse className="w-4 h-4 text-[#355C45]" /> Health Targets</div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#546B5D]">Height unit</span>
            <div className="flex rounded-lg border border-[#CFE0D4] overflow-hidden text-[10px] font-bold">
              <button type="button" onClick={() => switchUnit('ft')} className={`px-2.5 py-1 ${heightUnit === 'ft' ? 'bg-[#355C45] text-white' : 'bg-[#F4F8F5] text-[#355C45]'}`}>ft / in</button>
              <button type="button" onClick={() => switchUnit('cm')} className={`px-2.5 py-1 ${heightUnit === 'cm' ? 'bg-[#355C45] text-white' : 'bg-[#F4F8F5] text-[#355C45]'}`}>cm</button>
            </div>
          </div>
          {heightUnit === 'ft' ? (
            <div className="grid grid-cols-2 gap-2">
              <input type="number" min={3} max={8} value={heightFt} onChange={(e) => setHeightFt(e.target.value)} placeholder="ft" className="rounded-xl bg-[#F4F8F5] border border-[#CFE0D4] px-3 py-2 text-sm outline-none" />
              <input type="number" min={0} max={11} value={heightIn} onChange={(e) => setHeightIn(e.target.value)} placeholder="in" className="rounded-xl bg-[#F4F8F5] border border-[#CFE0D4] px-3 py-2 text-sm outline-none" />
            </div>
          ) : (
            <input type="number" value={form.heightCm || 170} onChange={(e) => setForm({ ...form, heightCm: Number(e.target.value) })} placeholder="cm" className="w-full rounded-xl bg-[#F4F8F5] border border-[#CFE0D4] px-3 py-2 text-sm outline-none" />
          )}

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-[11px] font-semibold text-[#546B5D]">Water ({formatLitres(litresToMl(parseFloat(waterGoalL) || 0))})</label>
              <input type="number" step="0.1" value={waterGoalL} onChange={(e) => setWaterGoalL(e.target.value)} className="w-full mt-1 rounded-xl bg-[#F4F8F5] border border-[#CFE0D4] px-2.5 py-2 text-xs font-bold outline-none" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[#546B5D]">Steps/day</label>
              <input type="number" value={form.stepGoal} onChange={(e) => setForm({ ...form, stepGoal: Number(e.target.value) })} className="w-full mt-1 rounded-xl bg-[#F4F8F5] border border-[#CFE0D4] px-2.5 py-2 text-xs font-bold outline-none" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[#546B5D]">Sleep (hrs)</label>
              <input type="number" step="0.5" value={form.sleepGoalHours} onChange={(e) => setForm({ ...form, sleepGoalHours: Number(e.target.value) })} className="w-full mt-1 rounded-xl bg-[#F4F8F5] border border-[#CFE0D4] px-2.5 py-2 text-xs font-bold outline-none" />
            </div>
          </div>

          {form.gender === 'female' ? (
            <div className="p-3 rounded-xl bg-[#FAF2F3] border border-[#E8D1D5] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#3F2029]">Cycle Tracker</span>
                <button type="button" onClick={() => setForm({ ...form, periodTrackerEnabled: !form.periodTrackerEnabled })} className={`w-11 h-6 rounded-full p-0.5 transition-colors ${form.periodTrackerEnabled ? 'bg-[#8A4557]' : 'bg-[#DEC7CC]'}`}>
                  <div className={`w-5 h-5 rounded-full bg-white transition-transform ${form.periodTrackerEnabled ? 'translate-x-5' : ''}`} />
                </button>
              </div>
              {form.periodTrackerEnabled && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-semibold text-[#7C5660]">Last start date</label>
                    <input type="date" value={form.lastPeriodStartDate || ''} onChange={(e) => setForm({ ...form, lastPeriodStartDate: e.target.value })} className="w-full mt-1 rounded-lg bg-white border border-[#E8D1D5] px-2 py-1.5 text-xs outline-none" />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-[#7C5660]">Cycle length (days)</label>
                    <input type="number" min={20} max={45} value={form.cycleLengthDays || 28} onChange={(e) => setForm({ ...form, cycleLengthDays: Number(e.target.value) })} className="w-full mt-1 rounded-lg bg-white border border-[#E8D1D5] px-2 py-1.5 text-xs font-bold outline-none" />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-[#F4F8F6] border border-[#CBE0D6] space-y-2">
              <label className="text-[11px] font-semibold text-[#546B5D]">Fitness goal</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['lose', 'maintain', 'gain'] as FitnessGoal[]).map((fg) => (
                  <button key={fg} type="button" onClick={() => setForm({ ...form, fitnessGoal: fg })} className={`py-1.5 rounded-lg text-[11px] font-bold capitalize border ${(form.fitnessGoal || 'maintain') === fg ? 'bg-[#1E6B52] border-[#1E6B52] text-white' : 'bg-white border-[#CBE0D6] text-[#1E6B52]'}`}>
                    {fg}
                  </button>
                ))}
              </div>
              {form.gender === 'male' && (
                <div>
                  <label className="text-[11px] font-semibold text-[#546B5D]">Waist (cm, for waist/height ratio)</label>
                  <input type="number" value={form.waistCm || ''} onChange={(e) => setForm({ ...form, waistCm: e.target.value ? Number(e.target.value) : undefined })} placeholder="e.g. 84" className="w-full mt-1 rounded-lg bg-white border border-[#CBE0D6] px-2.5 py-1.5 text-xs outline-none" />
                </div>
              )}
            </div>
          )}
        </section>

        {/* Companion, Safety & Privacy */}
        <section className="bg-white border border-[#E8CBB0] rounded-3xl p-4 space-y-3" data-gsap="card">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-bold text-[#3F2C21]"><MessageCircle className="w-4 h-4 text-[#B5673B]" /> AI Companion &amp; Privacy</span>
            <button type="button" onClick={() => appNavigate('/chat/')} className="text-xs font-bold text-[#B5673B] flex items-center gap-1">Chat &amp; Memory <ArrowRight className="w-3.5 h-3.5" /></button>
          </div>
          <p className="text-[11px] text-[#7A6150]">AI companion — not a human or therapist. No guilt-tripping reminders.{isMinorUser(form.age) ? ' Under-18 teen safety limits are active.' : ''}</p>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] font-semibold text-[#8A6D57]">Buddy name</label>
              <input value={form.companionName || 'HeyPal'} onChange={(e) => setForm({ ...form, companionName: e.target.value })} className="w-full mt-1 rounded-xl coffee-input px-3 py-2 text-xs font-bold outline-none" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-[#8A6D57]">Tone</label>
              <select value={form.companionTone || 'warm'} onChange={(e) => setForm({ ...form, companionTone: e.target.value as CompanionTone })} className="w-full mt-1 rounded-xl coffee-input px-2 py-2 text-xs font-bold outline-none">
                {TONE_OPTIONS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-[#8A6D57]">Proactive follow-up frequency</label>
            <div className="grid grid-cols-2 gap-1.5 mt-1">
              {PROACTIVE_OPTIONS.map((o) => (
                <button key={o.id} type="button" onClick={() => setForm({ ...form, proactiveFrequency: o.id as ProactiveFrequency })} className={`py-2 rounded-xl text-[11px] font-bold border ${(form.proactiveFrequency || 'light') === o.id ? 'bg-[#1D7A5F] border-[#1D7A5F] text-white' : 'bg-[#EEF7F5] border-[#C7E3DB] text-[#1D7A5F]'}`}>{o.label}</button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-[#3F2C21]">
              <span>Remember chat details</span>
              <button type="button" onClick={() => setForm({ ...form, memoryEnabled: form.memoryEnabled === false })} className={`w-10 h-5 rounded-full p-0.5 ${form.memoryEnabled !== false ? 'bg-[#6B518A]' : 'bg-[#D6CEDE]'}`}>
                <div className={`w-4 h-4 rounded-full bg-white transition-transform ${form.memoryEnabled !== false ? 'translate-x-5' : ''}`} />
              </button>
            </div>
            <div className="flex items-center justify-between text-xs font-semibold text-[#3F2C21]">
              <span className="flex items-center gap-1"><Lock className="w-3.5 h-3.5 text-[#1D7A5F]" /> Encrypt chats &amp; memories</span>
              <button type="button" onClick={() => setForm({ ...form, encryptionEnabled: form.encryptionEnabled === false })} className={`w-10 h-5 rounded-full p-0.5 ${form.encryptionEnabled !== false ? 'bg-[#1D7A5F]' : 'bg-[#C4D6CF]'}`}>
                <div className={`w-4 h-4 rounded-full bg-white transition-transform ${form.encryptionEnabled !== false ? 'translate-x-5' : ''}`} />
              </button>
            </div>
          </div>
        </section>

        {/* Routine & Clock Time Settings */}
        <section className="bg-white border border-[#CFE0E0] rounded-3xl p-4 space-y-3" data-gsap="card">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-bold text-[#1D393B]"><Bell className="w-4 h-4 text-[#2A585A]" /> Routine &amp; Alerts</span>
            {permState === 'granted' ? (
              <span className="px-2.5 py-1 rounded-full bg-[#E3F0EC] text-[#255244] text-[10px] font-bold">Alerts On</span>
            ) : (
              <button type="button" onClick={handleEnableAlerts} className="px-2.5 py-1 rounded-full bg-[#2A585A] text-white text-[10px] font-bold">Enable Alerts</button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <ClockTimePicker label="Wake up" value={form.wakeTime || '07:00'} onChange={(v) => setForm({ ...form, wakeTime: v })} accentColor="#2A585A" />
            <ClockTimePicker label="Sleep" value={form.sleepTime || '23:00'} onChange={(v) => setForm({ ...form, sleepTime: v })} accentColor="#2A585A" />
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#1D393B] flex items-center gap-1.5"><Clock className="w-3.5 h-3.5 text-[#2A585A]" /> Default focus length</span>
            <select value={form.defaultFocusMin || 25} onChange={(e) => setForm({ ...form, defaultFocusMin: Number(e.target.value) })} className="rounded-xl bg-[#F2F7F7] border border-[#CFE0E0] px-3 py-1.5 text-xs font-bold outline-none">
              <option value={15}>15 min</option>
              <option value={25}>25 min</option>
              <option value={50}>50 min</option>
            </select>
          </div>
        </section>

        {/* Planned Rest Days */}
        <section className="bg-white border border-[#E3D4C5] rounded-3xl p-4 space-y-2.5" data-gsap="card">
          <div className="flex items-center gap-2 text-sm font-bold text-[#3F2C21]"><Calendar className="w-4 h-4 text-[#7A543B]" /> Planned Rest Days (max 2)</div>
          <div className="grid grid-cols-7 gap-1.5">
            {DAY_LABELS.map((d, i) => (
              <button key={i} type="button" onClick={() => toggleRestDay(i)} className={`h-9 rounded-xl text-xs font-bold border ${(form.restDays || []).includes(i) ? 'bg-[#7A543B] border-[#7A543B] text-white' : 'bg-[#FAF6F1] border-[#E3D4C5] text-[#6B4D38]'}`}>{d}</button>
            ))}
          </div>
        </section>

        {/* Data & Backup (Monthly Report + Re-run Setup only) */}
        <section className="bg-white border border-[#E3D4C5] rounded-3xl p-4 space-y-2.5" data-gsap="card">
          <h2 className="text-sm font-bold text-[#3F2C21]">Data &amp; Reports</h2>
          <button type="button" onClick={() => downloadMonthlyPdfReport().then(() => toast.success('PDF downloaded')).catch(() => toast.error('PDF failed'))} className="w-full py-2.5 rounded-xl bg-[#FCF6EB] border border-[#E8D7B8] text-xs font-bold text-[#9E6E2B] flex items-center justify-center gap-1.5"><FileText className="w-3.5 h-3.5" /> Monthly PDF Report</button>
          <button type="button" onClick={() => appNavigate('/onboarding/')} className="w-full py-2.5 rounded-xl coffee-soft text-xs font-bold text-[#7A543B] flex items-center justify-center gap-1.5"><RefreshCw className="w-3.5 h-3.5" /> Re-run Setup</button>
        </section>

        {/* Help */}
        <section className="bg-white border border-[#E3D4C5] rounded-3xl p-4 space-y-2" data-gsap="card">
          <button type="button" onClick={() => setFaqOpen((v) => !v)} className="w-full flex items-center justify-between text-sm font-bold text-[#3F2C21]">
            <span className="flex items-center gap-2"><HelpCircle className="w-4 h-4 text-[#7A543B]" /> Help &amp; About</span>
            <span className="text-xs text-[#8A6D57]">{faqOpen ? 'Hide' : 'Show'}</span>
          </button>
          {faqOpen && (
            <div className="space-y-2 text-xs text-[#6E5340] pt-2 border-t border-[#ECE1D5]">
              <p><strong>Saved once:</strong> Every profile detail and goal you enter stays permanently on your phone until you change it here.</p>
              <button type="button" onClick={() => { navigator.clipboard?.writeText(`HeyPal v1.0.0 | Goals: ${(form.primaryGoals || []).join(',')} | Alerts: ${permState}`).catch(() => {}); toast.success('Diagnostics copied'); }} className="inline-flex items-center gap-1.5 font-bold text-[#7A543B] underline pt-1">
                <Copy className="w-3.5 h-3.5" /> Copy diagnostics summary
              </button>
            </div>
          )}
          <p className="text-[11px] text-[#8A6D57]">HeyPal version 1.0.0</p>
        </section>
      </main>
      <BottomNav />
    </div>
  );
}
