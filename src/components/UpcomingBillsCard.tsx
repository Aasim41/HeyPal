'use client';

import { useState, useEffect } from 'react';
import { getTrackedBills, markBillAsPaid, deleteTrackedBill, TrackedBill } from '@/lib/billTracker';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Calendar, CreditCard, Zap, CheckCircle2, Trash2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';

export function UpcomingBillsCard() {
  const [bills, setBills] = useState<TrackedBill[]>([]);

  const loadBills = () => {
    setBills(getTrackedBills());
  };

  useEffect(() => {
    loadBills();
    const handleUpdate = () => loadBills();
    window.addEventListener('lumina_bills_updated', handleUpdate);
    return () => window.removeEventListener('lumina_bills_updated', handleUpdate);
  }, []);

  const activeBills = bills.filter(b => !b.isPaid).sort((a, b) => a.daysLeft - b.daysLeft);
  if (activeBills.length === 0) return null;

  const handleMarkPaid = (id: string, title: string) => {
    markBillAsPaid(id);
    toast.success(`Marked ${title} as paid`);
  };

  const handleDelete = (id: string) => {
    deleteTrackedBill(id);
    toast.success('Bill removed');
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="p-4 rounded-2xl bg-[#111114] border border-amber-500/25 select-none"
    >
      <div className="flex items-center gap-2.5 mb-3">
        <div className="w-8 h-8 rounded-xl bg-amber-500/12 flex items-center justify-center text-amber-400">
          <Calendar className="w-4 h-4" />
        </div>
        <div>
          <h3 className="font-display font-semibold text-sm text-white">Upcoming Bills</h3>
          <p className="text-[11px] text-slate-400">
            {activeBills.length} {activeBills.length > 1 ? 'bills' : 'bill'} due soon
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <AnimatePresence>
          {activeBills.slice(0, 3).map(bill => {
            const isOverdue = bill.daysLeft < 0;
            const isDueToday = bill.daysLeft === 0;
            const isDueTomorrow = bill.daysLeft === 1;

            let badgeText = `In ${bill.daysLeft}d`;
            let badgeClass = 'bg-white/[0.06] text-slate-300';

            if (isOverdue) {
              badgeText = `Overdue ${Math.abs(bill.daysLeft)}d`;
              badgeClass = 'bg-rose-500/15 text-rose-400 font-semibold';
            } else if (isDueToday) {
              badgeText = 'Due Today';
              badgeClass = 'bg-rose-500/15 text-rose-400 font-semibold';
            } else if (isDueTomorrow) {
              badgeText = 'Tomorrow';
              badgeClass = 'bg-amber-500/15 text-amber-400 font-semibold';
            }

            return (
              <motion.div
                key={bill.id}
                layout
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, height: 0 }}
                className="p-3 rounded-xl bg-[#18181C] border border-white/[0.05] flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-lg bg-white/[0.05] flex items-center justify-center shrink-0">
                    {bill.type === 'credit_card' ? (
                      <CreditCard className="w-4 h-4 text-purple-400" />
                    ) : (
                      <Zap className="w-4 h-4 text-amber-400" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-xs text-white truncate">{bill.title}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-[10px] text-slate-400">{formatDate(bill.dueDate)}</span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-md ${badgeClass}`}>
                        {badgeText}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-semibold text-sm text-white tabular-nums mr-1">{formatCurrency(bill.amount)}</span>
                  <button
                    onClick={() => handleMarkPaid(bill.id, bill.title)}
                    className="p-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 transition-colors"
                    title="Mark as Paid"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(bill.id)}
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-rose-500/15 text-slate-400 hover:text-rose-400 transition-colors"
                    title="Remove"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
