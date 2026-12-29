'use client';

import { memo, useState, useMemo, useEffect, useCallback } from 'react';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { formatCurrency, formatDate, getCategoryColor, isUnclearCategory, appNavigate } from '@/lib/utils';
import {
  Trash2, X, Utensils, Film, ShoppingBag, Car, Zap, Home,
  HeartPulse, PiggyBank, CircleEllipsis, ArrowDownLeft,
  Search, SlidersHorizontal, ArrowUpDown, Coffee, Users
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Spinner } from './ui/Spinner';
import { motion, AnimatePresence } from 'framer-motion';
import { useHorizontalSwipe } from '@/hooks/useHorizontalSwipe';
import { soundFX } from '@/lib/soundFx';
import { detectRecurringExpenses } from '@/lib/recurringDetector';

const PAGE_SIZE = 60;
const TYPE_TAB_ORDER: Array<'all' | 'debit' | 'credit'> = ['all', 'debit', 'credit'];

const QUICK_DEBIT_CATEGORIES = [
  { id: 'Food & Dining', short: 'Food' },
  { id: 'Chai & Snacks', short: 'Chai' },
  { id: 'Shopping', short: 'Shopping' },
  { id: 'Transport', short: 'Transport' },
  { id: 'Utilities', short: 'Utilities' },
  { id: 'Entertainment', short: 'Fun' },
  { id: 'Health & Fitness', short: 'Health' },
  { id: 'Housing', short: 'Housing' },
  { id: 'Savings', short: 'Savings' },
];

const QUICK_CREDIT_CATEGORIES = [
  { id: 'Income', short: 'Income' },
  { id: 'Salary', short: 'Salary' },
  { id: 'Refund', short: 'Refund' },
];

interface Transaction {
  id: string;
  date: string;
  merchant_clean: string;
  merchant_raw?: string;
  amount: number;
  category: string;
  type?: 'debit' | 'credit';
  source?: string;
}

const CategoryIcon = ({ category, className, isCredit }: { category: string; className?: string; isCredit?: boolean }) => {
  if (isCredit) {
    return <ArrowDownLeft className={cn('text-emerald-400', className)} />;
  }
  switch (category) {
    case 'Chai & Snacks': return <Coffee className={className} />;
    case 'Food & Dining': return <Utensils className={className} />;
    case 'Entertainment': return <Film className={className} />;
    case 'Shopping': return <ShoppingBag className={className} />;
    case 'Transport': return <Car className={className} />;
    case 'Utilities': return <Zap className={className} />;
    case 'Housing': return <Home className={className} />;
    case 'Health & Fitness': return <HeartPulse className={className} />;
    case 'Savings': return <PiggyBank className={className} />;
    default: return <CircleEllipsis className={className} />;
  }
};

interface TransactionRowProps {
  txn: Transaction;
  isCredit: boolean;
  isRecurring: boolean;
  isEditing: boolean;
  isUpdating: boolean;
  onToggleEdit: (id: string) => void;
  onCloseEdit: () => void;
  onCategoryChange: (id: string, category: string) => void;
  onDelete: (id: string) => void;
  onSplit: (txn: Transaction) => void;
}

