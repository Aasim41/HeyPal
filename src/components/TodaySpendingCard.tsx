'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AnimatedCounter } from './AnimatedCounter';
import { formatCurrency } from '@/lib/utils';
import { soundFX } from '@/lib/soundFx';
import { Receipt, ChevronDown, ArrowRight } from 'lucide-react';

interface TodaySpendingCardProps {
  spentToday: number;
  todayVaultBuffer?: number;
  balanceLeftToday?: number;
  dailyAllowance?: number;
  todayTxCount: number;
  onViewExpenses?: () => void;
  onInfoClick?: (title: string, message: string, icon: any) => void;
}

export function TodaySpendingCard({
  spentToday = 0,
  todayVaultBuffer = 0,
  dailyAllowance = 0,
  todayTxCount = 0,
  onViewExpenses,
}: TodaySpendingCardProps) {
  const [expanded, setExpanded] = useState(false);

  const realSpentToday = Math.max(0, Math.round((spentToday - todayVaultBuffer) * 100) / 100);

  const hasCap = dailyAllowance > 0;
  const paceRatio = hasCap ? Math.min((spentToday / dailyAllowance) * 100, 100) : 0;
  const leftToday = hasCap ? Math.round((dailyAllowance - spentToday) * 100) / 100 : 0;

  let barColor = 'bg-cyan-400';
  let statusTextColor = 'text-cyan-300';
  if (hasCap && spentToday > dailyAllowance) {
    barColor = 'bg-rose-400';
    statusTextColor = 'text-rose-400';
  } else if (hasCap && spentToday >= dailyAllowance * 0.8) {
    barColor = 'bg-amber-400';
    statusTextColor = 'text-amber-300';
  }

  return (
    <div
      onClick={() => setExpanded(prev => !prev)}
      className="mt-3 p-4 rounded-2xl bg-[#111114] border border-white/[0.07] hover:border-cyan-400/25 transition-colors cursor-pointer select-none"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-cyan-500/12 border border-cyan-500/20 text-cyan-300 flex items-center justify-center shrink-0">
            <Receipt className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
              <span>Spent today</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
              />
            </p>
            <p className="text-[11px] text-slate-500">
              {todayTxCount} {todayTxCount === 1 ? 'expense' : 'expenses'}
              {todayVaultBuffer > 0 && (
                <span className="text-amber-300/90"> • +{formatCurrency(todayVaultBuffer)} Vault buffer</span>
              )}
            </p>
          </div>
        </div>

        <div className="text-lg font-display font-bold text-white tabular-nums shrink-0">
          <AnimatedCounter value={spentToday} />
        </div>
      </div>

      {hasCap && (
        <div className="mt-3 h-1.5 w-full bg-[#000000] rounded-full overflow-hidden">
          <motion.div
            className={`h-full rounded-full ${barColor}`}
            initial={{ width: 0 }}
            animate={{ width: `${paceRatio}%` }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
          />
        </div>
      )}

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="pt-3 mt-3 border-t border-white/[0.06] flex items-center justify-between gap-2 text-xs">
              <span className={statusTextColor}>
                {todayVaultBuffer > 0
                  ? `Real: ${formatCurrency(realSpentToday)} + ${formatCurrency(todayVaultBuffer)} buffer to curb spend`
                  : hasCap
                    ? leftToday >= 0
                      ? `${formatCurrency(leftToday)} within today's pace`
                      : `${formatCurrency(Math.abs(leftToday))} above daily pace`
                    : `${todayTxCount} logged today`}
              </span>
              {onViewExpenses && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    soundFX.playCoin();
                    onViewExpenses();
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-300 hover:text-cyan-200 cursor-pointer shrink-0"
                >
                  <span>View Expenses</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
