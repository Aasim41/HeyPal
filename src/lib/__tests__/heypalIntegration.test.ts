import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, todayISO } from '../db';
import { findDuplicateTransaction } from '../dedup';
import { getMoneySnapshot, invalidateMoneySnapshotCache } from '../koraStore';
import { CircuitBreaker, fetchWithTimeout, makeIdempotencyKey } from '../resilience';
import { logger } from '../logger';

describe('Integration: Dexie ledger, cross-source idempotency & daily budget math', () => {
  beforeEach(async () => {
    await db.transactions.clear();
    await db.users.clear();
    await db.koraProfile.clear();
    invalidateMoneySnapshotCache();
    await db.koraProfile.put({
      id: 'kora',
      onboardingCompleted: true,
      userName: 'Tester',
      age: 24,
      gender: 'male',
      role: 'professional',
      heightCm: 170,
      weightGoalKg: 68,
      fitnessGoal: 'maintain',
      waterGoalMl: 2500,
      stepGoal: 8000,
      sleepGoalHours: 7.5,
      wakeTime: '07:00',
      sleepTime: '23:00',
      monthlyBudget: 30000,
      currency: 'INR',
      primaryGoals: ['money'],
      restDays: [],
      xp: 0,
      bond: 50,
      bestStreak: 0,
      totalCheckIns: 0,
      totalJournals: 0,
      totalWorkouts: 0,
      totalFocusMin: 0,
      totalTasksDone: 0,
      highScoreOrb: 0,
      triviaWins: 0,
    } as any);
  });

  it('prevents duplicate logging across SMS, UPI notification, and shared receipt', async () => {
    const today = todayISO();
    const nowIso = new Date().toISOString();
    await db.transactions.add({
      id: 'tx_notif_1',
      sms_hash: 'utr_436281920199',
      date: today,
      merchant_raw: 'Chai Point',
      merchant_clean: 'Chai Point',
      amount: 250,
      amount_paise: 25000,
      status: 'confirmed',
      currency: 'INR',
      category: 'Food',
      type: 'debit',
      source: 'auto_notification',
      created_at: nowIso,
    });

    const all = await db.transactions.toArray();
    const dupByUtr = findDuplicateTransaction(
      {
        amount: 250,
        date: today,
        merchant: 'Chai Point',
        type: 'debit',
        smsHash: 'utr_436281920199',
        timestampMs: Date.now() + 20_000,
        source: 'receipt_share',
      },
      all
    );
    expect(dupByUtr?.id).toBe('tx_notif_1');

    const dupByWindow = findDuplicateTransaction(
      {
        amount: 250,
        date: today,
        merchant: 'Chai Point Pvt',
        type: 'debit',
        smsHash: 'sms_different_hash',
        timestampMs: Date.now() + 60_000,
        source: 'auto_sms',
      },
      all
    );
    expect(dupByWindow?.id).toBe('tx_notif_1');
  });

  it('recalculates todaySpent and dailySafeLimit accurately after new expenses', async () => {
    const today = todayISO();
    const before = await getMoneySnapshot();
    expect(before.monthlyBudget).toBe(30000);
    expect(before.todaySpent).toBe(0);
    expect(before.dailySafeLimit).toBeGreaterThan(0);

    await db.transactions.add({
      id: 'tx_1',
      sms_hash: 'h1',
      date: today,
      merchant_raw: 'Zomato',
      merchant_clean: 'Zomato',
      amount: 500,
      amount_paise: 50000,
      status: 'confirmed',
      currency: 'INR',
      category: 'Food',
      type: 'debit',
      source: 'receipt_share',
      created_at: new Date().toISOString(),
    });

    invalidateMoneySnapshotCache();
    const after = await getMoneySnapshot();
    expect(after.monthlyBudget).toBe(30000);
    expect(after.todaySpent).toBe(500);
    expect(after.monthSpent).toBe(500);
  });
});

describe('Resilience & Observability utilities', () => {
  it('opens circuit breaker after threshold failures and recovers after cooldown', async () => {
    const breaker = new CircuitBreaker(2, 50);
    expect(breaker.getState()).toBe('closed');

    await expect(breaker.execute(() => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
    expect(breaker.getState()).toBe('closed');

    await expect(breaker.execute(() => Promise.reject(new Error('boom2')))).rejects.toThrow('boom2');
    expect(breaker.getState()).toBe('open');
    await expect(breaker.execute(() => Promise.resolve('ok'))).rejects.toThrow(/open/i);

    await new Promise((r) => setTimeout(r, 60));
    const recovered = await breaker.execute(() => Promise.resolve('ok'));
    expect(recovered).toBe('ok');
    expect(breaker.getState()).toBe('closed');
  });

  it('aborts slow outbound calls via fetchWithTimeout', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(
      (_url: any, opts: any) =>
        new Promise((_resolve, reject) => {
          opts?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        })
    ) as any;

    try {
      await expect(fetchWithTimeout('https://example.test/slow', {}, 100)).rejects.toThrow('aborted');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('generates deterministic idempotency keys and bounded JSON structured logs', () => {
    const k1 = makeIdempotencyKey(['2026-12-29', 250, 'Chai Point']);
    const k2 = makeIdempotencyKey(['2026-12-29', '250', 'chai point']);
    const k3 = makeIdempotencyKey(['2026-12-29', 251, 'Chai Point']);
    expect(k1).toBe(k2);
    expect(k1).not.toBe(k3);

    logger.clear();
    for (let i = 0; i < 120; i++) {
      logger.info('test', 'tick', { i });
    }
    const logs = logger.getRecentLogs();
    expect(logs.length).toBe(100);
    expect(logs[0].scope).toBe('test');
    expect(logs[0].ts).toBeTruthy();
  });
});
