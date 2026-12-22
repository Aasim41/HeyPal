'use client';

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Landmark, Plus, Trash2, ArrowRight, Percent, Calendar, CheckCircle2, ArrowLeft } from 'lucide-react';
import { AuthGuard } from '@/components/AuthGuard';
import { BottomNav } from '@/components/BottomNav';
import { getDebts, createDebt, updateDebt, deleteDebt } from '@/lib/api';
import { formatCurrency, appBack } from '@/lib/utils';
import { usePageEntrance } from '@/hooks/usePageEntrance';
import { soundFX } from '@/lib/soundFx';
import toast from 'react-hot-toast';

export default function DebtsPage() {
  const pageRef = useRef<HTMLDivElement>(null);
  const [debts, setDebts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState<string | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');

  usePageEntrance(pageRef, { enabled: !loading });

  // Form state
  const [name, setName] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [interestRate, setInterestRate] = useState('');
  const [nextEmiDate, setNextEmiDate] = useState('');

  const fetchDebts = async () => {
    try {
      const data = await getDebts();
      setDebts(data);
    } catch (e) {
      toast.error('Failed to load debts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDebts();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !totalAmount) return;
    
    setIsSubmitting(true);
    try {
      await createDebt({
        name,
        total_amount: parseFloat(totalAmount),
        paid_amount: 0,
        interest_rate: interestRate ? parseFloat(interestRate) : undefined,
        next_emi_date: nextEmiDate || undefined,
      });
      soundFX.playSuccess();
      toast.success('Debt tracker created!');
      setIsModalOpen(false);
      
      // Reset form
      setName('');
      setTotalAmount('');
      setInterestRate('');
      setNextEmiDate('');
      
      fetchDebts();
    } catch (e) {
      toast.error('Failed to create debt tracker');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePaymentSubmit = async (e: React.FormEvent, debtId: string, currentPaid: number, total: number) => {
    e.preventDefault();
    const amt = parseFloat(paymentAmount);
    if (isNaN(amt) || amt <= 0) return;
    
    const newPaid = currentPaid + amt;
    
    try {
      await updateDebt(debtId, { paid_amount: Math.min(newPaid, total) });
      soundFX.playChaChing();
      toast.success('Payment recorded!');
      setPaymentModalOpen(null);
      setPaymentAmount('');
      fetchDebts();
    } catch (e) {
      toast.error('Failed to record payment');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDebt(id);
      soundFX.playSoftThud();
      toast.success('Tracker removed');
      fetchDebts();
    } catch (e) {
      toast.error('Failed to delete tracker');
    }
  };

  // Helper for circular progress
  const CircleProgress = ({ progress }: { progress: number }) => {
    const circumference = 2 * Math.PI * 24; // r=24
    const strokeDashoffset = circumference - (progress / 100) * circumference;
    
    return (
      <div className="relative w-16 h-16 flex items-center justify-center">
        <svg className="w-16 h-16 transform -rotate-90">
          <circle
            cx="32"
            cy="32"
            r="24"
            stroke="currentColor"
            strokeWidth="4"
            fill="transparent"
            className="text-white/10"
          />
          <motion.circle
            cx="32"
            cy="32"
            r="24"
            stroke="currentColor"
            strokeWidth="4"
            fill="transparent"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset }}
            transition={{ duration: 1, ease: "easeOut" }}
            className={progress >= 100 ? "text-blue-300" : "text-blue-400"}
          />
        </svg>
        <div className="absolute flex flex-col items-center justify-center">
          <span className="text-sm font-bold">{Math.round(progress)}%</span>
        </div>
      </div>
    );
  };

  return (
    <AuthGuard>
      <div ref={pageRef} className="min-h-screen bg-[#070A12] pb-24 text-white">
        <header className="gsap-header px-5 pb-4 pt-14 safe-pt sticky top-0 z-20 bg-[#070A12] border-b border-blue-500/10">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <button
                onClick={() => appBack('/')}
                className="p-2 rounded-xl bg-[#111114] border border-white/[0.08] text-white transition-colors active:scale-95 cursor-pointer"
                title="Back"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <h1 className="text-xl font-display font-bold">Loans & EMIs</h1>
                <p className="text-xs text-slate-400">Track money you need to pay back</p>
              </div>
            </div>
            <button
              onClick={() => setIsModalOpen(true)}
              className="p-2 bg-blue-500 text-white rounded-xl hover:bg-blue-400 transition-colors"
            >
              <Plus className="w-5 h-5" />
            </button>
          </div>
        </header>

        <div className="px-4 pt-4 space-y-4">
          {loading ? (
            <div className="text-center py-10 text-slate-400">Loading...</div>
          ) : debts.length === 0 ? (
            <div className="text-center py-12 px-4 bg-[#111114] rounded-2xl border border-white/[0.07]">
              <Landmark className="w-10 h-10 text-slate-500 mx-auto mb-3" />
              <p className="text-white font-medium text-sm">No active loans</p>
              <p className="text-xs text-slate-400 mt-1">Add a loan or EMI to track payments.</p>
            </div>
          ) : (
            debts.map((debt) => {
              const progress = debt.total_amount > 0 ? (debt.paid_amount / debt.total_amount) * 100 : 0;
              const isPaidOff = progress >= 100;
              
              let daysUntilDue = null;
              if (debt.next_emi_date) {
                const due = new Date(debt.next_emi_date);
                const today = new Date();
                const diffTime = due.getTime() - today.getTime();
                daysUntilDue = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
              }
              
              return (
                <div
                  key={debt.id}
                  className={`gsap-stagger bg-[#111114] p-5 rounded-2xl border ${isPaidOff ? 'border-blue-500/35' : 'border-blue-500/10'} relative`}
                >
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <h3 className="text-base font-display font-semibold text-white">{debt.name}</h3>
                      <div className="flex items-center gap-2 mt-1.5">
                        {Number(debt.interest_rate) > 0 && (
                          <span className="text-xs text-slate-300 flex items-center bg-[#18181C] px-2 py-1 rounded-lg">
                            <Percent className="w-3 h-3 mr-1 text-blue-400" />
                            {debt.interest_rate}% interest
                          </span>
                        )}
                        {daysUntilDue !== null && !isPaidOff && (
                          <span className={`text-xs flex items-center bg-[#18181C] px-2 py-1 rounded-lg ${daysUntilDue <= 3 ? 'text-amber-400' : 'text-slate-300'}`}>
                            <Calendar className="w-3 h-3 mr-1" />
                            {daysUntilDue < 0 ? 'Overdue' : `${daysUntilDue}d left`}
                          </span>
                        )}
                      </div>
                    </div>
                    <CircleProgress progress={progress} />
                  </div>
                  
                  <div className="flex justify-between items-end mt-4 bg-[#18181C] p-3 rounded-xl">
                    <div>
                      <p className="text-xs text-slate-400 mb-0.5">Paid</p>
                      <p className="font-semibold text-blue-400 tabular-nums">{formatCurrency(debt.paid_amount)}</p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-500 mx-2" />
                    <div className="text-right">
                      <p className="text-xs text-slate-400 mb-0.5">Total</p>
                      <p className="font-semibold tabular-nums">{formatCurrency(debt.total_amount)}</p>
                    </div>
                  </div>

                  <div className="mt-4 flex justify-between items-center">
                    <button 
                      onClick={() => handleDelete(debt.id)}
                      className="p-2 text-slate-400 hover:text-rose-400 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    {!isPaidOff ? (
                      <button 
                        onClick={() => setPaymentModalOpen(debt.id)}
                        className="btn-12 px-4 py-2 text-xs border-blue-400/70"
                      >
                        <span>Add Payment</span>
                      </button>
                    ) : (
                      <span className="px-3 py-1.5 bg-blue-500/15 text-blue-300 text-xs font-medium rounded-xl flex items-center gap-1">
                        <CheckCircle2 className="w-4 h-4" /> Paid Off
                      </span>
                    )}
                  </div>
                  
                  {/* Payment Modal */}
                  <AnimatePresence>
                    {paymentModalOpen === debt.id && (
                      <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 ">
                        <motion.div
                          initial={{ opacity: 0, scale: 0.95 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.95 }}
                          className="w-full max-w-sm bg-[#111114] border border-white/[0.08] rounded-2xl p-6 shadow-2xl"
                        >
                          <h3 className="text-lg font-display font-semibold mb-4 text-white">Add Payment</h3>
                          <form onSubmit={(e) => handlePaymentSubmit(e, debt.id, debt.paid_amount, debt.total_amount)}>
                            <div className="mb-4">
                              <label className="block text-sm text-text-secondary mb-2">Amount Paid</label>
                              <div className="relative">
                                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-white/50 font-medium">₹</span>
                                <input
                                  type="number"
                                  required
                                  value={paymentAmount}
                                  onChange={e => setPaymentAmount(e.target.value)}
                                  className="w-full bg-black/40 border border-white/10 rounded-2xl py-3 pl-8 pr-4 text-white focus:outline-none focus:border-primary/50"
                                  placeholder="0.00"
                                  step="0.01"
                                />
                              </div>
                            </div>
                            <div className="flex gap-3 mt-6">
                              <button
                                type="button"
                                onClick={() => { setPaymentModalOpen(null); setPaymentAmount(''); }}
                                className="btn-12 flex-1 py-3 text-xs border-white/40"
                              >
                                <span>Cancel</span>
                              </button>
                              <button
                                type="submit"
                                className="btn-12 flex-1 py-3 text-xs"
                              >
                                <span>Save</span>
                              </button>
                            </div>
                          </form>
                        </motion.div>
                      </div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })
          )}
        </div>

        {/* Create Debt Modal */}
        <AnimatePresence>
          {isModalOpen && (
            <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 ">
              <motion.div
                initial={{ opacity: 0, y: "100%" }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: "100%" }}
                transition={{ type: "spring", damping: 25, stiffness: 200 }}
                className="w-full sm:max-w-md bg-[#131B2F] border border-white/10 rounded-t-3xl sm:rounded-3xl p-6 sm:m-4 max-h-[90vh] overflow-y-auto"
              >
                <div className="flex justify-between items-center mb-6">
                  <h2 className="text-xl font-display font-semibold text-white">Add Debt / Loan</h2>
                  <button onClick={() => setIsModalOpen(false)} className="p-2 text-text-secondary hover:text-white rounded-full">
                    ✕
                  </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="block text-sm text-text-secondary mb-1">Loan Name (e.g. Car Loan)</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={e => setName(e.target.value)}
                      className="w-full bg-black/40 border border-white/10 rounded-2xl p-3 text-white focus:outline-none focus:border-indigo-500/50"
                      placeholder="Enter name"
                    />
                  </div>

                  <div>
                    <label className="block text-sm text-text-secondary mb-1">Total Amount Owed</label>
                    <input
                      type="number"
                      required
                      value={totalAmount}
                      onChange={e => setTotalAmount(e.target.value)}
                      className="w-full bg-black/40 border border-white/10 rounded-2xl p-3 text-white focus:outline-none focus:border-indigo-500/50"
                      placeholder="0.00"
                      step="0.01"
                    />
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm text-text-secondary mb-1">Interest Rate (%)</label>
                      <input
                        type="number"
                        value={interestRate}
                        onChange={e => setInterestRate(e.target.value)}
                        className="w-full bg-black/40 border border-white/10 rounded-2xl p-3 text-white focus:outline-none focus:border-indigo-500/50"
                        placeholder="Optional"
                        step="0.01"
                      />
                    </div>
                    <div>
                      <label className="block text-sm text-text-secondary mb-1">Next EMI Date</label>
                      <input
                        type="date"
                        value={nextEmiDate}
                        onChange={e => setNextEmiDate(e.target.value)}
                        className="w-full bg-black/40 border border-white/10 rounded-2xl p-3 text-white focus:outline-none focus:border-indigo-500/50"
                      />
                    </div>
                  </div>

                  <div className="pt-4 pb-24 sm:pb-6">
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="btn-12 w-full py-3.5 text-sm"
                    >
                      <span>{isSubmitting ? 'Saving...' : 'Save Loan'}</span>
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        <BottomNav />
      </div>
    </AuthGuard>
  );
}
