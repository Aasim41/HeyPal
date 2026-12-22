'use client';

import { useState, useEffect, useRef } from 'react';
import { getCategoryBudgets, createCategoryBudget, deleteCategoryBudget, getCategories, getSubscriptions, deleteSubscription } from '@/lib/api';
import { Target, Plus, Trash2, AlertCircle, RefreshCw, ArrowLeft } from 'lucide-react';
import { BottomNav } from '@/components/BottomNav';
import { SubscriptionLogo } from '@/components/SubscriptionLogo';
import { appBack, formatCurrency } from '@/lib/utils';
import { usePageEntrance } from '@/hooks/usePageEntrance';
import { soundFX } from '@/lib/soundFx';
import toast from 'react-hot-toast';

export default function BudgetDashboard() {
  const pageRef = useRef<HTMLDivElement>(null);
  const [budgets, setBudgets] = useState<any[]>([]);
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [availableCategories, setAvailableCategories] = useState<string[]>([]);
  
  const [isAddingBudget, setIsAddingBudget] = useState(false);
  const [newBudgetCategory, setNewBudgetCategory] = useState('');
  const [newBudgetAmount, setNewBudgetAmount] = useState('');
  const [loading, setLoading] = useState(true);

  usePageEntrance(pageRef, { enabled: !loading });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [budgetsData, subsData, catsData] = await Promise.all([
        getCategoryBudgets(),
        getSubscriptions(),
        getCategories()
      ]);
      setBudgets(budgetsData);
      setSubscriptions(subsData);
      setAvailableCategories(catsData.map((c: any) => c.category));
    } catch (err) {
      console.error(err);
      // Suppress toast error on load to avoid false positives when no data is available
    }
    setLoading(false);
  };

  const handleAddBudget = async () => {
    if (!newBudgetCategory || !newBudgetAmount) return;
    try {
      await createCategoryBudget({ category: newBudgetCategory, amount: parseFloat(newBudgetAmount) });
      soundFX.playSuccess();
      toast.success('Budget added!');
      setIsAddingBudget(false);
      setNewBudgetCategory('');
      setNewBudgetAmount('');
      fetchData();
    } catch (err: any) {
      toast.error(err.message || 'Failed to add budget');
    }
  };

  const handleDeleteBudget = async (id: string) => {
    try {
      await deleteCategoryBudget(id);
      soundFX.playSoftThud();
      toast.success('Budget removed');
      fetchData();
    } catch (err) {
      toast.error('Failed to remove budget');
    }
  };

  const handleDeleteSub = async (id: string) => {
    try {
      await deleteSubscription(id);
      soundFX.playSoftThud();
      toast.success('Subscription removed');
      fetchData();
    } catch (err) {
      toast.error('Failed to remove subscription');
    }
  };

  // Reuses shared cached INR formatter from @/lib/utils

  return (
    <div ref={pageRef} className="min-h-screen bg-[#0B080E] text-white pb-24">
      {/* Header */}
      <div className="gsap-header sticky top-0 z-30 bg-[#0B080E] border-b border-white/[0.06] px-5 pb-4 pt-14 safe-pt flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={() => appBack('/')}
            className="p-2 rounded-xl bg-[#111114] border border-white/[0.08] text-white transition-colors active:scale-95 cursor-pointer"
            title="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-xl font-display font-bold">Budgets & Bills</h1>
            <p className="text-xs text-slate-400">Monthly category limits & subscriptions</p>
          </div>
        </div>
        <button onClick={fetchData} className="p-2 bg-[#111114] border border-white/[0.08] rounded-xl text-slate-300 hover:text-white transition-colors">
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 space-y-6">
        
        {/* Category Spending Limits Section */}
        <section>
          <div className="flex justify-between items-center mb-3">
            <h2 className="text-base font-display font-semibold flex items-center gap-2">
              <Target className="w-4 h-4 text-purple-400" />
              Category Limits
            </h2>
            <button 
              onClick={() => setIsAddingBudget(!isAddingBudget)}
              className="btn-12 text-xs px-3.5 py-1.5"
            >
              <span className="inline-flex items-center gap-1">
                <Plus className="w-3.5 h-3.5" /> Add Limit
              </span>
            </button>
          </div>

          {isAddingBudget && (
            <div className="bg-[#111114] border border-white/[0.08] p-4 mb-4 space-y-3 rounded-2xl">
              <select 
                className="w-full bg-[#000000] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500/50"
                value={newBudgetCategory}
                onChange={e => setNewBudgetCategory(e.target.value)}
              >
                <option value="">Choose category...</option>
                {availableCategories.map(c => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <input 
                type="number" 
                placeholder="Monthly limit (₹)"
                className="w-full bg-[#000000] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500/50"
                value={newBudgetAmount}
                onChange={e => setNewBudgetAmount(e.target.value)}
              />
              <div className="flex gap-2">
                <button 
                  onClick={handleAddBudget}
                  className="btn-12 flex-1 text-xs py-2.5"
                >
                  <span>Save</span>
                </button>
                <button 
                  onClick={() => setIsAddingBudget(false)}
                  className="btn-12 px-4 text-xs py-2.5 border-white/40"
                >
                  <span>Cancel</span>
                </button>
              </div>
            </div>
          )}

          {!loading && budgets.length === 0 && !isAddingBudget && (
            <div className="bg-[#111114] border border-white/[0.07] rounded-2xl text-center py-8 px-4 text-slate-400 text-sm">
              No category limits set yet.
            </div>
          )}

          <div className="space-y-3">
            {budgets.map(b => {
              const totalLimit = b.amount + b.rollover_balance;
              const percent = Math.min((b.spent_this_month / totalLimit) * 100, 100);
              const isWarning = percent >= 80 && percent < 100;
              const isDanger = percent >= 100;
              
              let barColor = "bg-zinc-200";
              if (isWarning) barColor = "bg-amber-400";
              if (isDanger) barColor = "bg-rose-500";

              return (
                <div key={b.id} className="gsap-stagger bg-[#111114] border border-white/[0.07] p-4 rounded-2xl relative">
                  <button 
                    onClick={() => handleDeleteBudget(b.id)}
                    className="absolute top-4 right-4 text-slate-500 hover:text-rose-400 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>

                  <div className="flex justify-between mb-2.5 pr-8">
                    <span className="font-medium text-sm text-white">{b.category}</span>
                    <span className="text-sm font-semibold tabular-nums">
                      {formatCurrency(b.spent_this_month)} <span className="text-slate-400 font-normal">/ {formatCurrency(totalLimit)}</span>
                    </span>
                  </div>
                  
                  {/* Progress Bar */}
                  <div className="h-2 w-full bg-[#000000] rounded-full overflow-hidden">
                    <div className={`gsap-bar h-full ${barColor} rounded-full`} style={{ width: `${percent}%` }} />
                  </div>
                  
                  {(b.rollover_balance !== 0 || isWarning || isDanger) && (
                    <div className="flex justify-between items-center text-xs mt-2.5">
                      {b.rollover_balance > 0 ? (
                        <span className="text-emerald-400">+{formatCurrency(b.rollover_balance)} left from last month</span>
                      ) : b.rollover_balance < 0 ? (
                        <span className="text-rose-400">-{formatCurrency(Math.abs(b.rollover_balance))} over last month</span>
                      ) : <span />}

                      {(isWarning || isDanger) && (
                        <span className={`flex items-center gap-1 ${isDanger ? 'text-rose-400' : 'text-amber-400'}`}>
                          <AlertCircle className="w-3 h-3" />
                          {isDanger ? 'Over limit' : 'Close to limit'}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </section>

        {/* Subscriptions Section */}
        <section>
          <div className="flex justify-between items-center mb-3">
            <h2 className="text-base font-display font-semibold flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-sky-400" />
              Subscriptions
            </h2>
          </div>

          {!loading && subscriptions.length === 0 && (
            <div className="bg-[#111114] border border-white/[0.07] rounded-2xl text-center py-8 text-slate-400 text-sm">
              No subscriptions added yet.
            </div>
          )}

          <div className="space-y-2.5">
            {subscriptions.map(s => (
              <div key={s.id} className="gsap-stagger bg-[#111114] border border-white/[0.07] p-4 flex items-center justify-between rounded-2xl">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#18181C] border border-white/[0.06] flex items-center justify-center shrink-0">
                    <SubscriptionLogo merchant={s.merchant} category={s.category} size="md" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-medium text-sm text-white truncate">{s.merchant}</h3>
                    <p className="text-xs text-slate-400">Day {s.billing_day} every month</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-semibold text-sm text-white tabular-nums">{formatCurrency(s.amount)}</span>
                  <button 
                    onClick={() => handleDeleteSub(s.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-400 rounded-lg transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

      </div>
      <BottomNav />
    </div>
  );
}
