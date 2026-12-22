'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Droplets,
  Footprints,
  Moon,
  Dumbbell,
  Scale,
  Plus,
  Minus,
  Trash2,
  Check,
  Activity,
  Bike,
  Timer,
  Trophy,
  Zap,
  Accessibility,
  Flame,
  Calendar,
  Pill,
  AlertTriangle,
  RotateCw,
  X,
} from 'lucide-react';
import { CircularProgress } from '@/components/CircularProgress';
import { ClockTimePicker } from '@/components/ClockTimePicker';
import {
  db,
  generateId,
  nowISO,
  todayISO,
  type DBHealthLog,
  type DBKoraProfile,
  type DBMedicine,
  type DBWorkout,
  type WorkoutType,
} from '@/lib/db';
import {
  addWater,
  awardXp,
  computePersonalizedPlan,
  ensureKoraProfile,
  formatHeight,
  formatLitres,
  formatTime12h,
  getTodayHealthLog,
  logWorkout,
  saveHealthLog,
  toLocalDateStr,
  WORKOUT_CATALOG,
} from '@/lib/koraStore';
import { cancelNotificationById, makeNumericId, scheduleMedicineWithResult } from '@/lib/koraNotifications';
import { getStepSensorPermission, requestStepSensorPermission, syncPhoneStepsToHealthLog } from '@/lib/nativeStepCounter';
import { subscribeDataUpdated } from '@/lib/dataEvents';
import { appNavigate } from '@/lib/utils';
import toast from 'react-hot-toast';

type DrawerType = null | 'water' | 'steps' | 'sleep' | 'move' | 'vitals' | 'medicine';

const WORKOUT_ICON: Record<WorkoutType, typeof Dumbbell> = {
  walking: Footprints,
  running: Activity,
  gym: Dumbbell,
  cycling: Bike,
  yoga: Accessibility,
  sports: Trophy,
  hiit: Zap,
  stretching: Timer,
};

