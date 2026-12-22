'use client';

import { useState, useRef, useEffect } from 'react';
import toast from 'react-hot-toast';
import { CATEGORY_COLORS } from '@/lib/utils';
import { Button } from './ui/Button';
import { X, Camera, ArrowUpRight, ArrowDownLeft, Coins, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ManualEntryFormProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: any) => Promise<void>;
  initialData?: any;
  isRoastMode?: boolean;
}

import { useAuth } from '@/hooks/useAuth';
import { useExpenseData } from '@/hooks/useExpenseData';
import { getRoast, getCurrencyRates } from '@/lib/api';
import { soundFX } from '@/lib/soundFx';
import { useHorizontalSwipe } from '@/hooks/useHorizontalSwipe';
import { RoastModal } from './RoastModal';
import { motion, AnimatePresence } from 'framer-motion';

export function ManualEntryForm({ isOpen, onClose, onSubmit, initialData, isRoastMode }: ManualEntryFormProps) {
  const getLocalDateString = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const [date, setDate] = useState(getLocalDateString());
  const [merchant, setMerchant] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [txnType, setTxnType] = useState<'debit' | 'credit'>('debit');
  const [loading, setLoading] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [overdraftWarning, setOverdraftWarning] = useState<number | null>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const handleScanReceipt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setIsScanning(true);
    const toastId = toast.loading('Reading receipt...', { icon: '📸' });
    try {
      const { scanReceiptWithAI } = await import('@/lib/aiReceiptScanner');
      const result = await scanReceiptWithAI(files[0]);
      if (result.merchant && result.merchant !== 'Receipt Expense') {
        setMerchant(result.merchant);
      }
      if (result.total_amount > 0) {
        setAmount(String(result.total_amount));
      }
      if (result.category) {
        setCategory(result.category);
      }
      if (result.date) {
        setDate(result.date);
      }
      setTxnType('debit');
      toast.success(`Scanned ${result.merchant} (₹${result.total_amount})!`, { id: toastId });
    } catch (err) {
      toast.error('Could not scan receipt. Please enter details manually.', { id: toastId });
    } finally {
      setIsScanning(false);
    }
  };

  const [showCurrency, setShowCurrency] = useState(false);
  const [currency, setCurrency] = useState('USD');
  const [rates, setRates] = useState<Record<string, number>>({});

  useEffect(() => {
    getCurrencyRates().then(r => setRates(r.rates)).catch(console.error);
  }, []);

  useEffect(() => {
    if (initialData && isOpen) {
      setMerchant(initialData.merchant || '');
      setAmount(initialData.amount ? initialData.amount.toString() : '');
      setDate(initialData.date || getLocalDateString());
      setCategory(initialData.category || '');
      setTxnType(initialData.type || (['Income', 'Salary', 'Refund'].includes(initialData.category) ? 'credit' : 'debit'));
    } else if (isOpen && !initialData) {
      // Reset default to local date when opening a fresh form
      setDate(getLocalDateString());
      setTxnType('debit');
    }
  }, [initialData, isOpen]);

  const { user } = useAuth();
  const { summary } = useExpenseData({
    includeCategories: false,
    includeTrends: false,
    includeForecast: false,
    includeSubscriptions: false,
    scheduleRecap: false,
    enabled: isOpen,
  });
  const [roastMessage, setRoastMessage] = useState<string | null>(null);

  const entrySwipe = useHorizontalSwipe({
    onSwipeLeft: () => {
      if (txnType === 'debit') {
        setTxnType('credit');
        setCategory('Income');
        soundFX.playTap();
      }
    },
    onSwipeRight: () => {
      if (txnType === 'credit') {
        setTxnType('debit');
        setCategory('');
        soundFX.playTap();
      }
    },
  });

  const submitTransaction = async (rawAmt: number, explicitCategory?: string) => {
    if (!rawAmt || isNaN(rawAmt) || rawAmt <= 0 || !date) return;

    const expenseAmount = showCurrency ? rawAmt * (rates[currency] || 1) : rawAmt;
    const finalCategory = explicitCategory || category || (txnType === 'credit' ? 'Income' : 'Miscellaneous');
    const finalMerchant = merchant.trim() || finalCategory;

    // Check for overdraft if warning hasn't been shown yet (only for expenses)
    if (txnType === 'debit' && overdraftWarning === null) {
      const budget = user?.monthly_budget || 0;
      const totalSpent = summary?.total_this_month || 0;
      const totalSaved = summary?.total_saved_this_month || 0;
      const remaining = budget - totalSpent - totalSaved;

      if (budget > 0 && expenseAmount > remaining) {
        const diff = expenseAmount - remaining;
        if (totalSaved >= diff) {
          setAmount(String(rawAmt));
          setOverdraftWarning(diff);
          return;
        }
      }
    }

    setLoading(true);
    try {
      await onSubmit({
        date,
        merchant: finalMerchant,
        amount: expenseAmount,
        currency: showCurrency ? currency : 'INR',
        original_amount: showCurrency ? rawAmt : null,
        category: finalCategory,
        type: txnType,
      });
      soundFX.playChaChing();

      if (overdraftWarning && overdraftWarning > 0) {
        await onSubmit({
          date,
          merchant: 'Overdraft Cover',
          amount: -overdraftWarning,
          category: 'Savings',
        });
      }

      let gotRoast = false;
      try {
        const roastResp = await getRoast({
          amount: expenseAmount,
          merchant: finalMerchant,
          category: finalCategory,
        });

        if (roastResp.message) {
          setRoastMessage(roastResp.message);
          gotRoast = true;
        }
      } catch (e) {
        console.error(e);
      }

      setMerchant('');
      setAmount('');
      setCategory('');
      setOverdraftWarning(null);

      import('@/lib/notifications').then(({ checkBudgetsAndNotify }) => {
        checkBudgetsAndNotify();
      });

      if (!gotRoast) {
        onClose();
      }
    } catch (err) {
      console.error('Failed to add transaction', err);
      toast.error('Failed to save transaction');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || !date) return;
    await submitTransaction(parseFloat(amount));
  };

  const QUICK_CHIPS = [
    { amount: 10, defaultCategory: 'Chai & Snacks' },
    { amount: 20, defaultCategory: 'Chai & Snacks' },
    { amount: 50, defaultCategory: 'Food & Dining' },
    { amount: 100, defaultCategory: 'Food & Dining' },
    { amount: 200, defaultCategory: 'Miscellaneous' },
    { amount: 500, defaultCategory: 'Miscellaneous' },
  ];

  const handleQuickChip = async (chip: { amount: number; defaultCategory: string }) => {
    if (loading) return;
    const cat = category || (txnType === 'credit' ? 'Income' : chip.defaultCategory);
    await submitTransaction(chip.amount, cat);
  };

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/80  z-[999]"
              onClick={onClose}
            />
            
            <div className="fixed inset-0 z-[999] flex items-end justify-center pointer-events-none">
              <motion.div 
                initial={{ opacity: 0, y: 100 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 100 }}
                transition={{ type: "spring", damping: 25, stiffness: 300 }}
                data-no-swipe="true"
                onTouchStart={entrySwipe.onTouchStart}
                onTouchEnd={entrySwipe.onTouchEnd}
                className="w-full max-w-md bg-[#111114] p-6 pt-5 rounded-t-3xl border border-white/[0.08] border-b-0 shadow-2xl pointer-events-auto max-h-[85vh] overflow-y-auto"
              >
                <div className="flex justify-between items-center mb-4">
                  <h2 className="text-xl font-display font-bold text-white">
                    {txnType === 'credit' ? 'Add Income' : 'Add Expense'}
                  </h2>
                  <div className="flex items-center gap-2">
                    <input
                      ref={cameraInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={handleScanReceipt}
                    />
                    <button
                      type="button"
                      disabled={isScanning}
                      onClick={() => cameraInputRef.current?.click()}
                      className="btn-12 px-3 py-1.5 text-xs"
                      title="Scan receipt with camera"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Camera className="w-3.5 h-3.5" />
                        <span>{isScanning ? 'Scanning...' : 'Scan Receipt'}</span>
                      </span>
                    </button>
                    <button onClick={onClose} className="p-2 bg-white/5 rounded-full hover:bg-white/10 text-text-secondary transition-colors active:scale-90">
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* Expense vs Income Toggle with Flowing Glider */}
                <div className="relative flex p-1 bg-black/40 border border-white/10 rounded-2xl mb-4">
                  <button
                    type="button"
                    onClick={() => { setTxnType('debit'); setCategory(''); soundFX.playTap(); }}
                    className={`relative z-10 flex-1 py-2 text-xs font-semibold rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                      txnType === 'debit' ? 'text-rose-300' : 'text-white/60 hover:text-white'
                    }`}
                  >
                    {txnType === 'debit' && (
                      <motion.div
                        layoutId="entry-type-glider"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 bg-rose-500/20 border border-rose-500/35 rounded-xl -z-10"
                      />
                    )}
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    <span>Expense (Debit)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setTxnType('credit'); setCategory('Income'); soundFX.playTap(); }}
                    className={`relative z-10 flex-1 py-2 text-xs font-semibold rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                      txnType === 'credit' ? 'text-emerald-300' : 'text-white/60 hover:text-white'
                    }`}
                  >
                    {txnType === 'credit' && (
                      <motion.div
                        layoutId="entry-type-glider"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 bg-emerald-500/20 border border-emerald-500/35 rounded-xl -z-10"
                      />
                    )}
                    <ArrowDownLeft className="w-3.5 h-3.5" />
                    <span>Income (Credit)</span>
                  </button>
                </div>

                  {/* 2-Tap Instant Amount Chips */}
                  <div className="mb-3">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[10px] font-semibold text-amber-300/90 uppercase tracking-wider inline-flex items-center gap-1">
                        <Zap className="w-3 h-3" />
                        <span>1-Tap Quick Log</span>
                      </span>
                      <span className="text-[10px] text-white/40">Tap to log immediately</span>
                    </div>
                    <div className="grid grid-cols-6 gap-1.5">
                      {QUICK_CHIPS.map((chip) => (
                        <button
                          key={chip.amount}
                          type="button"
                          disabled={loading}
                          onClick={() => handleQuickChip(chip)}
                          className="py-2 rounded-xl bg-white/[0.06] hover:bg-emerald-500/20 border border-white/10 hover:border-emerald-500/40 text-xs font-bold text-white transition-all active:scale-95 cursor-pointer tabular-nums"
                        >
                          ₹{chip.amount}
                        </button>
                      ))}
                    </div>
                  </div>

                  <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-white/70 uppercase tracking-wider mb-1.5">
                      Amount (₹)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-bold text-white/40">₹</span>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder="0.00"
                        className="w-full pl-8 pr-4 py-3 bg-white/5 border border-white/10 rounded-xl text-lg font-bold text-white placeholder-white/20 focus:outline-none focus:border-emerald-500/70 focus:bg-white/[0.07] transition-all"
                      />
                    </div>
                    <div className="flex items-center gap-2 mt-2">
                      <button type="button" onClick={() => setShowCurrency(!showCurrency)}
                        className="text-xs text-slate-400 hover:text-white transition-colors font-medium cursor-pointer inline-flex items-center gap-1.5">
                        <Coins className="w-3.5 h-3.5 text-emerald-400" />
                        <span>{showCurrency ? 'Hide' : 'Add'} Currency Conversion</span>
                      </button>
                    </div>
                    {showCurrency && (
                      <div className="flex gap-2 items-center mt-2 p-3 bg-white/5 rounded-xl border border-white/10">
                        <select value={currency} onChange={e => setCurrency(e.target.value)}
                          className="bg-black/50 border border-white/10 rounded-lg px-2 py-1.5 text-white text-xs">
                          {Object.keys(rates).map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                        <span className="text-xs text-text-secondary">×</span>
                        <span className="text-xs text-text-secondary">{rates[currency] || '?'}</span>
                        <span className="text-xs text-text-secondary">=</span>
                        <span className="text-xs font-bold text-primary">₹{amount ? (parseFloat(amount) * (rates[currency] || 1)).toFixed(0) : '0'}</span>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-white/70 uppercase tracking-wider mb-1.5">
                      {txnType === 'credit' ? 'Source / Payer (Optional)' : 'Merchant / Description (Optional)'}
                    </label>
                    <input
                      type="text"
                      value={merchant}
                      onChange={(e) => setMerchant(e.target.value)}
                      placeholder={txnType === 'credit' ? 'e.g. Salary, Client payment, Friend transfer' : 'e.g. Zomato, Rent, Uber'}
                      className="w-full px-4 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder-white/30 focus:outline-none focus:border-indigo-500/70 focus:bg-white/[0.07] transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-white/70 uppercase tracking-wider mb-1.5">
                      Date
                    </label>
                    <input
                      type="date"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full px-4 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-indigo-500/70 focus:bg-white/[0.07] transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-white/70 uppercase tracking-wider mb-1.5">
                      Category (Optional)
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-4 py-2.5 bg-slate-800/90 border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-indigo-500/70 transition-all"
                    >
                      <option value="">Automatic</option>
                      {txnType === 'credit' ? (
                        <>
                          <option value="Income">Income</option>
                          <option value="Salary">Salary</option>
                          <option value="Freelance">Freelance</option>
                          <option value="Refund">Refund / Cashback</option>
                          <option value="Investment Return">Investment Return</option>
                          <option value="Gift / Transfer">Gift / Transfer</option>
                          <option value="Miscellaneous">Miscellaneous</option>
                        </>
                      ) : (
                        Object.keys(CATEGORY_COLORS).map(cat => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))
                      )}
                    </select>
                  </div>

                  <div className="w-full pt-2">
                    {overdraftWarning !== null && txnType === 'debit' && (
                      <div className="mb-4 p-4 bg-amber-500/10 border border-amber-500/30 rounded-2xl">
                        <p className="text-amber-400 text-sm font-bold mb-1">Budget Exceeded!</p>
                        <p className="text-white/70 text-xs font-medium">
                          You are exceeding your remaining budget by ₹{overdraftWarning.toFixed(2)}. 
                          This will be automatically deducted from your Savings.
                        </p>
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={loading}
                      className="btn-12 w-full py-3.5 text-sm"
                    >
                      <span>{loading ? "Saving..." : (overdraftWarning !== null ? "Confirm & Deduct from Savings" : (txnType === 'credit' ? "Save Income" : "Save Expense"))}</span>
                    </button>
                  </div>
                  
                  {overdraftWarning !== null && (
                    <button 
                      type="button" 
                      onClick={() => setOverdraftWarning(null)} 
                      className="w-full text-white/50 font-semibold text-xs hover:text-rose-400 transition-colors text-center mt-2 cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </form>
              </motion.div>
            </div>
          </>
        )}
      </AnimatePresence>
      <RoastModal 
        isOpen={!!roastMessage} 
        message={roastMessage || ""} 
        onClose={() => {
          setRoastMessage(null);
          onClose();
        }} 
      />
    </>
  );
}
