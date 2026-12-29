'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  ArrowRight,
  Wallet,
  TrendingDown,
  TrendingUp,
  Pencil,
  Check,
  X,
  Receipt,
  RefreshCw,
} from 'lucide-react';
import { BottomNav } from '@/components/BottomNav';
import { CircularProgress } from '@/components/CircularProgress';
import { PageSkeleton } from '@/components/ui/PageSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { useKoraGsapEntrance } from '@/components/KoraGsapMotion';
import { db, type DBTransaction } from '@/lib/db';
import {
  ensureKoraProfile,
  getMoneySnapshot,
  isOnboardingDoneSync,
  updateKoraProfile,
  type MoneySnapshot,
} from '@/lib/koraStore';
import { syncKoraWidgetSnapshot } from '@/lib/koraWidgetBridge';
import { detectRecurringExpenses, type RecurringInsight } from '@/lib/recurringDetector';
import { subscribeDataUpdated } from '@/lib/dataEvents';
import { appNavigate } from '@/lib/utils';
import toast from 'react-hot-toast';

/**
 * Fast, lightweight, zero-freeze Money Overview.
 * Reads directly from local IndexedDB (no PushNotifications, no blocking SMS/Filesystem hooks).
 */
export default function MoneyOverviewPage() {
  const [snap, setSnap] = useState<MoneySnapshot | null>(null);
  const [recentTx, setRecentTx] = useState<DBTransaction[]>([]);
  const [categories, setCategories] = useState<Array<{ name: string; amount: number; pct: number }>>([]);
  const [upcomingRecurring, setUpcomingRecurring] = useState<RecurringInsight[]>([]);
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState('');
  const scopeRef = useKoraGsapEntrance([Boolean(snap)]);

  const load = useCallback(async () => {
    try {
      const p = await ensureKoraProfile();
      if (!p.onboardingCompleted && !isOnboardingDoneSync()) {
        appNavigate('/onboarding/', { replace: true });
        return;
      }

      const [m, allTx] = await Promise.all([
        getMoneySnapshot(),
        db.transactions.toArray().catch(() => [] as DBTransaction[]),
      ]);

      const activeTx = allTx
        .filter((t) => t.status !== 'cancelled')
        .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.created_at || '').localeCompare(a.created_at || ''));

      const monthPrefix = new Date().toISOString().slice(0, 7);
      const localNow = new Date();
      const localPrefix = `${localNow.getFullYear()}-${String(localNow.getMonth() + 1).padStart(2, '0')}`;
      const prefix = activeTx.some((t) => t.date?.startsWith(localPrefix)) ? localPrefix : monthPrefix;

      const catTotals: Record<string, number> = {};
      let catSum = 0;
      for (const tx of activeTx) {
        if (tx.type === 'credit' || !tx.date?.startsWith(prefix)) continue;
        const amt = tx.amount_paise ? Math.abs(tx.amount_paise) / 100 : Math.abs(Number(tx.amount || 0));
        const key = tx.category || 'Other';
        catTotals[key] = (catTotals[key] || 0) + amt;
        catSum += amt;
      }

      const topCats = Object.entries(catTotals)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([name, amount]) => ({
          name,
          amount: Math.round(amount),
          pct: catSum > 0 ? Math.round((amount / catSum) * 100) : 0,
        }));

      const { upcomingSoon } = detectRecurringExpenses(activeTx);
      setSnap(m);
      setBudgetDraft(String(m.monthlyBudget || ''));
      setRecentTx(activeTx.slice(0, 5));
      setCategories(topCats);
      setUpcomingRecurring(upcomingSoon);
      syncKoraWidgetSnapshot();
    } catch {
      setSnap({
        todaySpent: 0,
        monthSpent: 0,
        monthlyBudget: 0,
        dailySafeLimit: 0,
        topCategory: 'None yet',
        topCategoryAmount: 0,
        txCount: 0,
        goalsCount: 0,
        debtsTotal: 0,
        upcomingBills: 0,
        currency: '₹',
      });
    }
  }, []);

  useEffect(() => {
    load();
    const unsub = subscribeDataUpdated((kind) => {
      if (kind === 'money' || kind === 'all') load();
    });
    return () => {
      unsub();
    };
  }, [load]);

  const handleSaveBudget = async () => {
    const val = Math.max(0, Math.round(parseFloat(budgetDraft) || 0));
    await updateKoraProfile({ monthlyBudget: val });
    setEditingBudget(false);
    toast.success('Monthly budget updated');
    load();
  };

  if (!snap) {
    return (
      <PageSkeleton
        bgClass="bg-[#E5F1EA]"
        cardClass="bg-white border border-[#C5DEC9]"
        barClass="bg-[#D5E6DC]"
        heroHeightClass="h-52"
        rows={3}
      />
    );
  }

  const cur = snap.currency || '₹';
  const remainingMonth = Math.max(0, snap.monthlyBudget - snap.monthSpent);
  const safeLeftToday = snap.dailySafeLimit > 0 ? Math.max(0, snap.dailySafeLimit - snap.todaySpent) : 0;
  const usedPct = snap.monthlyBudget > 0 ? Math.min(100, Math.round((snap.monthSpent / snap.monthlyBudget) * 100)) : 0;
  const overBudget = snap.monthlyBudget > 0 && snap.monthSpent > snap.monthlyBudget;

  return (
    <div
      ref={scopeRef}
      className="min-h-screen bg-[#E5F1EA] text-[#1A382B] pb-28 heypal-page-enter"
      style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 54px)' }}
    >
      <main className="px-4 pt-3 space-y-3.5">
        {/* Safe-to-Spend Hero Card */}
        <section data-gsap="card" className="bg-[#21543E] text-white rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#B6DEC9] flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5" /> Safe to Spend Today
                </p>
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new Event('heypal:scan-sms'))}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#2E6E52] text-[#E6F4EC] text-[10px] font-semibold active:scale-95 transition-transform"
                  aria-label="Scan SMS transactions"
                >
                  <RefreshCw className="w-3 h-3" /> Scan SMS
                </button>
              </div>
              <p className="font-display font-bold text-3xl leading-none tabular-nums truncate">
                {cur}{safeLeftToday.toLocaleString()}
              </p>
              <p className="text-xs text-[#CBE8D8]">
                {snap.dailySafeLimit > 0
                  ? `${cur}${snap.todaySpent.toLocaleString()} spent today · ${cur}${snap.dailySafeLimit.toLocaleString()}/day`
                  : `${cur}${snap.todaySpent.toLocaleString()} spent today · Set budget for daily limit`}
              </p>
            </div>

            <CircularProgress
              value={usedPct}
              size={74}
              strokeWidth={7}
              color={overBudget ? '#F29B9B' : '#9ADCB8'}
              trackColor="rgba(255,255,255,0.18)"
            >
              <span className="font-display font-bold text-sm text-white">{usedPct}%</span>
              <span className="text-[8px] font-bold uppercase text-[#CBE8D8]">Used</span>
            </CircularProgress>
          </div>

          {/* Live Daily Breakdown (recalculated after every transaction) */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl bg-white/10 px-2.5 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#B6DEC9]">Per Day</p>
              <p className="text-sm font-bold text-white tabular-nums mt-0.5">
                {snap.dailySafeLimit > 0 ? `${cur}${snap.dailySafeLimit.toLocaleString()}` : '—'}
              </p>
            </div>
            <div className="rounded-2xl bg-white/10 px-2.5 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#B6DEC9]">Spent Today</p>
              <p className="text-sm font-bold text-white tabular-nums mt-0.5">
                {cur}{snap.todaySpent.toLocaleString()}
              </p>
            </div>
            <div className="rounded-2xl bg-white/10 px-2.5 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#B6DEC9]">Left Today</p>
              <p className="text-sm font-bold text-[#9ADCB8] tabular-nums mt-0.5">
                {snap.dailySafeLimit > 0 ? `${cur}${safeLeftToday.toLocaleString()}` : '—'}
              </p>
            </div>
          </div>

          {/* Monthly Budget Summary + Inline Edit */}
          <div className="pt-3 border-t border-white/15 flex items-center justify-between gap-2">
            {editingBudget ? (
              <div className="flex items-center gap-2 flex-1">
                <input
                  type="number"
                  value={budgetDraft}
                  onChange={(e) => setBudgetDraft(e.target.value)}
                  placeholder="Monthly budget"
                  className="flex-1 rounded-xl bg-white text-[#1A382B] px-3 py-1.5 text-xs font-bold outline-none"
                />
                <button type="button" onClick={handleSaveBudget} aria-label="Save budget" className="p-1.5 rounded-lg bg-[#9ADCB8] text-[#1A382B]">
                  <Check className="w-4 h-4" />
                </button>
                <button type="button" onClick={() => setEditingBudget(false)} aria-label="Cancel edit" className="p-1.5 rounded-lg bg-white/15 text-white">
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <>
                <div className="text-xs text-[#D4ECDE]">
                  <strong className="text-white">{cur}{snap.monthSpent.toLocaleString()}</strong> spent •{' '}
                  <strong className="text-white">{cur}{remainingMonth.toLocaleString()}</strong> left of {cur}{snap.monthlyBudget.toLocaleString()}
                </div>
                <button
                  type="button"
                  onClick={() => setEditingBudget(true)}
                  className="p-1.5 rounded-lg bg-white/15 text-white shrink-0 active:scale-95"
                  aria-label="Edit monthly budget"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </section>

        {/* Quick Actions */}
        <div className="grid grid-cols-2 gap-2.5" data-gsap="card">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('lumina_open_add_expense'))}
            className="bg-white border border-[#C5DEC9] rounded-2xl p-3.5 flex items-center justify-center gap-2 text-xs font-bold text-[#2A6B4F] active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" /> Add Expense
          </button>
          <button
            type="button"
            onClick={() => appNavigate('/transactions/')}
            className="bg-white border border-[#C5DEC9] rounded-2xl p-3.5 flex items-center justify-center gap-2 text-xs font-bold text-[#1A382B] active:scale-[0.98]"
          >
            <Receipt className="w-4 h-4 text-[#2A6B4F]" /> Full History
          </button>
        </div>

        {/* Auto-Detected Upcoming Recurring Spend Warning (0–3 days out) */}
        {upcomingRecurring.length > 0 && (
          <section data-gsap="card" className="bg-[#FFF4E5] border border-[#ECCEA3] rounded-2xl p-3.5 space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A6329]">
              Likely Recurring Soon
            </p>
            {upcomingRecurring.slice(0, 2).map((item) => (
              <div key={item.key} className="flex items-center justify-between text-xs text-[#6B3E10]">
                <span className="font-semibold truncate pr-2">
                  {item.merchant} • {item.daysUntil === 0 ? 'Expected today' : `In ${item.daysUntil} day${item.daysUntil > 1 ? 's' : ''}`}
                </span>
                <span className="font-bold shrink-0">~{cur}{item.avgAmount.toLocaleString()}</span>
              </div>
            ))}
          </section>
        )}

        {/* Top Categories This Month */}
        {categories.length > 0 && (
          <section data-gsap="card" className="bg-white border border-[#C5DEC9] rounded-3xl p-4 space-y-3">
            <h2 className="text-sm font-bold text-[#1A382B]">Top Categories</h2>
            <div className="space-y-2.5">
              {categories.map((cat) => (
                <div key={cat.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#1A382B]">{cat.name}</span>
                    <span className="font-bold text-[#2A6B4F]">{cur}{cat.amount.toLocaleString()} ({cat.pct}%)</span>
                  </div>
                  <div className="h-2 rounded-full bg-[#E5F1EA] overflow-hidden">
                    <div className="h-full rounded-full bg-[#2A6B4F]" style={{ width: `${Math.max(4, cat.pct)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Recent Expenses */}
        <section data-gsap="card" className="bg-white border border-[#C5DEC9] rounded-3xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#1A382B]">Recent Activity</h2>
            <button type="button" onClick={() => appNavigate('/transactions/')} className="text-xs font-bold text-[#2A6B4F] flex items-center gap-1">
              See all <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentTx.length === 0 ? (
            <EmptyState
              icon={Receipt}
              tone="sage"
              title="No expenses yet"
              description="Share a UPI receipt from GPay/PhonePe, scan SMS, or tap Add Expense to start tracking."
              actionLabel="Add Expense"
              onAction={() => window.dispatchEvent(new CustomEvent('lumina_open_add_expense'))}
            />
          ) : (
            <div className="divide-y divide-[#E8F1EC]">
              {recentTx.map((tx) => {
                const isCredit = tx.type === 'credit';
                const amt = tx.amount_paise ? Math.abs(tx.amount_paise) / 100 : Math.abs(Number(tx.amount || 0));
                return (
                  <div key={tx.id} className="py-2.5 flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${isCredit ? 'bg-[#E5F5EE] text-[#1D7A5F]' : 'bg-[#FBF0EC] text-[#B55438]'}`}>
                        {isCredit ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#1A382B] truncate">{tx.merchant_clean || tx.merchant_raw || tx.category || 'Expense'}</p>
                        <p className="text-[10px] text-[#4B6E5C] truncate">{tx.category} • {tx.date}</p>
                      </div>
                    </div>
                    <span className={`text-xs font-bold tabular-nums shrink-0 ${isCredit ? 'text-[#1D7A5F]' : 'text-[#1A382B]'}`}>
                      {isCredit ? '+' : '-'}{cur}{Math.round(amt).toLocaleString()}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <BottomNav />
    </div>
  );
}