const TransactionRow = memo(function TransactionRow({
  txn,
  isCredit,
  isRecurring,
  isEditing,
  isUpdating,
  onToggleEdit,
  onCloseEdit,
  onCategoryChange,
  onDelete,
  onSplit,
}: TransactionRowProps) {
  const catColor = getCategoryColor(txn.category);
  const quickOptions = isCredit ? QUICK_CREDIT_CATEGORIES : QUICK_DEBIT_CATEGORIES;
  const hideCategoryLabel = isUnclearCategory(txn.category);

  return (
    <li className="px-3.5 py-3 relative group">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onToggleEdit(txn.id)}
          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
        >
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
              isCredit
                ? 'bg-emerald-500/12 border-emerald-500/25 text-emerald-400'
                : 'bg-white/[0.04] border-white/[0.07] text-slate-300'
            }`}
          >
            <CategoryIcon category={txn.category || 'Miscellaneous'} className="w-4 h-4" isCredit={isCredit} />
          </div>

          <div className="min-w-0 flex-1">
            <p className="font-medium text-[13px] text-white truncate leading-tight">
              {txn.merchant_clean}
            </p>
            <div className="mt-1 flex items-center gap-1.5 flex-wrap">
              {!hideCategoryLabel && (
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium transition-opacity group-hover:opacity-90"
                  style={
                    isCredit
                      ? { backgroundColor: 'rgba(16, 185, 129, 0.14)', color: '#6ee7b7' }
                      : { backgroundColor: `${catColor}1a`, color: catColor }
                  }
                >
                  {txn.category}
                </span>
              )}
              {isRecurring && !isCredit && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#FFF4E5] text-[#9A6329] border border-[#ECCEA3]">
                  Likely recurring
                </span>
              )}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`font-display font-semibold text-sm tabular-nums ${
              isCredit ? 'text-emerald-400' : 'text-white'
            }`}
          >
            {isCredit ? `+${formatCurrency(txn.amount)}` : `-${formatCurrency(txn.amount)}`}
          </span>
          {!isCredit && (
            <button
              type="button"
              onClick={() => onSplit(txn)}
              className="p-1.5 text-slate-600 hover:text-emerald-400 active:text-emerald-400 rounded-lg transition-colors cursor-pointer"
              disabled={isUpdating}
              title="Split bill"
            >
              <Users className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onDelete(txn.id)}
            className="p-1.5 text-slate-600 hover:text-rose-400 active:text-rose-400 rounded-lg transition-colors cursor-pointer"
            disabled={isUpdating}
            title="Delete"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 1-Tap Inline Quick Category Bar */}
      {isEditing && (
        <div className="mt-2.5 pt-2 border-t border-white/[0.06] flex flex-wrap items-center gap-1.5">
          {quickOptions.map(opt => (
            <button
              key={opt.id}
              type="button"
              disabled={isUpdating}
              onClick={() => onCategoryChange(txn.id, opt.id)}
              className={`px-2.5 py-1 rounded-full text-[10px] font-semibold transition-colors cursor-pointer ${
                txn.category === opt.id
                  ? 'bg-white text-black'
                  : 'bg-white/[0.06] text-slate-300 hover:bg-white/15 hover:text-white'
              }`}
            >
              {opt.short}
            </button>
          ))}
          {!isCredit && (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => onSplit(txn)}
              className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 inline-flex items-center gap-1 cursor-pointer"
            >
              <Users className="w-2.5 h-2.5" />
              <span>Split</span>
            </button>
          )}
          <button
            type="button"
            onClick={onCloseEdit}
            className="ml-auto p-1 text-slate-400 hover:text-white rounded-md cursor-pointer"
            title="Close"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {isUpdating && (
        <div className="absolute inset-0 bg-black/50 flex items-center justify-center z-10">
          <Spinner className="w-4 h-4 text-primary" />
        </div>
      )}
    </li>
  );
});

interface TransactionListProps {
  transactions: Transaction[];
  onUpdate: (id: string, category: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  loading?: boolean;
}

export function TransactionList({ transactions, onUpdate, onDelete, loading }: TransactionListProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<'all' | 'debit' | 'credit'>('all');
  const [onlyUncategorized, setOnlyUncategorized] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebouncedValue(searchQuery, 180);
  const [sortBy, setSortBy] = useState<'latest' | 'highest' | 'lowest'>('latest');
  const [dateRange, setDateRange] = useState<'all' | 'this_week' | 'this_month' | 'last_90_days'>('all');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [typeDir, setTypeDir] = useState<1 | -1>(1);

  const isTxnCredit = (t: Transaction) => t.type === 'credit' || ['Income', 'Salary', 'Refund'].includes(t.category);

  const miscCount = useMemo(
    () => transactions.filter(t => !isTxnCredit(t) && t.category === 'Miscellaneous').length,
    [transactions]
  );

  const switchFilterType = (next: 'all' | 'debit' | 'credit') => {
    if (next === filterType) return;
    setTypeDir(TYPE_TAB_ORDER.indexOf(next) > TYPE_TAB_ORDER.indexOf(filterType) ? 1 : -1);
    setFilterType(next);
    if (next === 'credit') setOnlyUncategorized(false);
  };

  const innerListSwipe = useHorizontalSwipe({
    stopPropagationOnTrigger: false,
    onSwipeLeft: () => {
      const idx = TYPE_TAB_ORDER.indexOf(filterType);
      if (idx < TYPE_TAB_ORDER.length - 1) {
        if (typeof window !== 'undefined') {
          (window as any).__luminaInnerSwipeHandledAt = Date.now();
        }
        switchFilterType(TYPE_TAB_ORDER[idx + 1]);
      }
    },
    onSwipeRight: () => {
      const idx = TYPE_TAB_ORDER.indexOf(filterType);
      if (idx > 0) {
        if (typeof window !== 'undefined') {
          (window as any).__luminaInnerSwipeHandledAt = Date.now();
        }
        switchFilterType(TYPE_TAB_ORDER[idx - 1]);
      }
    },
  });

  // Filtered & Sorted transactions
  const filtered = useMemo(() => {
    let result = transactions.filter(t => {
      if (filterType === 'credit' && !isTxnCredit(t)) return false;
      if (filterType === 'debit' && isTxnCredit(t)) return false;
      if (onlyUncategorized && (isTxnCredit(t) || t.category !== 'Miscellaneous')) return false;

      if (dateRange !== 'all') {
        const txDate = new Date(t.date || 0);
        const now = new Date();
        if (dateRange === 'this_week') {
          const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
          if (txDate < weekAgo) return false;
        } else if (dateRange === 'this_month') {
          const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
          if (txDate < firstOfMonth) return false;
        } else if (dateRange === 'last_90_days') {
          const ninetyDaysAgo = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
          if (txDate < ninetyDaysAgo) return false;
        }
      }

      const minVal = parseFloat(minAmount);
      const maxVal = parseFloat(maxAmount);
      if (!isNaN(minVal) && t.amount < minVal) return false;
      if (!isNaN(maxVal) && t.amount > maxVal) return false;

      if (debouncedSearch.trim()) {
        const q = debouncedSearch.toLowerCase().trim();
        const mClean = (t.merchant_clean || '').toLowerCase();
        const cat = (t.category || '').toLowerCase();
        const amt = String(t.amount);
        if (!mClean.includes(q) && !cat.includes(q) && !amt.includes(q)) {
          return false;
        }
      }

      return true;
    });

    if (sortBy === 'highest') {
      result = [...result].sort((a, b) => b.amount - a.amount);
    } else if (sortBy === 'lowest') {
      result = [...result].sort((a, b) => a.amount - b.amount);
    } else {
      result = [...result].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    }

    return result;
  }, [transactions, filterType, onlyUncategorized, debouncedSearch, sortBy, dateRange, minAmount, maxAmount]);

  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
  }, [filterType, onlyUncategorized, debouncedSearch, sortBy, dateRange, minAmount, maxAmount]);

  const recurringTxIds = useMemo(() => detectRecurringExpenses(transactions).recurringTxIds, [transactions]);

  const stats = useMemo(() => {
    let totalOutflow = 0;
    for (const t of filtered) {
      if (!isTxnCredit(t)) totalOutflow += t.amount;
    }
    return { totalOutflow, count: filtered.length };
  }, [filtered]);

  const visibleTransactions = useMemo(
    () => (filtered.length > visibleLimit ? filtered.slice(0, visibleLimit) : filtered),
    [filtered, visibleLimit]
  );

  const grouped = useMemo(() => {
    const acc: Record<string, Transaction[]> = {};
    for (const txn of visibleTransactions) {
      const dateStr = formatDate(txn.date);
      if (!acc[dateStr]) acc[dateStr] = [];
      acc[dateStr].push(txn);
    }
    return acc;
  }, [visibleTransactions]);

  const handleToggleEdit = useCallback((id: string) => {
    setEditingId(prev => (prev === id ? null : id));
  }, []);

  const handleCloseEdit = useCallback(() => {
    setEditingId(null);
  }, []);

  const handleCategoryChange = useCallback(async (id: string, newCategory: string) => {
    setUpdatingId(id);
    try {
      await onUpdate(id, newCategory);
      soundFX.playCoin();
    } finally {
      setUpdatingId(null);
      setEditingId(null);
    }
  }, [onUpdate]);

  const handleDelete = useCallback(async (id: string) => {
    if (confirm('Delete this transaction?')) {
      setUpdatingId(id);
      try {
        await onDelete(id);
      } finally {
        setUpdatingId(null);
      }
    }
  }, [onDelete]);

  const handleSplit = useCallback((txn: Transaction) => {
    soundFX.playTap();
    const params = new URLSearchParams({
      txId: txn.id,
      merchant: txn.merchant_clean || 'Expense',
      amount: String(txn.amount),
      date: txn.date || '',
      category: txn.category || 'Miscellaneous',
    });
    appNavigate(`/splits?${params.toString()}`);
  }, []);

  if (loading) {
    return (
      <div className="flex justify-center p-8">
        <Spinner className="w-8 h-8 text-primary" />
      </div>
    );
  }

  const clearFilters = () => {
    setSearchQuery('');
    setFilterType('all');
    setOnlyUncategorized(false);
    setSortBy('latest');
    setDateRange('all');
    setMinAmount('');
    setMaxAmount('');
  };

  const activeAdvancedFilterCount = (dateRange !== 'all' ? 1 : 0) + (minAmount || maxAmount ? 1 : 0);
  const isAnyFilterActive = Boolean(
    searchQuery || filterType !== 'all' || onlyUncategorized || sortBy !== 'latest' || activeAdvancedFilterCount > 0
  );

  return (
    <div className="space-y-3 pb-20 select-none">
      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40" />
        <input
          type="text"
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          placeholder="Search merchant or amount..."
          className="w-full bg-[#111114] border border-white/[0.08] rounded-2xl pl-10 pr-9 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-white/25 transition-colors"
        />
        {searchQuery && (
          <button
            onClick={() => setSearchQuery('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Type Tabs & Controls */}
      <div className="flex items-center justify-between gap-2">
        <div className="relative flex p-0.5 bg-[#111114] border border-white/[0.08] rounded-xl">
          {[
            { id: 'all' as const, label: 'All', activeClass: 'text-white', pillClass: 'bg-white/15 border border-white/20' },
            { id: 'debit' as const, label: 'Expense', activeClass: 'text-rose-300', pillClass: 'bg-rose-500/20 border border-rose-500/35' },
            { id: 'credit' as const, label: 'Income', activeClass: 'text-emerald-300', pillClass: 'bg-emerald-500/20 border border-emerald-500/35' },
          ].map(tab => {
            const active = filterType === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => switchFilterType(tab.id)}
                className={`relative z-10 px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer ${
                  active ? tab.activeClass : 'text-slate-400 hover:text-white'
                }`}
              >
                {active && (
                  <motion.div
                    layoutId="tx-type-glider"
                    transition={{ type: 'spring', stiffness: 430, damping: 32 }}
                    className={`absolute inset-0 rounded-lg -z-10 ${tab.pillClass}`}
                  />
                )}
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsFilterDrawerOpen(!isFilterDrawerOpen)}
            className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              isFilterDrawerOpen || activeAdvancedFilterCount > 0
                ? 'bg-white/15 border-white/25 text-white'
                : 'bg-[#111114] border-white/[0.08] text-slate-300 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filter</span>
            {activeAdvancedFilterCount > 0 && (
              <span className="w-4 h-4 rounded-full bg-white text-black font-bold text-[9px] flex items-center justify-center">
                {activeAdvancedFilterCount}
              </span>
            )}
          </button>

          <div className="relative shrink-0">
            <select
              value={sortBy}
              onChange={e => setSortBy(e.target.value as any)}
              className="bg-[#111114] border border-white/[0.08] rounded-xl text-[11px] font-medium py-1.5 px-2.5 text-slate-200 focus:outline-none focus:border-white/25 cursor-pointer appearance-none pr-6"
            >
              <option value="latest" className="bg-[#111114]">Latest</option>
              <option value="highest" className="bg-[#111114]">Highest</option>
              <option value="lowest" className="bg-[#111114]">Lowest</option>
            </select>
            <ArrowUpDown className="w-3 h-3 text-white/40 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* Minimal Filter Drawer (Date + Amount) */}
      <AnimatePresence>
        {isFilterDrawerOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="p-3 bg-[#111114] border border-white/[0.08] rounded-2xl space-y-2.5 text-xs">
              <div className="grid grid-cols-4 gap-1">
                {[
                  { id: 'all', label: 'All Time' },
                  { id: 'this_week', label: '7 Days' },
                  { id: 'this_month', label: 'Month' },
                  { id: 'last_90_days', label: '90 Days' },
                ].map(r => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setDateRange(r.id as any)}
                    className={`py-1.5 px-1 rounded-lg text-center font-medium text-[10px] transition-colors cursor-pointer ${
                      dateRange === r.id
                        ? 'bg-white/15 text-white border border-white/25'
                        : 'bg-black/30 text-slate-400 hover:text-white border border-white/[0.05]'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  placeholder="Min ₹"
                  value={minAmount}
                  onChange={e => setMinAmount(e.target.value)}
                  className="w-full bg-black/30 border border-white/[0.08] rounded-xl px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-white/25"
                />
                <span className="text-slate-500 text-xs">–</span>
                <input
                  type="number"
                  placeholder="Max ₹"
                  value={maxAmount}
                  onChange={e => setMaxAmount(e.target.value)}
                  className="w-full bg-black/30 border border-white/[0.08] rounded-xl px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-white/25"
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Compact Summary & Uncategorized Quick-Review Chip */}
      <div className="flex items-center justify-between text-[11px] text-[#355E4B] font-medium px-1">
        <span>
          <strong className="text-[#1A382B] font-bold">{stats.count}</strong> {stats.count === 1 ? 'item' : 'items'}
          {stats.totalOutflow > 0 && (
            <span className="text-[#2A5C44] font-semibold ml-1.5">• {formatCurrency(stats.totalOutflow)}</span>
          )}
        </span>

        <div className="flex items-center gap-2">
          {miscCount > 0 && filterType !== 'credit' && (
            <button
              type="button"
              onClick={() => {
                setOnlyUncategorized(prev => !prev);
                soundFX.playTap();
              }}
              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold transition-colors cursor-pointer ${
                onlyUncategorized
                  ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                  : 'bg-white/[0.06] text-amber-300/90 hover:bg-white/10 border border-white/[0.08]'
              }`}
            >
              Uncategorized ({miscCount})
            </button>
          )}
          {isAnyFilterActive && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-slate-300 hover:text-white font-medium text-[11px] cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Swipeable Transaction Groups */}
      <div
        data-inner-swipe-left={filterType !== 'credit' ? 'true' : undefined}
        data-inner-swipe-right={filterType !== 'all' ? 'true' : undefined}
        onTouchStart={innerListSwipe.onTouchStart}
        onTouchEnd={innerListSwipe.onTouchEnd}
        className="space-y-3 min-h-[42vh]"
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${filterType}-${onlyUncategorized ? 'misc' : 'all'}`}
            initial={{ opacity: 0.4, x: typeDir * 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0.4, x: typeDir * -20 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-3"
          >
            {filtered.length === 0 ? (
              <div className="text-center p-10 bg-[#111114] border border-white/[0.07] rounded-2xl mt-2">
                <p className="text-slate-400 text-sm mb-3">
                  {onlyUncategorized ? 'All transactions are categorized.' : 'No transactions found.'}
                </p>
                {isAnyFilterActive && (
                  <button
                    onClick={clearFilters}
                    className="btn-12 px-4 py-2 text-xs"
                  >
                    <span>Reset</span>
                  </button>
                )}
              </div>
            ) : (
              Object.entries(grouped).map(([date, txns]: [string, Transaction[]]) => (
                <div key={date}>
                  <h4 className="text-[11px] font-medium text-slate-500 uppercase tracking-wider mb-1.5 px-1 sticky top-0 bg-[#000000] py-1 z-10">
                    {date}
                  </h4>
                  <ul className="bg-[#111114] border border-white/[0.07] rounded-2xl overflow-hidden divide-y divide-white/[0.05]">
                    {txns.map((txn: Transaction) => (
                      <TransactionRow
                        key={txn.id}
                        txn={txn}
                        isCredit={isTxnCredit(txn)}
                        isRecurring={recurringTxIds.has(txn.id)}
                        isEditing={editingId === txn.id}
                        isUpdating={updatingId === txn.id}
                        onToggleEdit={handleToggleEdit}
                        onCloseEdit={handleCloseEdit}
                        onCategoryChange={handleCategoryChange}
                        onDelete={handleDelete}
                        onSplit={handleSplit}
                      />
                    ))}
                  </ul>
                </div>
              ))
            )}

            {filtered.length > visibleTransactions.length && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => setVisibleLimit(prev => prev + PAGE_SIZE)}
                  className="btn-12 px-5 py-2 text-xs"
                >
                  <span>Show More ({filtered.length - visibleTransactions.length} remaining)</span>
                </button>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