export function HealthPanel() {
  const [profile, setProfile] = useState<DBKoraProfile | null>(null);
  const [todayLog, setTodayLog] = useState<DBHealthLog | null>(null);
  const [recentLogs, setRecentLogs] = useState<DBHealthLog[]>([]);
  const [workouts, setWorkouts] = useState<DBWorkout[]>([]);
  const [meds, setMeds] = useState<DBMedicine[]>([]);
  const [drawer, setDrawer] = useState<DrawerType>(null);
  const [stepPerm, setStepPerm] = useState<'granted' | 'denied' | 'prompt' | 'unavailable'>('unavailable');

  const [stepsInput, setStepsInput] = useState('');
  const [sleepInput, setSleepInput] = useState('');
  const [sleepQuality, setSleepQuality] = useState(4);
  const [weightInput, setWeightInput] = useState('');
  const [hrInput, setHrInput] = useState('');

  const [wType, setWType] = useState<WorkoutType>('walking');
  const [wTitle, setWTitle] = useState('');
  const [wMins, setWMins] = useState('30');
  const [wIntensity, setWIntensity] = useState<'light' | 'moderate' | 'intense'>('moderate');

  // Merged Medicines form state
  const [medName, setMedName] = useState('');
  const [medDose, setMedDose] = useState('');
  const [medTime, setMedTime] = useState('08:30');
  const [medStock, setMedStock] = useState('30');
  const [medLowAt, setMedLowAt] = useState('5');

  const load = useCallback(async () => {
    const [p, cur, logs, ws, medList] = await Promise.all([
      ensureKoraProfile(),
      getTodayHealthLog(),
      db.healthLogs.orderBy('date').reverse().limit(7).toArray().catch(() => []),
      db.workouts.orderBy('created_at').reverse().limit(15).toArray().catch(() => []),
      db.medicines.orderBy('timeHHMM').toArray().catch(() => []),
    ]);
    setProfile(p);
    setTodayLog(cur);
    setRecentLogs(logs);
    setWorkouts(ws);
    setMeds(medList);
    if (cur.sleepHours) setSleepInput(String(cur.sleepHours));
    if (cur.sleepQuality) setSleepQuality(cur.sleepQuality);
    if (cur.weightKg) setWeightInput(String(cur.weightKg));
    if (cur.restingHr) setHrInput(String(cur.restingHr));
  }, []);

  useEffect(() => {
    load();
    getStepSensorPermission().then((perm) => {
      setStepPerm(perm);
      if (perm === 'granted') {
        syncPhoneStepsToHealthLog().catch(() => {});
      }
    }).catch(() => {});
    return subscribeDataUpdated((kind) => {
      if (kind === 'all' || kind === 'health' || kind === 'medicines') load();
    });
  }, [load]);

  const latestLoggedWeight = todayLog?.weightKg || recentLogs.find((l) => l.weightKg && l.weightKg >= 20)?.weightKg;
  const plan = computePersonalizedPlan({
    age: profile?.age,
    gender: profile?.gender,
    heightCm: profile?.heightCm,
    weightKg: latestLoggedWeight || profile?.weightGoalKg || 68,
    activityLevel: profile?.activityLevel,
    fitnessGoal: profile?.fitnessGoal,
    waistCm: profile?.waistCm,
    lastPeriodStartDate: profile?.gender === 'female' ? profile?.lastPeriodStartDate : undefined,
    cycleLengthDays: profile?.cycleLengthDays,
  });

  const waterGoal = profile?.waterGoalMl || plan.waterGoalMl;
  const stepGoal = profile?.stepGoal || plan.stepGoal;
  const sleepGoal = profile?.sleepGoalHours || plan.sleepGoalHours;
  const todayStr = todayISO();
  const todayWorkoutMins = workouts.filter((w) => w.date === todayStr).reduce((s, w) => s + w.durationMin, 0);
  const todayCalories = workouts.filter((w) => w.date === todayStr).reduce((s, w) => s + w.caloriesEst, 0);

  const waterPct = Math.min(100, Math.round(((todayLog?.waterMl || 0) / Math.max(1, waterGoal)) * 100));
  const stepPct = Math.min(100, Math.round(((todayLog?.steps || 0) / Math.max(1, stepGoal)) * 100));
  const sleepPct = Math.min(100, Math.round(((todayLog?.sleepHours || 0) / Math.max(1, sleepGoal)) * 100));
  const movePct = Math.min(100, Math.round((todayWorkoutMins / 30) * 100));

  const healthScore = Math.round((waterPct + stepPct + sleepPct + movePct) / 4);
  const scoreLabel =
    healthScore >= 80 ? 'Strong day' : healthScore >= 50 ? 'Good progress' : 'Just getting started';

  const last7 = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return { iso: toLocalDateStr(d), day: d.toLocaleDateString(undefined, { weekday: 'narrow' }) };
  });
  const logMap = new Map(recentLogs.map((l) => [l.date, l]));
  const workoutDays = new Set(workouts.map((w) => w.date));

  const handleWater = async (delta: number) => {
    const next = await addWater(delta);
    setTodayLog(next);
    if (delta > 0) toast.success(`Added ${formatLitres(delta)} water`);
  };

  const handleSaveSteps = async (addAmount?: number) => {
    const val = addAmount !== undefined ? Math.max(0, (todayLog?.steps || 0) + addAmount) : parseInt(stepsInput, 10);
    if (!Number.isFinite(val) || val < 0) return;
    await saveHealthLog({ steps: val });
    setStepsInput('');
    await awardXp(6, 1);
    toast.success(`Steps: ${val.toLocaleString()}`);
    load();
  };

  const handleSaveSleep = async () => {
    const hrs = parseFloat(sleepInput);
    if (!Number.isFinite(hrs) || hrs <= 0 || hrs > 20) {
      toast.error('Enter hours between 0.5 and 20.');
      return;
    }
    await saveHealthLog({ sleepHours: hrs, sleepQuality });
    await awardXp(10, 2);
    toast.success(`Saved ${hrs} hrs sleep`);
    setDrawer(null);
    load();
  };

  const handleAddWorkout = async (e: React.FormEvent) => {
    e.preventDefault();
    const mins = parseInt(wMins, 10);
    if (!Number.isFinite(mins) || mins < 1) return;
    const entry = await logWorkout({ type: wType, title: wTitle, durationMin: mins, intensity: wIntensity });
    setWTitle('');
    toast.success(`Logged ${entry.title}`);
    setDrawer(null);
    load();
  };

  const handleSaveVitals = async () => {
    const patch: Partial<DBHealthLog> = {};
    if (weightInput) {
      const w = parseFloat(weightInput);
      if (Number.isFinite(w) && w >= 20 && w <= 300) patch.weightKg = w;
    }
    if (hrInput) {
      const hr = parseInt(hrInput, 10);
      if (Number.isFinite(hr) && hr >= 30 && hr <= 220) patch.restingHr = hr;
    }
    await saveHealthLog(patch);
    await awardXp(6, 1);
    toast.success('Vitals saved');
    setDrawer(null);
    load();
  };

  const handleAddMed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!medName.trim()) {
      toast.error('Enter medicine or supplement name.');
      return;
    }
    const med: DBMedicine = {
      id: generateId(),
      name: medName.trim(),
      dosage: medDose.trim() || '1 dose',
      timeHHMM: medTime,
      frequency: 'daily',
      pillsLeft: Math.max(0, parseInt(medStock, 10) || 0),
      lowAlertAt: Math.max(1, parseInt(medLowAt, 10) || 5),
      takenDates: [],
      notifId: makeNumericId(),
      created_at: nowISO(),
    };
    await db.medicines.put(med);
    const res = await scheduleMedicineWithResult(med);
    setMedName('');
    setMedDose('');
    if (!res.scheduled && res.reason === 'permission_denied') {
      toast.error('Medicine saved. Allow notifications in phone settings for alerts.');
    } else if (!res.scheduled && res.reason === 'error') {
      toast.error('Medicine saved, but could not schedule alert.');
    } else {
      toast.success('Medicine saved with daily alarm');
    }
    setDrawer(null);
    load();
  };

  const toggleMedTaken = async (m: DBMedicine) => {
    const done = m.takenDates?.includes(todayStr);
    const nextDates = done ? m.takenDates.filter((d) => d !== todayStr) : [...(m.takenDates || []), todayStr];
    const nextPills = done ? m.pillsLeft + 1 : Math.max(0, m.pillsLeft - 1);
    await db.medicines.update(m.id, { takenDates: nextDates, pillsLeft: nextPills });
    if (!done && nextPills <= m.lowAlertAt) {
      toast(`Low stock: ${m.name} (${nextPills} left)`);
    }
    load();
  };

  const medsTakenCount = meds.filter((m) => m.takenDates?.includes(todayStr)).length;
  const heroAccent = profile?.gender === 'female' ? '#A84D64' : '#1D7A5F';
  const heroTrack = profile?.gender === 'female' ? '#F3DCE2' : '#D9EDE6';

  const insight = plan.cyclePhase && profile?.gender === 'female' && profile.periodTrackerEnabled
    ? `${plan.cyclePhase.phase} phase (Day ${plan.cyclePhase.dayOfCycle}): ${plan.cyclePhase.tip}`
    : waterPct < 40
    ? `Another ${formatLitres(Math.max(250, waterGoal - (todayLog?.waterMl || 0)))} today keeps energy steady.`
    : sleepPct < 75 && (todayLog?.sleepHours || 0) > 0
    ? `Lighter sleep logged — aim for ${sleepGoal} hrs tonight.`
    : `Daily target: ${plan.calorieTarget.toLocaleString()} kcal & ${plan.proteinGrams} g protein.`;

  return (
    <div className="space-y-3.5">
      {/* Daily Health Score Ring */}
      <div className="bg-white border border-[#C7E3DB] rounded-3xl p-5 flex items-center gap-4" data-gsap="card">
        <CircularProgress value={healthScore} size={90} strokeWidth={9} color={heroAccent} trackColor={heroTrack}>
          <span className="font-display font-bold text-2xl text-[#193A30] leading-none">{healthScore}</span>
          <span className="text-[10px] font-semibold text-[#456B5E] mt-0.5">Score</span>
        </CircularProgress>
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: heroAccent }}>{scoreLabel}</p>
          <p className="font-display font-bold text-lg text-[#193A30] leading-snug mt-0.5">Daily Health Score</p>
          <p className="text-xs text-[#456B5E] mt-1 leading-snug">{insight}</p>
        </div>
      </div>

      {/* Female-Only Cycle Banner */}
      {profile?.gender === 'female' && profile.periodTrackerEnabled && plan.cyclePhase && (
        <button
          type="button"
          onClick={() => appNavigate('/life/cycle/')}
          data-gsap="card"
          className="w-full bg-[#FCF1F4] border border-[#EBD0D8] rounded-2xl p-3.5 flex items-center justify-between text-left active:scale-[0.99]"
        >
          <div className="flex items-center gap-2.5">
            <Calendar className="w-4 h-4 text-[#A84D64]" />
            <div>
              <p className="text-xs font-bold text-[#7A3246]">{plan.cyclePhase.phase} Phase • Day {plan.cyclePhase.dayOfCycle}</p>
              <p className="text-[11px] text-[#9B5E6F]">Next estimate in {plan.cyclePhase.daysUntilNext} days</p>
            </div>
          </div>
          <span className="text-[11px] font-bold text-[#A84D64]">View</span>
        </button>
      )}

      {/* 2×2 Metric Tiles */}
      <div className="grid grid-cols-2 gap-3" data-gsap="card">
        <button type="button" onClick={() => setDrawer('water')} className="bg-[#E8F5F7] border border-[#C6E2E7] rounded-3xl p-4 text-left space-y-2.5 active:scale-[0.98] transition-transform">
          <div className="flex items-center justify-between">
            <div className="w-9 h-9 rounded-xl bg-white text-[#1E7585] flex items-center justify-center"><Droplets className="w-4 h-4" /></div>
            <span className="text-xs font-bold text-[#1E7585]">{waterPct}%</span>
          </div>
          <div>
            <p className="font-display font-bold text-xl text-[#17424A]">{formatLitres(todayLog?.waterMl || 0)}</p>
            <p className="text-[11px] text-[#3F6B73]">of {formatLitres(waterGoal)} water</p>
            <div className="h-1.5 mt-2 rounded-full bg-[#CDE5E9] overflow-hidden">
              <div className="h-full rounded-full bg-[#1E7585] transition-all duration-300" style={{ width: `${waterPct}%` }} />
            </div>
          </div>
        </button>

        <button type="button" onClick={() => setDrawer('steps')} className="bg-white border border-[#C7E3DB] rounded-3xl p-4 text-left space-y-2.5 active:scale-[0.98] transition-transform">
          <div className="flex items-center justify-between">
            <div className="w-9 h-9 rounded-xl bg-[#E8F5F0] text-[#1D7A5F] flex items-center justify-center"><Footprints className="w-4 h-4" /></div>
            <span className="text-xs font-bold text-[#1D7A5F]">{stepPct}%</span>
          </div>
          <div>
            <p className="font-display font-bold text-xl text-[#193A30]">{(todayLog?.steps || 0).toLocaleString()}</p>
            <p className="text-[11px] text-[#456B5E]">of {stepGoal.toLocaleString()} steps</p>
          </div>
        </button>

        <button type="button" onClick={() => setDrawer('sleep')} className="bg-[#F5F2FA] border border-[#DCD2EB] rounded-3xl p-4 text-left space-y-2.5 active:scale-[0.98] transition-transform">
          <div className="flex items-center justify-between">
            <div className="w-9 h-9 rounded-xl bg-white text-[#6B518A] flex items-center justify-center"><Moon className="w-4 h-4" /></div>
            <span className="text-xs font-bold text-[#6B518A]">{sleepPct}%</span>
          </div>
          <div>
            <p className="font-display font-bold text-xl text-[#342645]">{todayLog?.sleepHours ? `${todayLog.sleepHours}h` : 'Log'}</p>
            <p className="text-[11px] text-[#6B5A80]">Goal {sleepGoal} hrs sleep</p>
          </div>
        </button>

        <button type="button" onClick={() => setDrawer('move')} className="bg-[#FDF3EC] border border-[#ECCEB9] rounded-3xl p-4 text-left space-y-2.5 active:scale-[0.98] transition-transform">
          <div className="flex items-center justify-between">
            <div className="w-9 h-9 rounded-xl bg-white text-[#B56338] flex items-center justify-center"><Flame className="w-4 h-4" /></div>
            <span className="text-xs font-bold text-[#B56338]">{movePct}%</span>
          </div>
          <div>
            <p className="font-display font-bold text-xl text-[#422616]">{todayWorkoutMins} min</p>
            <p className="text-[11px] text-[#8C5E44]">~{todayCalories} kcal burned</p>
          </div>
        </button>
      </div>

      {/* MERGED: Medicines & Supplements Card */}
      <div className="bg-white border border-[#C6E2E7] rounded-3xl p-4 space-y-2.5" data-gsap="card">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#17424A] flex items-center gap-1.5">
              <Pill className="w-4 h-4 text-[#1E7585]" /> Medicines &amp; Supplements
            </h3>
            <p className="text-[11px] text-[#4E747B]">
              {meds.length === 0 ? 'Add daily reminders & refill counts' : `${medsTakenCount} of ${meds.length} taken today`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDrawer('medicine')}
            className="px-3 py-1.5 rounded-full bg-[#1E7585] text-white text-[11px] font-bold flex items-center gap-1 active:scale-95"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </div>

        {meds.length > 0 && (
          <div className="space-y-2 pt-1">
            {meds.map((m) => {
              const taken = m.takenDates?.includes(todayStr);
              const low = m.pillsLeft <= m.lowAlertAt;
              return (
                <div key={m.id} className="rounded-2xl bg-[#F3F9FA] border border-[#D4E8EB] p-3 space-y-1.5">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => toggleMedTaken(m)}
                      className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 ${taken ? 'bg-[#1E7585] border-[#1E7585] text-white' : 'bg-white border-[#9EC5CC]'}`}
                      aria-label="Mark medicine taken"
                    >
                      {taken && <Check className="w-3.5 h-3.5" />}
                    </button>
                    <div className="flex-1 min-w-0">
                      <p className={`text-xs font-bold truncate ${taken ? 'line-through text-[#6E9197]' : 'text-[#17424A]'}`}>{m.name}</p>
                      <p className="text-[10px] text-[#4E747B]">{m.dosage} • {formatTime12h(m.timeHHMM)} • {m.pillsLeft} left</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await cancelNotificationById(m.notifId);
                        await db.medicines.delete(m.id);
                        load();
                      }}
                      className="p-1 text-[#7BA0A6] hover:text-[#B04141]"
                      aria-label="Delete medicine"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {low && (
                    <div className="flex items-center justify-between bg-[#FDF2F0] border border-[#ECCBC4] rounded-lg px-2.5 py-1 text-[10px] text-[#9E3A32]">
                      <span className="flex items-center gap-1 font-semibold"><AlertTriangle className="w-3 h-3" /> Low stock ({m.pillsLeft} left)</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await db.medicines.update(m.id, { pillsLeft: m.pillsLeft + 30 });
                          toast.success(`Added 30 to ${m.name}`);
                          load();
                        }}
                        className="font-bold flex items-center gap-0.5 text-[#1E7585]"
                      >
                        <RotateCw className="w-2.5 h-2.5" /> +30
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Personalized Targets Card */}
      <div className="bg-white border border-[#C7E3DB] rounded-3xl p-4 space-y-3" data-gsap="card">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#193A30] flex items-center gap-1.5">
            <Scale className="w-4 h-4 text-[#1D7A5F]" /> Your Daily Targets
          </h3>
          <button type="button" onClick={() => setDrawer('vitals')} className="text-xs font-bold text-[#1D7A5F]">Update Vitals</button>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="p-2.5 rounded-xl bg-[#EEF7F5] border border-[#D4EAE3]">
            <p className="text-sm font-bold text-[#193A30]">{plan.calorieTarget}</p>
            <p className="text-[10px] text-[#456B5E]">kcal / day</p>
          </div>
          <div className="p-2.5 rounded-xl bg-[#EEF7F5] border border-[#D4EAE3]">
            <p className="text-sm font-bold text-[#193A30]">{plan.proteinGrams} g</p>
            <p className="text-[10px] text-[#456B5E]">Protein / day</p>
          </div>
          <div className="p-2.5 rounded-xl bg-[#EEF7F5] border border-[#D4EAE3]">
            <p className="text-sm font-bold text-[#193A30]">{plan.bmi ?? '—'}</p>
            <p className="text-[10px] text-[#456B5E]">{plan.bmi ? plan.bmiLabel : 'BMI'}</p>
          </div>
        </div>
        <p className="text-[11px] text-[#456B5E]">
          Height: <strong className="text-[#193A30]">{formatHeight(profile?.heightCm)}</strong>
          {plan.waistToHeight !== null ? ` • Waist/Height: ${plan.waistToHeight}` : ''}
        </p>
      </div>

      {/* 7-Day Health Tracking Grid */}
      <div className="bg-white border border-[#C7E3DB] rounded-3xl p-4 space-y-2.5" data-gsap="card">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#193A30]">Weekly Tracking Grid</h3>
          <span className="text-[10px] font-medium text-[#456B5E]">Last 7 days</span>
        </div>
        <div className="grid grid-cols-8 gap-1.5 items-center">
          <div />
          {last7.map((d) => (
            <div key={d.iso} className="text-center text-[10px] font-bold text-[#456B5E]">{d.day}</div>
          ))}
          {[
            { label: 'Water', hit: (iso: string) => (logMap.get(iso)?.waterMl || 0) >= waterGoal, color: '#1E7585' },
            { label: 'Steps', hit: (iso: string) => (logMap.get(iso)?.steps || 0) >= stepGoal, color: '#1D7A5F' },
            { label: 'Sleep', hit: (iso: string) => (logMap.get(iso)?.sleepHours || 0) >= Math.max(6, sleepGoal - 1), color: '#6B518A' },
            { label: 'Move', hit: (iso: string) => workoutDays.has(iso), color: '#B56338' },
          ].map((r) => (
            <React.Fragment key={r.label}>
              <span className="text-[11px] font-semibold text-[#2E4A3E]">{r.label}</span>
              {last7.map((d) => {
                const ok = r.hit(d.iso);
                return (
                  <div key={`${r.label}-${d.iso}`} className="h-6 rounded-md border flex items-center justify-center" style={{ backgroundColor: ok ? r.color : '#EEF7F5', borderColor: ok ? r.color : '#D2E6DF' }}>
                    {ok && <Check className="w-3 h-3 text-white" />}
                  </div>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* Bottom Sheet Drawers */}
      {drawer && (
        <div className="fixed inset-0 z-[120] bg-[#193A30]/40 flex items-end justify-center p-4" onClick={() => setDrawer(null)}>
          <div className="w-full max-w-md bg-white rounded-3xl border border-[#C7E3DB] p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-[#193A30] capitalize">
                {drawer === 'move' ? 'Log Workout' : drawer === 'medicine' ? 'Add Medicine' : `Log ${drawer}`}
              </h3>
              <button type="button" onClick={() => setDrawer(null)} aria-label="Close drawer" className="p-2 rounded-full bg-[#EEF7F5] text-[#1D7A5F]"><X className="w-4 h-4" /></button>
            </div>

            {drawer === 'water' && (
              <div className="space-y-4">
                <div className="flex items-center justify-center gap-5">
                  {/* Flat animated geometric water glass */}
                  <div className="relative w-16 h-24">
                    <div className="absolute inset-0 rounded-b-2xl rounded-t-md border-[2.5px] border-[#1E7585] bg-[#EDF7F9] overflow-hidden">
                      <div
                        className="absolute bottom-0 left-0 right-0 bg-[#2C93A6] transition-all duration-500 ease-out"
                        style={{ height: `${Math.max(4, waterPct)}%` }}
                      />
                    </div>
                  </div>
                  <div className="space-y-0.5">
                    <p className="font-display font-bold text-2xl text-[#17424A]">{formatLitres(todayLog?.waterMl || 0)}</p>
                    <p className="text-xs text-[#3F6B73]">of {formatLitres(waterGoal)} daily goal</p>
                    <p className="text-xs font-bold text-[#1E7585] pt-0.5">{waterPct}% complete</p>
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  <button type="button" onClick={() => handleWater(-250)} className="py-3 rounded-xl bg-[#F2F9FA] border border-[#C6E2E7] text-xs font-bold text-[#1E7585] flex items-center justify-center gap-0.5"><Minus className="w-3 h-3" />0.25L</button>
                  <button type="button" onClick={() => handleWater(250)} className="py-3 rounded-xl bg-[#E3F2F5] border border-[#BBDCE2] text-xs font-bold text-[#1E7585]">+0.25L</button>
                  <button type="button" onClick={() => handleWater(500)} className="py-3 rounded-xl bg-[#D1EAEF] border border-[#A5CFD7] text-xs font-bold text-[#155966]">+0.5L</button>
                  <button type="button" onClick={() => handleWater(1000)} className="py-3 rounded-xl bg-[#1E7585] text-xs font-bold text-white">+1 L</button>
                </div>
              </div>
            )}

            {drawer === 'steps' && (
              <div className="space-y-3">
                {stepPerm !== 'unavailable' && stepPerm !== 'granted' && (
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await requestStepSensorPermission();
                      setStepPerm(ok ? 'granted' : 'denied');
                      if (ok) {
                        const res = await syncPhoneStepsToHealthLog();
                        toast.success(res.steps > 0 ? `Synced ${res.steps.toLocaleString()} phone steps` : 'Automatic step tracking enabled');
                        load();
                      } else {
                        toast.error('Allow physical activity permission in phone settings.');
                      }
                    }}
                    className="w-full py-2.5 px-3 rounded-xl bg-[#EEF7F5] border border-[#1D7A5F] text-xs font-bold text-[#1D7A5F] flex items-center justify-center gap-1.5"
                  >
                    <Footprints className="w-3.5 h-3.5" /> Enable Automatic Phone Steps
                  </button>
                )}
                {stepPerm === 'granted' && (
                  <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#E8F5F0] border border-[#C2DFD5] text-[11px] font-semibold text-[#1D7A5F]">
                    <span>Synced with phone step sensor</span>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await syncPhoneStepsToHealthLog();
                        toast.success(`Steps: ${res.steps.toLocaleString()}`);
                        load();
                      }}
                      className="font-bold underline"
                    >
                      Refresh
                    </button>
                  </div>
                )}
                <div className="flex gap-2">
                  {[500, 1000, 2500].map((amt) => (
                    <button key={amt} type="button" onClick={() => handleSaveSteps(amt)} className="flex-1 py-2.5 rounded-xl bg-[#E8F5F0] border border-[#C2DFD5] text-xs font-bold text-[#1D7A5F]">+{amt}</button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input type="number" value={stepsInput} onChange={(e) => setStepsInput(e.target.value)} placeholder="Set exact steps" className="flex-1 rounded-xl bg-[#EEF7F5] border border-[#C7E3DB] px-3 py-2.5 text-sm outline-none" />
                  <button type="button" onClick={() => handleSaveSteps()} className="px-4 rounded-xl bg-[#1D7A5F] text-white text-xs font-bold">Save</button>
                </div>
              </div>
            )}

            {drawer === 'sleep' && (
              <div className="space-y-3">
                <input type="number" step="0.5" value={sleepInput} onChange={(e) => setSleepInput(e.target.value)} placeholder="Hours slept (e.g. 7.5)" className="w-full rounded-xl bg-[#F5F2FA] border border-[#DCD2EB] px-3.5 py-2.5 text-sm outline-none" />
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-[#6B5A80] mr-1">Quality:</span>
                  {[1, 2, 3, 4, 5].map((q) => (
                    <button key={q} type="button" onClick={() => setSleepQuality(q)} className={`w-8 h-8 rounded-lg text-xs font-bold border ${sleepQuality === q ? 'bg-[#6B518A] border-[#6B518A] text-white' : 'bg-[#F5F2FA] border-[#DCD2EB] text-[#6B518A]'}`}>{q}</button>
                  ))}
                </div>
                <button type="button" onClick={handleSaveSleep} className="w-full py-3 rounded-2xl bg-[#6B518A] text-white text-xs font-bold">Save Sleep</button>
              </div>
            )}

            {drawer === 'move' && (
              <form onSubmit={handleAddWorkout} className="space-y-3">
                <div className="grid grid-cols-4 gap-1.5">
                  {(Object.keys(WORKOUT_CATALOG) as WorkoutType[]).map((t) => {
                    const Icon = WORKOUT_ICON[t];
                    return (
                      <button key={t} type="button" onClick={() => setWType(t)} className={`py-2 rounded-xl text-[10px] font-bold border flex flex-col items-center gap-1 ${wType === t ? 'bg-[#B56338] border-[#B56338] text-white' : 'bg-[#FDF3EC] border-[#ECCEB9] text-[#B56338]'}`}>
                        <Icon className="w-4 h-4" />
                        {WORKOUT_CATALOG[t].label}
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input value={wTitle} onChange={(e) => setWTitle(e.target.value)} placeholder="Name (optional)" className="col-span-2 rounded-xl coffee-input px-3 py-2 text-xs outline-none" />
                  <input type="number" value={wMins} onChange={(e) => setWMins(e.target.value)} placeholder="Min" className="rounded-xl coffee-input px-3 py-2 text-xs outline-none" />
                </div>
                <div className="flex gap-1.5">
                  {(['light', 'moderate', 'intense'] as const).map((int) => (
                    <button key={int} type="button" onClick={() => setWIntensity(int)} className={`flex-1 py-2 rounded-lg text-[11px] font-bold capitalize border ${wIntensity === int ? 'bg-[#B56338] text-white border-[#B56338]' : 'bg-[#FDF3EC] text-[#8C5E44] border-[#ECCEB9]'}`}>{int}</button>
                  ))}
                </div>
                <button type="submit" className="w-full py-3 rounded-2xl bg-[#B56338] text-white text-xs font-bold flex items-center justify-center gap-1.5"><Plus className="w-4 h-4" /> Save Workout</button>

                {workouts.length > 0 && (
                  <div className="pt-2 border-t border-[#ECE1D5] max-h-32 overflow-y-auto space-y-1">
                    {workouts.slice(0, 4).map((w) => (
                      <div key={w.id} className="flex items-center justify-between text-xs py-1">
                        <span>{w.title} • {w.durationMin}m (~{w.caloriesEst} kcal)</span>
                        <button type="button" onClick={async () => { await db.workouts.delete(w.id); load(); }} className="text-[#B04141]"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    ))}
                  </div>
                )}
              </form>
            )}

            {drawer === 'vitals' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] font-semibold text-[#456B5E]">Weight (kg)</label>
                    <input type="number" step="0.1" value={weightInput} onChange={(e) => setWeightInput(e.target.value)} className="w-full mt-1 rounded-xl bg-[#EEF7F5] border border-[#C7E3DB] px-3 py-2 text-sm outline-none" />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[#456B5E]">Resting HR (bpm)</label>
                    <input type="number" value={hrInput} onChange={(e) => setHrInput(e.target.value)} className="w-full mt-1 rounded-xl bg-[#EEF7F5] border border-[#C7E3DB] px-3 py-2 text-sm outline-none" />
                  </div>
                </div>
                <button type="button" onClick={handleSaveVitals} className="w-full py-3 rounded-2xl bg-[#1D7A5F] text-white text-xs font-bold">Save Vitals</button>
              </div>
            )}

            {drawer === 'medicine' && (
              <form onSubmit={handleAddMed} className="space-y-3">
                <input value={medName} onChange={(e) => setMedName(e.target.value)} placeholder="Name (e.g. Vitamin D)" className="w-full rounded-xl bg-[#F3F9FA] border border-[#C6E2E7] px-3.5 py-2.5 text-sm outline-none" />
                <div className="grid grid-cols-2 gap-2.5">
                  <input value={medDose} onChange={(e) => setMedDose(e.target.value)} placeholder="Dose (e.g. 1 tablet)" className="rounded-xl bg-[#F3F9FA] border border-[#C6E2E7] px-3 py-2 text-xs outline-none" />
                  <ClockTimePicker label="Time" value={medTime} onChange={setMedTime} accentColor="#1E7585" />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] font-medium text-[#4E747B]">In stock</label>
                    <input type="number" value={medStock} onChange={(e) => setMedStock(e.target.value)} className="w-full mt-1 rounded-xl bg-[#F3F9FA] border border-[#C6E2E7] px-3 py-2 text-xs outline-none" />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-[#4E747B]">Alert when left</label>
                    <input type="number" value={medLowAt} onChange={(e) => setMedLowAt(e.target.value)} className="w-full mt-1 rounded-xl bg-[#F3F9FA] border border-[#C6E2E7] px-3 py-2 text-xs outline-none" />
                  </div>
                </div>
                <button type="submit" className="w-full py-3 rounded-2xl bg-[#1E7585] text-white text-xs font-bold flex items-center justify-center gap-1.5">
                  <Plus className="w-4 h-4" /> Save &amp; Set Reminder
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
