'use client';

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Settings, DollarSign, Euro, IndianRupee, PoundSterling, Download, Upload, FileText, ShieldCheck, Trash2, BellRing, Mail } from 'lucide-react';
import { isNotificationAccessEnabled, openNotificationAccessSettings } from '@/hooks/useSMSSync';
import { updateUserProfile } from '@/lib/api';
import { Spinner } from '@/components/ui/Spinner';
import toast from 'react-hot-toast';
import { useAuth } from '@/hooks/useAuth';
import { db, todayISO } from '@/lib/db';
import { exportAllData, importData, getLastBackupTime } from '@/lib/dataBackup';
import { appNavigate } from '@/lib/utils';
import { soundFX } from '@/lib/soundFx';

export function SettingsModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { user, refreshUser } = useAuth();
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [budgetAmount, setBudgetAmount] = useState('');
  const [budgetDays, setBudgetDays] = useState('30');
  const [savingBudget, setSavingBudget] = useState(false);
  const [lastBackupTime, setLastBackupTime] = useState<string | null>(null);
  const [notifEnabled, setNotifEnabled] = useState(false);

  useEffect(() => {
    const refreshNotifState = () => {
      isNotificationAccessEnabled().then(setNotifEnabled).catch(() => {});
    };

    if (isOpen) {
      setLastBackupTime(getLastBackupTime());
      refreshNotifState();
      if (user) {
        setBudgetAmount(user.monthly_budget?.toString() || '');
        setBudgetDays(user.budget_days?.toString() || '30');
      }
      window.addEventListener('focus', refreshNotifState);
      return () => window.removeEventListener('focus', refreshNotifState);
    }
  }, [isOpen, user]);

  const handleUpdateBudget = async () => {
    const parsedAmount = parseFloat(budgetAmount);
    const parsedDays = parseInt(budgetDays, 10);
    if (isNaN(parsedAmount) || parsedAmount < 0) {
      soundFX.playSoftThud();
      toast.error('Please enter a valid budget amount');
      return;
    }
    if (isNaN(parsedDays) || parsedDays < 1 || parsedDays > 365) {
      soundFX.playSoftThud();
      toast.error('Please enter between 1 and 365 days');
      return;
    }
    setSavingBudget(true);
    const toastId = toast.loading('Updating budget...');
    try {
      await updateUserProfile({
        monthly_budget: parsedAmount,
        budget_days: parsedDays,
        last_budget_update: todayISO()
      });
      await refreshUser();
      localStorage.removeItem('lumina_summary');
      localStorage.removeItem('lumina_categories');
      localStorage.removeItem('lumina_trends');
      localStorage.removeItem('lumina_subscriptions');
      window.dispatchEvent(new Event('lumina_refresh_data'));
      soundFX.playSuccess();
      toast.success('Budget updated! Recalculating...', { id: toastId });
      window.location.reload();
    } catch {
      soundFX.playSoftThud();
      toast.error('Failed to update budget', { id: toastId });
    } finally {
      setSavingBudget(false);
    }
  };

  const handleCurrencyChange = async (newCurrency: string) => {
    if (newCurrency === (user?.preferred_currency || 'INR')) return;
    setLoading(true);
    const toastId = toast.loading('Changing currency...');
    try {
      await updateUserProfile({ preferred_currency: newCurrency });
      localStorage.setItem('preferred_currency', newCurrency);
      await refreshUser();
      localStorage.removeItem('lumina_summary');
      localStorage.removeItem('lumina_categories');
      localStorage.removeItem('lumina_trends');
      localStorage.removeItem('lumina_transactions');
      soundFX.playSuccess();
      toast.success(`Currency changed to ${newCurrency}`, { id: toastId });
      window.location.reload();
    } catch {
      soundFX.playSoftThud();
      toast.error('Failed to change currency', { id: toastId });
    } finally {
      setLoading(false);
    }
  };

  const handleExportData = async () => {
    const toastId = toast.loading('Creating backup...');
    try {
      await exportAllData('');
      setLastBackupTime(new Date().toISOString());
      soundFX.playSuccess();
      toast.success('Backup saved successfully', { id: toastId });
    } catch {
      soundFX.playSoftThud();
      toast.error('Export failed', { id: toastId });
    }
  };

  const handleImportData = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const toastId = toast.loading('Importing data...');
    try {
      const result = await importData(file);
      if (result.success) {
        setLastBackupTime(new Date().toISOString());
        soundFX.playChaChing();
        toast.success(result.message, { id: toastId });
        await refreshUser();
        window.location.reload();
      } else {
        soundFX.playSoftThud();
        toast.error(result.message, { id: toastId });
      }
    } catch {
      soundFX.playSoftThud();
      toast.error('Import failed', { id: toastId });
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDeleteAccount = async () => {
    soundFX.playSoftThud();
    if (!window.confirm('Are you sure you want to delete your Lumina account and wipe all local transaction data? This cannot be undone.')) {
      return;
    }
    try {
      await db.delete();
      localStorage.clear();
      toast.success('All data wiped successfully.');
      appNavigate('/login', { replace: true });
    } catch {
      toast.error('Failed to wipe data');
    }
  };

  const currencies = [
    { code: 'INR', icon: IndianRupee, name: 'Indian Rupee' },
    { code: 'USD', icon: DollarSign, name: 'US Dollar' },
    { code: 'EUR', icon: Euro, name: 'Euro' },
    { code: 'GBP', icon: PoundSterling, name: 'British Pound' },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/75 z-[100]"
          />
          <motion.div
            initial={{ opacity: 0, y: 100 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: '100%' }}
            className="fixed inset-x-0 bottom-0 sm:inset-auto sm:top-1/2 sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:max-w-md w-full bg-[#111114] border border-white/[0.08] rounded-t-3xl sm:rounded-3xl p-6 z-[100] flex flex-col shadow-2xl pb-safe max-h-[85dvh] overflow-y-auto"
          >
            <div className="flex justify-between items-center mb-6">
              <div className="flex items-center space-x-2">
                <Settings className="w-5 h-5 text-zinc-300" />
                <h2 className="text-lg font-bold text-white">Settings</h2>
              </div>
              <button onClick={onClose} className="p-2 bg-white/[0.06] rounded-full text-slate-400 hover:text-white transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Auto-Tracking Sources */}
              <div className="bg-[#18181C] border border-white/[0.06] p-4 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                    <BellRing className="w-4 h-4 text-emerald-400" />
                    <span>Auto-Tracking Sources</span>
                  </h3>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                      notifEnabled
                        ? 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30'
                        : 'text-amber-300 bg-amber-500/10 border-amber-500/20'
                    }`}
                  >
                    {notifEnabled ? 'Notifications On' : 'Notifications Off'}
                  </span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Reads payment alerts locally from PhonePe, GPay, Paytm, and banking apps (including small UPI payments) alongside optional bank SMS. Duplicates are automatically merged.
                </p>
                {!notifEnabled && (
                  <button
                    type="button"
                    onClick={() => openNotificationAccessSettings()}
                    className="btn-12 w-full py-2.5 text-xs border-white/50"
                  >
                    <span>Enable UPI &amp; Bank Notification Reader</span>
                  </button>
                )}
                <div className="flex items-center justify-between pt-1 border-t border-white/[0.06] text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-slate-500" />
                    <span>Bank Email Alerts (Gmail)</span>
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.05] text-slate-400 border border-white/10">
                    Optional • Later
                  </span>
                </div>
              </div>

              {/* Currency Selector */}
              <div className="bg-[#18181C] border border-white/[0.06] p-4 rounded-2xl">
                <h3 className="text-sm font-semibold text-white mb-3">Currency</h3>
                <div className="grid grid-cols-2 gap-2.5">
                  {currencies.map(c => {
                    const Icon = c.icon;
                    const isActive = (user?.preferred_currency || 'INR') === c.code;
                    return (
                      <button
                        key={c.code}
                        onClick={() => handleCurrencyChange(c.code)}
                        disabled={loading}
                        className={`p-3 rounded-xl flex items-center space-x-2 border transition-colors ${
                          isActive
                            ? 'bg-white/12 border-white/30 text-white'
                            : 'bg-[#111114] border-white/[0.06] text-slate-400 hover:text-white'
                        }`}
                      >
                        {loading && !isActive ? (
                          <Spinner className="w-4 h-4" />
                        ) : (
                          <Icon className="w-4 h-4" />
                        )}
                        <span className="font-medium text-sm">{c.code}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Budget Settings */}
              <div className="bg-[#18181C] border border-white/[0.06] p-4 rounded-2xl space-y-3.5">
                <h3 className="text-sm font-semibold text-white">Budget Plan</h3>

                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Budget Amount</label>
                  <input
                    type="number"
                    min="0"
                    value={budgetAmount}
                    onChange={(e) => setBudgetAmount(e.target.value)}
                    className="w-full bg-[#000000] border border-white/10 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-white/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Number of Days</label>
                  <input
                    type="number"
                    min="1"
                    max="365"
                    value={budgetDays}
                    onChange={(e) => setBudgetDays(e.target.value)}
                    className="w-full bg-[#000000] border border-white/10 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-white/30"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    Daily spend limit divides across these days (e.g. 7, 15, or 30).
                  </p>
                </div>

                <button
                  onClick={handleUpdateBudget}
                  disabled={savingBudget}
                  className="btn-12 w-full py-3 text-xs"
                >
                  <span className="inline-flex items-center gap-2">
                    {savingBudget ? <Spinner className="w-4 h-4" /> : null}
                    <span>Save Budget</span>
                  </span>
                </button>
              </div>

              {/* Data Backup & Restore */}
              <div className="bg-white/5 border border-white/10 p-4 rounded-2xl">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-sm font-semibold text-white">Data Backup & Restore</h3>
                  {lastBackupTime ? (
                    <span className="text-[11px] text-zinc-300 bg-white/10 border border-white/15 px-2 py-0.5 rounded-full">
                      Backed up {new Date(lastBackupTime).toLocaleDateString()}
                    </span>
                  ) : (
                    <span className="text-[11px] text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-full">
                      No backup yet
                    </span>
                  )}
                </div>
                <div className="space-y-3">
                  <button
                    onClick={handleExportData}
                    className="btn-12 w-full px-4 py-3 text-xs border-white/50"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Download className="w-4 h-4" />
                      <span>Save Backup</span>
                    </span>
                  </button>

                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-12 w-full px-4 py-3 text-xs border-white/50"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Upload className="w-4 h-4" />
                      <span>Restore from Backup File</span>
                    </span>
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json"
                    onChange={handleImportData}
                    className="hidden"
                  />
                </div>
                <p className="text-xs text-slate-400 mt-3">
                  Tip: Export your data regularly to keep a backup on your phone storage.
                </p>
              </div>

              {/* Legal, Privacy & Delete Account */}
              <div className="bg-white/5 border border-white/10 p-4 rounded-2xl space-y-3">
                <h3 className="text-sm font-semibold text-white">Legal & Account</h3>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      appNavigate('/privacy');
                    }}
                    className="btn-12 px-3 py-2.5 text-[11px] border-white/40"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Privacy Policy</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      appNavigate('/terms');
                    }}
                    className="btn-12 px-3 py-2.5 text-[11px] border-white/40"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5" />
                      <span>Terms of Use</span>
                    </span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleDeleteAccount}
                  className="btn-12 w-full px-4 py-3 text-xs border-rose-500/80"
                >
                  <span className="inline-flex items-center gap-2">
                    <Trash2 className="w-4 h-4" />
                    <span>Delete Account & Wipe All Data</span>
                  </span>
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
