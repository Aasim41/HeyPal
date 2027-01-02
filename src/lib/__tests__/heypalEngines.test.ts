import { describe, expect, it } from 'vitest';
import {
  cmToFtIn,
  computeLevelFromXp,
  estimateCaloriesFromSteps,
  formatLitres,
  ftInToCm,
} from '../koraStore';
import {
  extractEventTopic,
  extractMemoryFromMessage,
  parseEventDateFromText,
} from '../koraCompanionEngine';
import { detectRecurringExpenses } from '../recurringDetector';
import { getHabitColor, suggestHabitReminderTime } from '../adaptiveEngine';
import { detectCrisis, isMinorUser } from '../koraSafety';
import { computeCelestialPosition } from '@/components/DynamicSkyBanner';
import { getAffinityTier, getPatAvailability, isCareTrioComplete } from '../buddyCare';
import { getMoodAdaptation } from '../moodAdapt';
import { formatQuietRemaining } from '../quietMode';
import { extractUtrFromText, parseUpiReceiptText } from '../upiReceiptParser';
import {
  buildWorkoutHeatmap,
  computeMuscleRecovery,
  computePersonalRecords,
  computeWeeklyWorkoutStats,
  computeWorkoutRank,
  estimateWorkoutCalories,
} from '../workoutStats';
import {
  applyPlanOverrides,
  computeProgressiveOverload,
  detectSetPr,
  estimateExercisesDurationMin,
  moveExercise,
  parseSetReps,
  estimate1Rm,
  inferDemoKindFromMuscle,
  pickAdaptiveSuggestion,
} from '../workoutAdaptive';
import type { DBHabit, DBTransaction, DBWorkout } from '../db';

describe('Health & Unit Calculations (koraStore)', () => {
  it('formats water accurately in litres', () => {
    expect(formatLitres(0)).toBe('0 L');
    expect(formatLitres(250)).toBe('0.25 L');
    expect(formatLitres(1500)).toBe('1.5 L');
    expect(formatLitres(2000)).toBe('2 L');
    expect(formatLitres(-100)).toBe('0 L');
  });

  it('converts cm <-> ft/in consistently', () => {
    const conv = cmToFtIn(170);
    expect(conv.ft).toBe(5);
    expect(conv.inches).toBe(7);
    expect(ftInToCm(5, 7)).toBe(170);
  });

  it('estimates calories burned from steps and body weight', () => {
    expect(estimateCaloriesFromSteps(0, 68)).toBe(0);
    expect(estimateCaloriesFromSteps(5000, 68)).toBe(200);
    expect(estimateCaloriesFromSteps(5000, 85)).toBeGreaterThan(estimateCaloriesFromSteps(5000, 60));
  });

  it('computes XP levels and progress bounds properly', () => {
    const lvl1 = computeLevelFromXp(0);
    expect(lvl1.level).toBe(1);
    expect(lvl1.progress).toBe(0);

    const lvl2 = computeLevelFromXp(120);
    expect(lvl2.level).toBe(2);
    expect(lvl2.progress).toBeGreaterThanOrEqual(0);
    expect(lvl2.progress).toBeLessThanOrEqual(1);
  });
});

