'use client';

import { useState, useEffect, useRef } from 'react';
import { AuthGuard } from '@/components/AuthGuard';
import { BottomNav } from '@/components/BottomNav';
import { motion, AnimatePresence } from 'framer-motion';
import { Target, Plus, Trash2, IndianRupee, Calendar, TrendingUp, Lightbulb, Sparkles, ArrowLeft } from 'lucide-react';
import { getGoals, createGoal, contributeToGoal, deleteGoal } from '@/lib/api';
import { formatCurrency, formatDate, appBack } from '@/lib/utils';
import { usePageEntrance } from '@/hooks/usePageEntrance';
import { soundFX } from '@/lib/soundFx';
import toast from 'react-hot-toast';
import { Spinner } from '@/components/ui/Spinner';
import { Button } from '@/components/ui/Button';
import { GoalIcon, GOAL_ICON_OPTIONS } from '@/components/GoalIcon';

export default function GoalsPage() {
  const pageRef = useRef<HTMLDivElement>(null);
  const [goals, setGoals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isContributeModalOpen, setIsContributeModalOpen] = useState(false);
  const [selectedGoal, setSelectedGoal] = useState<any>(null);

  usePageEntrance(pageRef, { enabled: !loading });

  const fetchGoals = async () => {
    try {
      const data = await getGoals();
      setGoals(data || []);
    } catch (error) {
      toast.error('Failed to load goals');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGoals();
  }, []);

  const handleDelete = async (id: string) => {
    try {
      await deleteGoal(id);
      soundFX.playSoftThud();
      toast.success('Goal deleted');
      fetchGoals();
    } catch (error) {
      toast.error('Failed to delete goal');
    }
  };

  const openContribute = (goal: any) => {
    setSelectedGoal(goal);
    setIsContributeModalOpen(true);
  };

  return (
    <AuthGuard>
      <div ref={pageRef} className="min-h-screen bg-[#0F0D05] pb-24">
        <header className="gsap-header px-5 pb-4 pt-14 safe-pt sticky top-0 z-20 bg-[#0F0D05] border-b border-yellow-500/10">
          <div className="flex items-center gap-3">
            <button
              onClick={() => appBack('/')}
              className="p-2 rounded-xl bg-[#111114] border border-white/[0.08] text-white transition-colors active:scale-95 cursor-pointer"
              title="Back"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="w-9 h-9 rounded-xl bg-yellow-400/15 flex items-center justify-center">
              <Target className="w-5 h-5 text-yellow-400" />
            </div>
            <h1 className="text-xl font-display font-bold text-white">Savings Goals</h1>
          </div>
        </header>

        <div className="p-4 space-y-4">
          {loading ? (
            <div className="flex justify-center p-12">
              <Spinner className="w-8 h-8 text-yellow-400" />
            </div>
          ) : goals.length === 0 ? (
            <div className="bg-[#111114] p-8 rounded-2xl text-center border border-yellow-500/15 mt-6">
              <div className="w-16 h-16 mx-auto bg-yellow-400/12 rounded-2xl flex items-center justify-center mb-4">
                <Target className="w-8 h-8 text-yellow-400" />
              </div>
              <h3 className="text-lg font-display font-semibold text-white mb-2">No goals yet</h3>
              <p className="text-xs text-slate-400 mb-5">
                Pick something you want to save for.
              </p>
              <Button onClick={() => setIsAddModalOpen(true)} className="border-yellow-400/70">
                Add Goal
              </Button>
            </div>
          ) : (
            goals.map((goal: any, i: number) => {
              const progress = goal.progress_percent || 0;
              
              const monthlyNeeded = goal.monthly_needed || 0;
              const weeklyNeeded = goal.weekly_needed || 0;
              const dailyNeeded = goal.daily_needed || 0;

              return (
                <div 
                  key={goal.id}
                  className="gsap-stagger bg-[#111114] p-5 rounded-2xl border border-white/[0.07] relative group"
                >
                  <div className="flex justify-between items-start mb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-xl bg-yellow-400/10 border border-yellow-400/20 flex items-center justify-center">
                        <GoalIcon icon={goal.icon} className="w-5 h-5 text-yellow-400" />
                      </div>
                      <div>
                        <h3 className="text-base font-semibold text-white">{goal.name}</h3>
                        {goal.target_date && (
                          <div className="text-xs text-slate-400 flex items-center mt-0.5">
                            <Calendar className="w-3 h-3 mr-1" /> Target: {formatDate(goal.target_date)}
                          </div>
                        )}
                      </div>
                    </div>
                    <button 
                      onClick={() => handleDelete(goal.id)}
                      className="p-2 text-slate-400 hover:text-rose-400 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="mb-2 flex justify-between items-end">
                    <div>
                      <span className="text-2xl font-bold text-yellow-400 tabular-nums">{formatCurrency(goal.saved_amount)}</span>
                      <span className="text-xs text-slate-400 ml-1">/ {formatCurrency(goal.target_amount)}</span>
                    </div>
                    <span className="text-xs font-semibold text-yellow-400 bg-yellow-400/12 px-2 py-1 rounded-lg">
                      {progress.toFixed(0)}%
                    </span>
                  </div>

                  <div className="h-2 bg-[#000000] rounded-full overflow-hidden flex mb-4">
                    <div 
                      className="gsap-bar h-full bg-yellow-400 rounded-full"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  
                  <div className="flex justify-between items-center pt-3 border-t border-white/[0.06]">
                    {monthlyNeeded > 0 ? (
                      <div className="flex items-center gap-1.5 flex-wrap mr-2">
                        <span className="text-[11px] font-medium text-slate-300 bg-[#18181C] px-2 py-1 rounded-lg">{formatCurrency(dailyNeeded)}/day</span>
                        <span className="text-[11px] font-medium text-slate-300 bg-[#18181C] px-2 py-1 rounded-lg">{formatCurrency(monthlyNeeded)}/mo</span>
                      </div>
                    ) : (
                      <div className="text-xs text-slate-400">
                        {progress >= 100 ? 'Goal reached' : 'Keep going'}
                      </div>
                    )}
                    <Button 
                      size="sm" 
                      onClick={() => openContribute(goal)}
                      className="w-auto px-4 py-2 text-xs shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Money
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* FAB */}
        <button
          onClick={() => setIsAddModalOpen(true)}
          className="fixed bottom-24 right-5 w-13 h-13 bg-yellow-400 hover:bg-yellow-300 text-slate-950 rounded-full flex items-center justify-center shadow-lg active:scale-95 transition-transform z-40"
        >
          <Plus className="w-6 h-6" />
        </button>

        <AddGoalModal 
          isOpen={isAddModalOpen} 
          onClose={() => setIsAddModalOpen(false)} 
          onSuccess={fetchGoals} 
        />
        
        {selectedGoal && (
          <ContributeModal
            isOpen={isContributeModalOpen}
            onClose={() => {
              setIsContributeModalOpen(false);
              setSelectedGoal(null);
            }}
            goal={selectedGoal}
            onSuccess={fetchGoals}
          />
        )}

        <BottomNav />
      </div>
    </AuthGuard>
  );
}

function AddGoalModal({ isOpen, onClose, onSuccess }: { isOpen: boolean; onClose: () => void; onSuccess: () => void }) {
  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [icon, setIcon] = useState('target');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await createGoal({
        name,
        target_amount: parseFloat(targetAmount),
        target_date: targetDate || undefined,
        icon
      });
      toast.success('Goal created!');
      onSuccess();
      onClose();
      // reset
      setName('');
      setTargetAmount('');
      setTargetDate('');
      setIcon('target');
    } catch (error) {
      toast.error('Failed to create goal');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 ">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md bg-[#111114] p-6 rounded-2xl border border-white/[0.08] shadow-2xl"
      >
        <h2 className="text-xl font-display font-bold text-white mb-6">Create New Goal</h2>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1.5">Icon</label>
            <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide" data-no-swipe="true">
              {GOAL_ICON_OPTIONS.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  title={label}
                  onClick={() => setIcon(id)}
                  className={`w-10 h-10 flex-shrink-0 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                    icon === id
                      ? 'bg-yellow-400/20 border-yellow-400 text-yellow-300 border'
                      : 'bg-white/5 border border-white/[0.06] text-slate-300 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </button>
              ))}
            </div>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1">Goal Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="e.g. New Laptop"
              className="w-full bg-surface border border-white/10 rounded-xl px-4 py-3 text-text-primary focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1">Target Amount (₹)</label>
            <input
              type="number"
              required
              min="1"
              value={targetAmount}
              onChange={e => setTargetAmount(e.target.value)}
              placeholder="50000"
              className="w-full bg-surface border border-white/10 rounded-xl px-4 py-3 text-text-primary focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1">Target Date (Optional)</label>
            <input
              type="date"
              value={targetDate}
              onChange={e => setTargetDate(e.target.value)}
              className="w-full bg-surface border border-white/10 rounded-xl px-4 py-3 text-text-primary focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="pt-4 flex gap-3">
            <Button type="button" variant="secondary" onClick={onClose} className="w-1/3">
              Cancel
            </Button>
            <Button type="submit" className="flex-1 bg-emerald-500 hover:bg-emerald-600 text-white" isLoading={loading}>
              Create
            </Button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

function ContributeModal({ isOpen, onClose, onSuccess, goal }: { isOpen: boolean; onClose: () => void; onSuccess: () => void; goal: any }) {
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const currentSaved = Number(goal.saved_amount ?? goal.current_amount ?? 0) || 0;
  const remainingNeeded = Math.max(0, (Number(goal.target_amount) || 0) - currentSaved);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await contributeToGoal(goal.id, parseFloat(amount));
      toast.success('Funds added successfully!');
      onSuccess();
      onClose();
      setAmount('');
    } catch (error) {
      toast.error('Failed to add funds');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 ">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-sm bg-[#111114] p-6 rounded-2xl border border-white/[0.08] shadow-2xl"
      >
        <h2 className="text-xl font-display font-bold text-white mb-2 text-center">Add to {goal.name}</h2>
        <p className="text-sm text-center text-text-secondary mb-6">
          {remainingNeeded > 0
            ? `You need ${formatCurrency(remainingNeeded)} more to reach your target.`
            : 'Goal target reached! Any extra boosts your savings.'}
        </p>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1">Amount to Add (₹)</label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-text-secondary">₹</span>
              <input
                type="number"
                required
                min="1"
                value={amount}
                onChange={e => setAmount(e.target.value)}
                placeholder="1000"
                className="w-full bg-surface border border-white/10 rounded-xl pl-8 pr-4 py-3 text-text-primary focus:outline-none focus:ring-2 focus:ring-yellow-400 font-semibold text-lg"
              />
            </div>
          </div>

          <div className="flex gap-2">
            {[500, 1000, 5000].map(val => (
              <button
                key={val}
                type="button"
                onClick={() => setAmount(val.toString())}
                className="flex-1 py-2 rounded-xl bg-white/5 border border-white/10 text-sm font-medium hover:bg-white/10 transition-colors"
              >
                +{val}
              </button>
            ))}
          </div>

          <div className="pt-4 flex gap-3">
            <Button type="button" variant="secondary" onClick={onClose} className="w-1/3">
              Cancel
            </Button>
            <Button type="submit" className="flex-1 bg-emerald-500 hover:bg-emerald-600 text-white" isLoading={loading}>
              Confirm
            </Button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