describe('Memory Event Date & Topic Parsing (koraCompanionEngine)', () => {
  it('extracts event topics cleanly', () => {
    expect(extractEventTopic('I have an exam on Tuesday')).toBe('exam');
    expect(extractEventTopic('Job interview next Friday')).toBe('interview');
    expect(extractEventTopic('Doctor appointment tomorrow')).toBe('appointment');
  });

  it('parses natural relative dates and ISO dates', () => {
    expect(parseEventDateFromText('Meeting on 2027-01-15')).toBe('2027-01-15');
    const tomorrow = parseEventDateFromText('exam tomorrow');
    expect(tomorrow).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const tuesday = parseEventDateFromText('exam on Tuesday');
    expect(tuesday).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('extracts structured event memories with followUpDate', () => {
    const mem = extractMemoryFromMessage('I have a chemistry exam tomorrow');
    expect(mem).not.toBeNull();
    expect(mem?.category).toBe('notes');
    expect(mem?.followUpDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('Recurring Expense Detector (recurringDetector)', () => {
  it('spots monthly repeated merchants and projects next charge', () => {
    const txs: DBTransaction[] = [
      {
        id: '1',
        date: '2026-10-05',
        merchant_raw: 'Netflix',
        merchant_clean: 'Netflix',
        amount: 499,
        amount_paise: 49900,
        category: 'Entertainment',
        type: 'debit',
        source: 'sms',
      } as DBTransaction,
      {
        id: '2',
        date: '2026-11-05',
        merchant_raw: 'Netflix',
        merchant_clean: 'Netflix',
        amount: 499,
        amount_paise: 49900,
        category: 'Entertainment',
        type: 'debit',
        source: 'sms',
      } as DBTransaction,
      {
        id: '3',
        date: '2026-12-05',
        merchant_raw: 'Netflix',
        merchant_clean: 'Netflix',
        amount: 499,
        amount_paise: 49900,
        category: 'Entertainment',
        type: 'debit',
        source: 'sms',
      } as DBTransaction,
    ];
    const res = detectRecurringExpenses(txs);
    expect(res.insights.length).toBe(1);
    expect(res.insights[0].merchant).toBe('Netflix');
    expect(res.insights[0].avgAmount).toBe(499);
    expect(res.recurringTxIds.size).toBe(3);
  });

  it('ignores single one-off transactions', () => {
    const txs: DBTransaction[] = [
      {
        id: '1',
        date: '2026-12-10',
        merchant_raw: 'Local Cafe',
        merchant_clean: 'Local Cafe',
        amount: 120,
        amount_paise: 12000,
        category: 'Food',
        type: 'debit',
        source: 'manual',
      } as DBTransaction,
    ];
    const res = detectRecurringExpenses(txs);
    expect(res.insights.length).toBe(0);
  });
});

describe('Adaptive Habit Helpers (adaptiveEngine)', () => {
  it('staggers habit reminder times without collisions', () => {
    const first = suggestHabitReminderTime('Morning water', []);
    const second = suggestHabitReminderTime('Morning stretch', [first]);
    expect(second).not.toBe(first);
  });

  it('remaps legacy #7A543B color to distinct palette entries', () => {
    const h = { id: 'a', name: 'Read', color: '#7A543B' } as DBHabit;
    expect(getHabitColor(h, 0)).not.toBe('#7A543B');
    expect(getHabitColor(h, 1)).not.toBe(getHabitColor(h, 0));
  });
});

describe('Companion Safety Guardrails (koraSafety)', () => {
  it('detects minors accurately', () => {
    expect(isMinorUser(15)).toBe(true);
    expect(isMinorUser(17)).toBe(true);
    expect(isMinorUser(18)).toBe(false);
    expect(isMinorUser(undefined)).toBe(false);
  });

  it('flags explicit crisis text and ignores normal stress', () => {
    expect(detectCrisis('I want to kill myself', 20)).toBe(true);
    expect(detectCrisis('feeling tired after studying for my exam', 20)).toBe(false);
  });
});

describe('Sky Arc, Buddy Care & Mood Adaptation', () => {
  it('moves sun left->zenith->right during day and moon during night', () => {
    const dawn = computeCelestialPosition(6 * 60);
    const noon = computeCelestialPosition(12 * 60 + 15);
    const dusk = computeCelestialPosition(18 * 60 + 29);
    const midnight = computeCelestialPosition(0);

    expect(dawn.isSun).toBe(true);
    expect(noon.isSun).toBe(true);
    expect(dusk.isSun).toBe(true);
    expect(dawn.cx).toBeLessThan(noon.cx);
    expect(noon.cx).toBeLessThan(dusk.cx);
    expect(noon.cy).toBeLessThan(dawn.cy);
    expect(midnight.isSun).toBe(false);
    expect(midnight.cy).toBeLessThan(60);
  });

  it('limits pats to 3 per 2-hour window and detects care trio completion', () => {
    const now = 1_700_000_000_000;
    const state = {
      date: '2026-12-27',
      patTimestamps: [now - 10_000, now - 5_000, now - 1_000],
      snackGiven: true,
      winShared: true,
      bonusClaimed: false,
    };
    const avail = getPatAvailability(state, now);
    expect(avail.remaining).toBe(0);
    expect(avail.cooldownLabel.length).toBeGreaterThan(0);
    expect(isCareTrioComplete(state)).toBe(true);
    expect(getAffinityTier(92)).toBe('Soul Buddy');
  });

  it('adapts app mode and buddy mood to logged mood score', () => {
    expect(getMoodAdaptation(5).mode).toBe('momentum');
    expect(getMoodAdaptation(5).companionMood).toBe('excited');
    expect(getMoodAdaptation(2).mode).toBe('gentle');
    expect(getMoodAdaptation(2).companionMood).toBe('calm');
    expect(getMoodAdaptation(2).primaryAction.href).toBe('/life/mind/');
  });
});

describe('UPI Receipt Share Parser (upiReceiptParser)', () => {
  it('parses GPay/PhonePe debit receipts with merchant and UTR', () => {
    const ocr = [
      'Paid to',
      'Chai Point',
      '₹245.50',
      'Completed',
      'UPI transaction ID',
      '436281920145',
    ].join('\n');
    const parsed = parseUpiReceiptText(ocr, '', new Date('2026-12-28T10:00:00Z').getTime());
    expect(parsed).not.toBeNull();
    expect(parsed?.status).toBe('parsed');
    expect(parsed?.type).toBe('debit');
    expect(parsed?.amount).toBe(245.5);
    expect(parsed?.merchant).toBe('Chai Point');
    expect(parsed?.utr).toBe('436281920145');
    expect(parsed?.receiptHash).toBe('utr_436281920145');
  });

  it('parses credit receipts and falls back to VPA handle when name is absent', () => {
    const ocr = 'Received from\nrahul.sharma@okhdfcbank\nRs. 1,500\nUPI Ref No: 551122334455';
    const parsed = parseUpiReceiptText(ocr, '', new Date('2026-12-28T10:00:00Z').getTime());
    expect(parsed?.type).toBe('credit');
    expect(parsed?.amount).toBe(1500);
    expect(parsed?.merchant).toContain('Rahul');
    expect(extractUtrFromText(ocr)).toBe('551122334455');
  });

  it('flags failed or declined payment screenshots so they are never logged', () => {
    const ocr = 'Payment failed\n₹500\nTo: Swiggy\nUPI Ref: 998877665544';
    const parsed = parseUpiReceiptText(ocr, '', Date.now());
    expect(parsed?.status).toBe('failed');
  });

  it('handles ML Kit Latin misreads of the ₹ symbol and hero bounding-box fallback', () => {
    const zMisread = parseUpiReceiptText('Paid to\nZomato\nZ349\nCompleted', '', new Date('2026-12-29T10:00:00Z').getTime());
    expect(zMisread?.amount).toBe(349);
    expect(zMisread?.merchant).toBe('Zomato');

    const qMisread = parseUpiReceiptText('Paid to\nBlinkit\n?185.50\nSuccessful', '', new Date('2026-12-29T10:00:00Z').getTime());
    expect(qMisread?.amount).toBe(185.5);

    const heroFallback = parseUpiReceiptText('Swiggy\nTransaction Complete\n2026', '', new Date('2026-12-29T10:00:00Z').getTime(), 420);
    expect(heroFallback?.amount).toBe(420);
  });

  it('prefers real merchant/banking name over raw UPI IDs and maps QR aggregators cleanly', () => {
    const gpay = [
      'To: 9876543210@ybl',
      '₹250',
      'Completed',
      'Banking name: RAHUL SHARMA',
      'UPI transaction ID: 436281920199',
    ].join('\n');
    const parsedGpay = parseUpiReceiptText(gpay, '', new Date('2026-12-29T10:00:00Z').getTime());
    expect(parsedGpay?.merchant).toBe('Rahul Sharma');

    const phonepe = [
      'Transaction Successful',
      'Chai Point',
      'UPI ID: paytmqr281005050101@paytm',
      '₹120',
    ].join('\n');
    const parsedPhonepe = parseUpiReceiptText(phonepe, '', new Date('2026-12-29T10:00:00Z').getTime());
    expect(parsedPhonepe?.merchant).toBe('Chai Point');

    const qrOnly = ['Paid to paytmqr281005050101@paytm', '₹80'].join('\n');
    const parsedQr = parseUpiReceiptText(qrOnly, '', new Date('2026-12-29T10:00:00Z').getTime());
    expect(parsedQr?.merchant).toBe('Paytm Merchant');
  });
});

describe('Workout Engine (workoutStats)', () => {
  it('estimates calories burned based on workout type, intensity, duration, and weight', () => {
    const light = estimateWorkoutCalories('walking', 30, 'light', 70);
    const hiit = estimateWorkoutCalories('hiit', 30, 'intense', 70);
    expect(light).toBeGreaterThan(0);
    expect(hiit).toBeGreaterThan(light * 2);
  });

  it('computes weekly days, streak, and 70-day heatmap accurately', () => {
    const today = '2026-12-29'; // Tuesday
    const sample: DBWorkout[] = [
      { id: 'w1', date: '2026-12-28', type: 'gym', title: 'Push', durationMin: 45, caloriesEst: 320, intensity: 'intense', created_at: '' },
      { id: 'w2', date: '2026-12-29', type: 'running', title: 'Run', durationMin: 30, caloriesEst: 290, intensity: 'moderate', created_at: '' },
    ];
    const stats = computeWeeklyWorkoutStats(sample, 4, today);
    expect(stats.doneDays).toBe(2);
    expect(stats.pct).toBe(50);
    expect(stats.streakDays).toBe(2);
    expect(stats.totalMin).toBe(75);
    expect(stats.todayCalories).toBe(290);

    const grid = buildWorkoutHeatmap(sample, 70, today);
    expect(grid.length).toBe(70);
    expect(grid[grid.length - 1].level).toBe(2);
    expect(grid[grid.length - 2].level).toBe(3);
  });

  it('calculates muscle recovery, athletic rank, and personal records', () => {
    const today = '2026-12-29';
    const sample: DBWorkout[] = [
      { id: 'w1', date: '2026-12-28', type: 'gym', title: 'Push Day', durationMin: 60, caloriesEst: 420, intensity: 'intense', created_at: '' },
      { id: 'w2', date: '2026-12-29', type: 'gym', title: 'Leg Day', durationMin: 70, caloriesEst: 510, intensity: 'intense', created_at: '' },
    ];
    const rec = computeMuscleRecovery(sample, today);
    expect(rec.legs.status).toBe('fatigued');
    expect(rec.chest.status).toBe('recovering');
    expect(rec.back.status).toBe('fresh');

    const rank = computeWorkoutRank(sample);
    expect(rank.name).toBe('Mover');
    expect(rank.totalMinutes).toBe(130);

    const prs = computePersonalRecords(sample);
    expect(prs.longestMin).toBe(70);
    expect(prs.maxCalories).toBe(510);
    expect(prs.bestStreak).toBe(2);
  });

  it('computes progressive overload, 1RM, and adaptive muscle suggestion', () => {
    expect(estimate1Rm(60, 10)).toBe(80);
    const base = { exerciseName: 'Squats', date: '2026-12-28', ts: 200 };
    const easy = computeProgressiveOverload('Squats', [{ ...base, weightKg: 60, reps: 10, effort: 'easy' }]);
    expect(easy.nextWeightKg).toBe(65); // compound lower +5 kg

    const good = computeProgressiveOverload('Bicep Curls', [{ exerciseName: 'Bicep Curls', weightKg: 10, reps: 10, effort: 'good', date: '2026-12-28', ts: 200 }]);
    expect(good.nextReps).toBe(11);

    const hardTwice = computeProgressiveOverload('Bicep Curls', [
      { exerciseName: 'Bicep Curls', weightKg: 15, reps: 8, effort: 'hard', date: '2026-12-29', ts: 300 },
      { exerciseName: 'Bicep Curls', weightKg: 15, reps: 8, effort: 'hard', date: '2026-12-26', ts: 100 },
    ]);
    expect(hardTwice.nextWeightKg).toBe(12.5); // light deload after 2 hard sessions

    expect(inferDemoKindFromMuscle('Cable Fly', 'chest')).toBe('raise');
    const rec = computeMuscleRecovery(
      [{ id: 'w1', date: '2026-12-29', type: 'gym', title: 'Leg Day', durationMin: 45, caloriesEst: 320, intensity: 'intense', created_at: '' }],
      '2026-12-29'
    );
    const pick = pickAdaptiveSuggestion(rec);
    expect(pick.muscle).not.toBe('legs');
  });

  it('applies per-session plan overrides, duration math, and rep label parsing', () => {
    expect(parseSetReps('3 × 10–12')).toBe(10);
    expect(parseSetReps('4 x 15')).toBe(15);
    expect(parseSetReps('3 × 50s')).toBe(50);
    expect(parseSetReps('custom', 12)).toBe(12);

    const customEx = [
      {
        name: 'Cable Fly',
        sets: '3 × 12',
        setCount: 3,
        workSec: 60,
        restSec: 60,
        demoKind: 'raise' as const,
        formCues: ['a', 'b', 'c'] as [string, string, string],
        videoQuery: 'cable fly',
      },
    ];
    expect(estimateExercisesDurationMin(customEx, 40)).toBe(6);

    const basePlan = { id: 'push', durationMin: 40, exercises: [] as typeof customEx };
    const overridden = applyPlanOverrides(basePlan, { push: customEx });
    expect(overridden.exercises.length).toBe(1);
    expect(overridden.exercises[0].name).toBe('Cable Fly');
    expect(overridden.durationMin).toBe(6);
    expect(applyPlanOverrides(basePlan, {})).toBe(basePlan);

    // Reorder exercises
    const list = [
      { ...customEx[0], name: 'A' },
      { ...customEx[0], name: 'B' },
      { ...customEx[0], name: 'C' },
    ];
    expect(moveExercise(list, 1, -1).map((x) => x.name)).toEqual(['B', 'A', 'C']);
    expect(moveExercise(list, 0, -1).map((x) => x.name)).toEqual(['A', 'B', 'C']);

    // Live PR detection (never fires on first baseline set)
    expect(detectSetPr('Bench', 60, 8, [], '2027-01-02')).toBeNull();
    const prHit = detectSetPr('Bench', 65, 8, [{ exerciseName: 'Bench', weightKg: 60, reps: 8, effort: 'good', date: '2026-12-28', ts: 100 }], '2027-01-02');
    expect(prHit?.reason).toBe('1RM');

    // Quiet mode formatter
    expect(formatQuietRemaining(new Date(Date.now() + 90 * 60000).toISOString())).toContain('h');
  });
});
