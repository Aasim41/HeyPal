'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { AuthGuard } from '@/components/AuthGuard';
import { BottomNav } from '@/components/BottomNav';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { useExpenseData } from '@/hooks/useExpenseData';
import { appNavigate } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import { MetricCard } from '@/components/MetricCard';
import { AnimatedCounter } from '@/components/AnimatedCounter';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

import { MiniCalendar } from '@/components/MiniCalendar';
import { UpcomingBillsCard } from '@/components/UpcomingBillsCard';
import { TodaySpendingCard } from '@/components/TodaySpendingCard';
import { HeroSpotlightBanner } from '@/components/HeroSpotlightBanner';
import { PendingPaymentBanner } from '@/components/PendingPaymentBanner';
import { LuminaLogo } from '@/components/LuminaLogo';
import { GoalIcon } from '@/components/GoalIcon';
import { Calendar, Trash2, Award, Plus, Rocket, Trophy, TrendingUp, Activity, Target, PiggyBank, Flame, RefreshCw, X, Settings, AlertTriangle, Bell, ArrowRight, Lock, MoreVertical, LogOut, Wallet, ChevronDown } from 'lucide-react';
import { deleteSubscription, createSubscription, getTransactions, getAlerts, getGoals, updateUserProfile, autoDeductStealth } from '@/lib/api';
import { getBudgetCycle } from '@/lib/analytics';
import { detectRecurringSubscriptions, dismissSubscription, type DetectedSubscription } from '@/lib/subscriptionDetector';
import { soundFX } from '@/lib/soundFx';
import { App as CapApp } from '@capacitor/app';
import { restoreFromAutoFilesystemSnapshotIfEmpty, saveAutoFilesystemSnapshot } from '@/lib/dataBackup';

import { formatCurrency, PERSONA_CONFIGS, formatTitleCase } from '@/lib/utils';
import { Spinner } from '@/components/ui/Spinner';
import { CategoryIcon } from '@/components/CategoryIcon';
import { getCategoryColor } from '@/lib/utils';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { useSMSSync, openNotificationAccessSettings } from '@/hooks/useSMSSync';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { Preferences } from '@capacitor/preferences';
import { scheduleSubscriptionReminders } from '@/lib/notifications';

const CategoryDonutChart = dynamic(() => import('@/components/CategoryDonutChart').then(m => m.CategoryDonutChart), { ssr: false });
const SpendingLineChart = dynamic(() => import('@/components/SpendingLineChart').then(m => m.SpendingLineChart), { ssr: false });
const RolloverModal = dynamic(() => import('@/components/RolloverModal').then(m => m.RolloverModal), { ssr: false });
const SaveMoneyModal = dynamic(() => import('@/components/SaveMoneyModal').then(m => m.SaveMoneyModal), { ssr: false });
const SubscriptionModal = dynamic(() => import('@/components/SubscriptionModal').then(m => m.SubscriptionModal), { ssr: false });
const AchievementModal = dynamic(() => import('@/components/AchievementModal').then(m => m.AchievementModal), { ssr: false });
const SettingsModal = dynamic(() => import('@/components/SettingsModal').then(m => m.SettingsModal), { ssr: false });
const SMSDisclosureModal = dynamic(() => import('@/components/SMSDisclosureModal').then(m => m.SMSDisclosureModal), { ssr: false });

export default function Dashboard() {
  const { user, logout, refreshUser } = useAuth();
  usePushNotifications();
  const { summary, categories, trends, subscriptions, loading, refresh } = useExpenseData();
  const dashboardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Handle Android Home Screen Widget & Long-Press App Shortcuts (Add Expense / Quick ₹20)
    const handleShortcutAction = (urlStr: string) => {
      try {
        const url = new URL(urlStr);
        const action = url.searchParams.get('action');
        const amount = url.searchParams.get('amount');
        if (action === 'add' || action === 'quick' || action === 'scan' || action === 'pay') {
          setTimeout(() => {
            window.dispatchEvent(new CustomEvent('lumina_open_add_expense', { detail: { amount } }));
          }, 250);
        }
      } catch {}
    };

    if (typeof window !== 'undefined') {
      handleShortcutAction(window.location.href);

      // Automated cold-start vault recovery (restores data if IndexedDB was wiped)
      restoreFromAutoFilesystemSnapshotIfEmpty().then((res) => {
        if (res.restored) {
          toast.success(`Restored ${res.txCount} transactions from secure backup`);
          refresh();
        }
      });

      // Automatic spare change micro-savings into Secret Vault (once daily after real expenses exist)
      autoDeductStealth().then((res: any) => {
        if (res && (res.status === 'deducted' || (res.cleaned && res.cleaned > 0))) {
          refresh();
        }
      }).catch(() => {});
    }

    const handleVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        saveAutoFilesystemSnapshot().catch(() => {});
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    const sub = CapApp.addListener('appUrlOpen', (data) => {
      if (data?.url) {
        handleShortcutAction(data.url);
      }
    });

    return () => {
      sub.then(s => s.remove()).catch(() => {});
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
    };
  }, []);



  const hasAnimatedDashboardRef = useRef(false);

  useGSAP(() => {
    if (loading || hasAnimatedDashboardRef.current || !dashboardRef.current) return;
    hasAnimatedDashboardRef.current = true;

    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

      if (dashboardRef.current?.querySelector('.gsap-header')) {
        tl.fromTo(
          '.gsap-header',
          { opacity: 0, y: -10 },
          { opacity: 1, y: 0, duration: 0.35, clearProps: 'transform,opacity' },
          0
        );
      }

      if (dashboardRef.current?.querySelector('.gsap-budget-card')) {
        tl.fromTo(
          '.gsap-budget-card',
          { opacity: 0, y: 18, scale: 0.975 },
          { opacity: 1, y: 0, scale: 1, duration: 0.48, clearProps: 'transform,opacity' },
          0.06
        );
      }

      if (dashboardRef.current?.querySelector('.gsap-today-card')) {
        tl.fromTo(
          '.gsap-today-card',
          { opacity: 0, y: 14 },
          { opacity: 1, y: 0, duration: 0.38, clearProps: 'transform,opacity' },
          0.14
        );
      }

      if (dashboardRef.current?.querySelector('.gsap-metric-card')) {
        tl.fromTo(
          '.gsap-metric-card',
          { opacity: 0, y: 16, scale: 0.96 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            stagger: 0.055,
            duration: 0.42,
            ease: 'back.out(1.25)',
            clearProps: 'transform,opacity',
          },
          0.18
        );
      }

      if (dashboardRef.current?.querySelector('.gsap-section')) {
        tl.fromTo(
          '.gsap-section',
          { opacity: 0, y: 16 },
          {
            opacity: 1,
            y: 0,
            stagger: 0.065,
            duration: 0.4,
            ease: 'power2.out',
            clearProps: 'transform,opacity',
          },
          0.24
        );
      }

      if (dashboardRef.current?.querySelector('.gsap-bar')) {
        tl.fromTo(
          '.gsap-bar',
          { scaleX: 0 },
          {
            scaleX: 1,
            transformOrigin: 'left center',
            duration: 0.65,
            stagger: 0.06,
            clearProps: 'transform',
          },
          0.32
        );
      }
    });

    return () => mm.revert();
  }, { scope: dashboardRef, dependencies: [loading] });

  // SMS auto-sync: syncs on open, every 15 min, and on foreground resume
  const handleSMSSyncComplete = useCallback((_count: number) => {
    refresh(); // refresh dashboard data (useSMSSync already displays the customized money/expense toast)
  }, [refresh]);
  const { enableSMSPermission } = useSMSSync(handleSMSSyncComplete);

  const totalSpent = summary?.total_this_month || 0;
  const vaultBufferCycle = summary?.vault_cycle_saved || 0;
  const realSpentCycle = summary?.raw_expenses_this_month ?? Math.max(0, totalSpent - vaultBufferCycle);
  const todayVaultBuffer = summary?.today_vault_saved || 0;
  const totalSaved = summary?.total_saved_this_month || 0;
  const totalSubscriptions = summary?.total_subscriptions_this_month || 0;
  const budget = user?.monthly_budget || 0;
  const remaining = summary?.remaining_monthly ?? Math.round((budget - totalSpent - totalSubscriptions) * 100) / 100;
  const progressPercent = budget > 0 ? Math.min(((totalSpent + totalSubscriptions) / budget) * 100, 100) : 0;
  
  const lastPrefRemainingRef = useRef<string | null>(null);
  const lastPrefStreakRef = useRef<string | null>(null);
  const lastSubNotifSigRef = useRef<string>('');
  const lastCalSigRef = useRef<string>('');

  useEffect(() => {
    if (remaining !== undefined) {
      const val = remaining.toString();
      if (lastPrefRemainingRef.current !== val) {
        lastPrefRemainingRef.current = val;
        Preferences.set({ key: 'remaining_budget', value: val }).catch(console.error);
      }
    }
  }, [remaining]);

  useEffect(() => {
    if (summary?.current_streak !== undefined) {
      const val = String(summary.current_streak);
      if (lastPrefStreakRef.current !== val) {
        lastPrefStreakRef.current = val;
        Preferences.set({ key: 'current_streak', value: val }).catch(console.error);
      }
    }
  }, [summary?.current_streak]);

  useEffect(() => {
    if (subscriptions && subscriptions.length > 0) {
      const subSig = subscriptions.map((s: any) => `${s.id || s.merchant}:${s.amount}:${s.billing_day}`).join('|');
      if (lastSubNotifSigRef.current !== subSig) {
        lastSubNotifSigRef.current = subSig;
        scheduleSubscriptionReminders(subscriptions, formatCurrency);
      }
    }
  }, [subscriptions]);
  
  const fallbackCycle = useMemo(() => getBudgetCycle(user || undefined), [user]);
  const cycleDays = summary?.cycle_days ?? fallbackCycle.days;
  const remainingDays = summary?.remaining_days ?? fallbackCycle.remainingDays;
  const dailyAllowed = budget > 0
    ? (summary?.daily_allowance ?? Math.round((Math.max(0, remaining) / remainingDays) * 100) / 100)
    : 0;
  
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [isSubModalOpen, setIsSubModalOpen] = useState(false);
  const [isBudgetExpanded, setIsBudgetExpanded] = useState(false);
  const [showReviewBanner, setShowReviewBanner] = useState(true);
  const [detectedSubs, setDetectedSubs] = useState<DetectedSubscription[]>([]);
  const [calendarTxns, setCalendarTxns] = useState<any[]>([]);

  useEffect(() => {
    if (loading) return;
    const calSig = `${summary?.transaction_count ?? 0}:${summary?.total_this_month ?? 0}:${(subscriptions || []).map((s: any) => s.id || s.merchant).join(',')}`;
    if (lastCalSigRef.current === calSig) return;
    lastCalSigRef.current = calSig;

    let cancelled = false;
    getTransactions().then(txns => {
      if (cancelled) return;
      const list = txns || [];
      setCalendarTxns(list);
      const detected = detectRecurringSubscriptions(list, subscriptions || []);
      setDetectedSubs(detected);
    }).catch(console.error);
    return () => {
      cancelled = true;
    };
  }, [loading, subscriptions, summary?.transaction_count, summary?.total_this_month]);

  const handleAcceptDetectedSubscription = async (sub: DetectedSubscription) => {
    try {
      await createSubscription({
        merchant: sub.merchant,
        amount: sub.amount,
        billing_day: sub.billing_day,
      });
      soundFX.playSuccess();
      toast.success(`Added ${sub.merchant} to subscriptions`);
      setDetectedSubs(prev => prev.filter(s => s.merchant !== sub.merchant));
      refresh();
    } catch {
      toast.error('Failed to add subscription');
    }
  };

  const handleDismissDetectedSubscription = (merchant: string) => {
    dismissSubscription(merchant);
    setDetectedSubs(prev => prev.filter(s => s.merchant !== merchant));
    toast('Suggestion dismissed');
  };
  const [alerts, setAlerts] = useState<any[]>([]);
  const [goals, setGoals] = useState<any[]>([]);
  const [unlockedBadge, setUnlockedBadge] = useState<string | null>(null);
  const [isPersonaPickerOpen, setIsPersonaPickerOpen] = useState(false);
  const [personaLoading, setPersonaLoading] = useState(false);
  const [isHeaderMenuOpen, setIsHeaderMenuOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isSMSDisclosureOpen, setIsSMSDisclosureOpen] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      import('@capacitor/core').then(({ Capacitor }) => {
        if (Capacitor.isNativePlatform()) {
          const disclosureSeen = localStorage.getItem('lumina_sms_disclosure_seen');
          if (!disclosureSeen) {
            setIsSMSDisclosureOpen(true);
          }
        }
      });
    }
  }, []);

  const handleAcceptSMS = async () => {
    localStorage.setItem('lumina_sms_disclosure_seen', 'true');
    setIsSMSDisclosureOpen(false);
    const granted = await enableSMSPermission();
    if (granted) {
      soundFX.playSuccess();
      toast.success('Auto-tracking from UPI payments and bank alerts enabled');
    }
  };

  const handleEnableNotifications = async () => {
    localStorage.setItem('lumina_sms_disclosure_seen', 'true');
    setIsSMSDisclosureOpen(false);
    await openNotificationAccessSettings();
  };

  const handleDeclineSMS = () => {
    localStorage.setItem('lumina_sms_disclosure_seen', 'true');
    setIsSMSDisclosureOpen(false);
  };

  // Handle modal dismissal when Android back button / gesture is pressed
  useEffect(() => {
    const handleBack = (e: Event) => {
      if (isSMSDisclosureOpen) { e.preventDefault(); setIsSMSDisclosureOpen(false); return; }
      if (isSettingsOpen) { e.preventDefault(); setIsSettingsOpen(false); return; }
      if (isSaveModalOpen) { e.preventDefault(); setIsSaveModalOpen(false); return; }
      if (isSubModalOpen) { e.preventDefault(); setIsSubModalOpen(false); return; }
      if (isHeaderMenuOpen) { e.preventDefault(); setIsHeaderMenuOpen(false); return; }
      if (unlockedBadge) { e.preventDefault(); setUnlockedBadge(null); return; }
    };

    window.addEventListener('lumina_modal_back_pressed', handleBack);
    return () => window.removeEventListener('lumina_modal_back_pressed', handleBack);
  }, [isSMSDisclosureOpen, isSettingsOpen, isSaveModalOpen, isSubModalOpen, isHeaderMenuOpen, unlockedBadge]);

  // Month Wrap automatically appears 2 days before the month ends (and up to the 2nd of next month)
  const wrapWindowInfo = useMemo(() => {
    const today = new Date();
    const day = today.getDate();
    const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
    const daysRemaining = daysInMonth - day;
    // Exactly 2 days before the month ends through the 2nd of the next month
    const isAvailable = daysRemaining <= 2 || day <= 2;
    let targetDate = today;
    if (day <= 2) {
      targetDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    }
    const monthName = targetDate.toLocaleString('default', { month: 'long' });
    return { isAvailable, monthName, daysRemaining };
  }, []);

  const handlePersonaChange = async (persona: string) => {
    setPersonaLoading(true);
    try {
      await updateUserProfile({ user_persona: persona });
      toast.success(`Profile set to ${PERSONA_CONFIGS[persona]?.label || persona}!`);
      setIsPersonaPickerOpen(false);
      refreshUser();
    } catch (e) {
      toast.error('Failed to update profile');
    } finally {
      setPersonaLoading(false);
    }
  };

  useEffect(() => {
    const onboarded = typeof window !== 'undefined' && localStorage.getItem('kora_onboarding_done') === 'true';
    if (!onboarded && user && (!user.user_persona || !user.monthly_budget)) {
      import('@/lib/utils').then(m => m.appNavigate('/onboarding'));
    }
  }, [user]);

  useEffect(() => {
    if (user?.unlocked_badges) {
      try {
        const parsedBadges = JSON.parse(user.unlocked_badges);
        
        // Simple check: if local storage doesn't have it, it's new for this session
        const stored = localStorage.getItem('seen_badges');
        const seenBadges = stored ? JSON.parse(stored) : [];
        
        const newBadge = parsedBadges.find((b: string) => !seenBadges.includes(b));
        if (newBadge) {
          setUnlockedBadge(newBadge);
          seenBadges.push(newBadge);
          localStorage.setItem('seen_badges', JSON.stringify(seenBadges));
        }
      } catch (e) {}
    }
  }, [user?.unlocked_badges]);

  // Defer non-critical API calls briefly so hero section renders first
  useEffect(() => {
    const userId = user?.id;
    if (!userId) return;
    const timer = setTimeout(() => {
      getAlerts().then(setAlerts).catch(console.error);
      getGoals().then(setGoals).catch(console.error);
    }, 200);
    return () => clearTimeout(timer);
  }, [user?.id]);
  const handleViewExpenses = useCallback(() => appNavigate('/transactions'), []);
  const handleOpenSubModal = useCallback(() => setIsSubModalOpen(true), []);

  const handleDeleteSubscription = useCallback(async (id: string) => {
    try {
      await deleteSubscription(id);
      toast.success('Subscription removed');
      refresh();
    } catch (error) {
      toast.error('Failed to remove subscription');
    }
  }, [refresh]);

  // Stealth Savings feature removed per user request


  const getBadgeConfig = (badge: string) => {
    switch (badge) {
      case 'First Steps':
        return { 
          icon: <Rocket className="w-3.5 h-3.5 mr-1.5" />, 
          classes: 'bg-sky-500/20 text-sky-400 border border-sky-500/30 shadow-[0_0_12px_rgba(14,165,233,0.4)]',
          description: "Awarded for recording your very first transaction!"
        };
      case 'Super Saver':
        return { 
          icon: <Trophy className="w-3.5 h-3.5 mr-1.5 text-yellow-400" />, 
          classes: 'bg-[#10b981]/20 text-[#10b981] border border-[#10b981]/30 shadow-[0_0_12px_rgba(16,185,129,0.4)]',
          description: "Awarded for saving more than 20% of your monthly budget in your Savings."
        };
      case 'On Track':
        return { 
          icon: <TrendingUp className="w-3.5 h-3.5 mr-1.5" />, 
          classes: 'bg-purple-500/20 text-purple-400 border border-purple-500/30 shadow-[0_0_12px_rgba(168,85,247,0.4)]',
          description: "Awarded when your projected spending for the month is below your total budget."
        };
      default:
        return { 
          icon: <Award className="w-3.5 h-3.5 mr-1.5" />, 
          classes: 'bg-orange-500/20 text-orange-400 border border-orange-500/30 shadow-[0_0_12px_rgba(249,115,22,0.4)]',
          description: "A special milestone achieved!"
        };
    }
  };

  const showInfoToast = (title: string, message: string, icon: React.ReactNode) => {
    toast.custom((t) => (
      <div className={`${t.visible ? 'animate-enter' : 'animate-leave'} max-w-md w-full bg-[#111114] border border-white/15 shadow-xl rounded-2xl p-4 pointer-events-auto flex items-start space-x-3.5`}>
        <div className="flex-shrink-0 mt-0.5">
          {icon}
        </div>
        <div className="flex-1">
          <p className="text-sm font-semibold text-white mb-0.5">{title}</p>
          <p className="text-xs text-slate-400 leading-relaxed">{message}</p>
        </div>
      </div>
    ), { duration: 4000, id: 'info-toast' });
  };

  return (
    <ErrorBoundary>
      <AuthGuard>
        {isSaveModalOpen && (
          <SaveMoneyModal 
            isOpen={isSaveModalOpen} 
            onClose={() => setIsSaveModalOpen(false)} 
            onSuccess={refresh} 
          />
        )}
        {isSubModalOpen && (
          <SubscriptionModal 
            isOpen={isSubModalOpen}
            onClose={() => setIsSubModalOpen(false)}
            onSuccess={refresh}
          />
        )}
        <RolloverModal onSuccess={refresh} />
        {!!unlockedBadge && (
          <AchievementModal isOpen={!!unlockedBadge} onClose={() => setUnlockedBadge(null)} badgeId={unlockedBadge || ''} />
        )}
        
        {/* Persona Picker Modal */}
        <AnimatePresence>
          {isPersonaPickerOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 bg-black/70 z-[100]"
                onClick={() => setIsPersonaPickerOpen(false)}
              />
              <motion.div
                initial={{ y: '100%', opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: '100%', opacity: 0 }}
                transition={{ type: 'spring', damping: 25, stiffness: 300 }}
                className="fixed bottom-0 left-0 right-0 z-[100] px-4 pb-8"
                style={{ paddingBottom: 'calc(2rem + env(safe-area-inset-bottom))' }}
              >
                <div className="mx-auto max-w-md bg-[#111114] rounded-3xl border border-white/[0.08] p-6 shadow-2xl">
                  <div className="flex justify-between items-center mb-5">
                    <div>
                      <h3 className="text-lg font-display font-bold text-white">Choose Profile</h3>
                      <p className="text-xs text-slate-400 mt-0.5">Pick what fits you best</p>
                    </div>
                    <button onClick={() => setIsPersonaPickerOpen(false)} className="p-2 bg-white/[0.06] rounded-full">
                      <X className="w-4 h-4 text-slate-300" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {Object.entries(PERSONA_CONFIGS).map(([key, config]) => (
                      <button
                        key={key}
                        disabled={personaLoading}
                        onClick={() => handlePersonaChange(key)}
                        className={`p-4 rounded-2xl border text-left transition-colors active:scale-95 ${
                          user?.user_persona === key
                            ? 'bg-white/12 border-white/30'
                            : 'bg-[#18181C] border-white/[0.06] hover:border-white/15'
                        }`}
                      >
                        <span className="text-2xl block mb-2">{config.icon}</span>
                        <p className="text-sm font-semibold text-white">{config.label}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">₹{config.budgetRange[0].toLocaleString()} - ₹{config.budgetRange[1].toLocaleString()}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
        
        <div ref={dashboardRef} className="min-h-screen bg-[#000000] pb-24 overflow-x-hidden">
          {/* Header with Budget Tracker */}
          <header className="px-4 sm:px-6 pb-4 pt-12 safe-pt relative">
            <div className="gsap-header flex flex-col items-center gap-1.5 mb-5">
              <LuminaLogo size={24} showText={true} />
              <button
                onClick={() => setIsPersonaPickerOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#111114] border border-white/[0.08] hover:border-white/15 transition-colors text-[11px] font-medium text-slate-300"
              >
                <span>{user?.user_persona ? (PERSONA_CONFIGS[user.user_persona]?.icon || '👤') : '👤'}</span>
                <span>{user?.user_persona ? (PERSONA_CONFIGS[user.user_persona]?.label || 'Profile') : 'Choose Profile'}</span>
              </button>
            </div>
            
            {/* Main Header Action Row */}
            <div className="flex justify-between items-center mb-5 relative z-20 gap-2">
              {/* Left: User Profile + Name + Streak Badge */}
              <div className="flex items-center space-x-2.5 min-w-0">
                <button 
                  onClick={() => { appNavigate('/account/'); }}
                  className="w-10 h-10 rounded-full border-2 border-[#C8DACD] bg-[#243E32] shrink-0 overflow-hidden relative group cursor-pointer"
                >
                  {user?.avatar_url ? (
                    <img src={user.avatar_url} alt="Profile" className="w-full h-full rounded-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-[#111114] rounded-full flex items-center justify-center">
                      <span className="text-sm font-bold text-zinc-200">
                        {user?.name?.charAt(0).toUpperCase()}
                      </span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center rounded-full transition-opacity">
                    <span className="text-[10px] text-white font-medium">Edit</span>
                  </div>
                </button>
                <div className="min-w-0">
                  <p className="text-[11px] text-[#4F6B5D] leading-tight truncate font-medium">Hi,</p>
                  <div className="flex items-center gap-1.5">
                    <p className="font-bold text-[#1D3529] text-sm leading-tight truncate">{user?.name?.split(' ')[0]}</p>
                    {summary && summary.current_streak > 0 && (
                      <span 
                        onClick={() => showInfoToast("Streak", `You tracked spending ${summary.current_streak} day(s) in a row.`, <Flame className="w-4 h-4 text-orange-400" />)}
                        className="inline-flex items-center gap-0.5 bg-orange-500/12 px-1.5 py-0.5 rounded-full text-[10px] font-semibold text-orange-400 cursor-pointer shrink-0"
                      >
                        <Flame className="w-2.5 h-2.5 text-orange-400" />
                        {summary.current_streak}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              
              {/* Right: Action Icons */}
              <div className="flex items-center space-x-1.5 shrink-0">
                <button
                  onClick={() => setIsSettingsOpen(true)}
                  className="p-2 bg-[#111114] border border-white/[0.08] text-slate-300 rounded-xl hover:text-white transition-colors active:scale-95 cursor-pointer flex items-center justify-center"
                  title="Settings"
                >
                  <Settings className="w-4 h-4" />
                </button>

                <div className="relative">
                  <button 
                    onClick={() => setIsHeaderMenuOpen(!isHeaderMenuOpen)}
                    className="p-2 bg-[#111114] border border-white/[0.08] text-slate-300 rounded-xl hover:text-white transition-colors active:scale-95 cursor-pointer flex items-center justify-center"
                    title="Menu"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>

                  <AnimatePresence>
                    {isHeaderMenuOpen && (
                      <>
                        <div 
                          className="fixed inset-0 z-30" 
                          onClick={() => setIsHeaderMenuOpen(false)} 
                        />
                        <motion.div
                          initial={{ opacity: 0, scale: 0.95, y: -10 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.95, y: -10 }}
                          transition={{ duration: 0.15 }}
                          className="absolute right-0 top-11 z-40 w-44 rounded-2xl bg-[#111114] border border-white/[0.1] shadow-xl p-1.5 space-y-1 text-xs text-white"
                        >
                          <button
                            onClick={() => {
                              setIsHeaderMenuOpen(false);
                              setIsSettingsOpen(true);
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-white/[0.06] transition-colors text-left"
                          >
                            <Settings className="w-3.5 h-3.5 text-slate-300" />
                            <span>Settings & Backup</span>
                          </button>

                          <div className="h-px bg-white/[0.08] my-1" />

                          <button
                            onClick={() => {
                              setIsHeaderMenuOpen(false);
                              logout();
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-rose-500/15 text-rose-400 transition-colors text-left"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            <span>Sign Out</span>
                          </button>
                        </motion.div>
                      </>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>

            {/* Pending Payment Verification Banner */}
            <PendingPaymentBanner onReconciled={refresh} />

            {/* Monthly Summary / Streak Spotlight */}
            <HeroSpotlightBanner
              summary={summary}
              isLastWeekOfMonth={wrapWindowInfo.isAvailable}
              monthName={wrapWindowInfo.monthName}
              onBadgeClick={showInfoToast}
              getBadgeConfig={getBadgeConfig}
            />

            {/* Main Budget Card (Interactive + Subtle Accents) */}
            <div
              onClick={() => setIsBudgetExpanded(prev => !prev)}
              className="gsap-budget-card bg-[#111114] p-5 rounded-2xl border border-white/[0.08] hover:border-indigo-400/25 transition-colors cursor-pointer select-none"
            >
              <div className="flex justify-between items-end mb-3">
                <div>
                  <p className="text-xs text-slate-400 mb-1 flex items-center gap-1.5">
                    <span>
                      {user?.budget_days && Number(user.budget_days) > 0
                        ? `Spent (${cycleDays} ${cycleDays === 1 ? 'day' : 'days'})`
                        : 'Spent this month'}
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-200 ${isBudgetExpanded ? 'rotate-180' : ''}`}
                    />
                  </p>
                  <div className="flex items-baseline space-x-1.5">
                    <span className="text-2xl font-display font-bold text-white tabular-nums">
                      <AnimatedCounter value={totalSpent + totalSubscriptions} />
                    </span>
                    <span className="text-xs text-slate-400">/ {formatCurrency(budget)}</span>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-400 mb-1">Left to spend</p>
                  <p
                    className={`text-base font-display font-bold tabular-nums ${
                      remaining < 0
                        ? 'text-rose-400'
                        : budget > 0 && remaining < budget * 0.2
                          ? 'text-amber-300'
                          : 'text-sky-300'
                    }`}
                  >
                    <AnimatedCounter value={remaining} />
                  </p>
                </div>
              </div>
              
              <div className="h-2 bg-[#000000] rounded-full overflow-hidden flex">
                <motion.div 
                  className="h-full bg-indigo-400"
                  initial={{ width: 0 }}
                  animate={{ width: `${budget > 0 ? (totalSpent / Math.max(budget, totalSpent + totalSubscriptions)) * 100 : 0}%` }}
                  transition={{ duration: 0.8, ease: 'easeOut' }}
                />
                <motion.div 
                  className="h-full bg-amber-400/80"
                  initial={{ width: 0 }}
                  animate={{ width: `${budget > 0 ? (totalSubscriptions / Math.max(budget, totalSpent + totalSubscriptions)) * 100 : 0}%` }}
                  transition={{ duration: 0.8, delay: 0.15, ease: 'easeOut' }}
                />
              </div>
              
              {(totalSubscriptions > 0 || vaultBufferCycle > 0) && !isBudgetExpanded && (
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mt-3 text-[11px] text-slate-400">
                  <span>Real spent: <strong className="text-indigo-300">{formatCurrency(realSpentCycle)}</strong></span>
                  {vaultBufferCycle > 0 && (
                    <span title="Extra buffer added to encourage saving">
                      Vault buffer: <strong className="text-amber-300">+{formatCurrency(vaultBufferCycle)}</strong>
                    </span>
                  )}
                  {totalSubscriptions > 0 && (
                    <span>Bills: <strong className="text-amber-300">{formatCurrency(totalSubscriptions)}</strong></span>
                  )}
                </div>
              )}

              {vaultBufferCycle > 0 && !isBudgetExpanded && (
                <p className="mt-1.5 text-[10px] text-amber-300/80">
                  Includes +{formatCurrency(vaultBufferCycle)} Secret Vault buffer shown to help you spend less.
                </p>
              )}

              <AnimatePresence>
                {isBudgetExpanded && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <div className="grid grid-cols-3 gap-2 pt-3.5 mt-3.5 border-t border-white/[0.06]">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          soundFX.playCoin();
                          appNavigate('/transactions');
                        }}
                        className="p-2.5 rounded-xl bg-[#18181C] hover:bg-white/[0.07] border border-white/[0.05] text-left transition-colors cursor-pointer"
                      >
                        <p className="text-[10px] text-slate-400">Real Spent</p>
                        <p className="text-xs font-semibold text-indigo-300 tabular-nums mt-0.5">{formatCurrency(realSpentCycle)}</p>
                        {vaultBufferCycle > 0 && (
                          <p className="text-[9px] text-amber-300/90 tabular-nums mt-0.5">+{formatCurrency(vaultBufferCycle)} Vault</p>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          soundFX.playCoin();
                          setIsSubModalOpen(true);
                        }}
                        className="p-2.5 rounded-xl bg-[#18181C] hover:bg-white/[0.07] border border-white/[0.05] text-left transition-colors cursor-pointer"
                      >
                        <p className="text-[10px] text-slate-400">Bills</p>
                        <p className="text-xs font-semibold text-amber-300 tabular-nums mt-0.5">{formatCurrency(totalSubscriptions)}</p>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          soundFX.playCoin();
                          setIsSettingsOpen(true);
                        }}
                        className="p-2.5 rounded-xl bg-[#18181C] hover:bg-white/[0.07] border border-white/[0.05] text-left transition-colors cursor-pointer"
                      >
                        <p className="text-[10px] text-slate-400">Used • Edit</p>
                        <p className="text-xs font-semibold text-sky-300 tabular-nums mt-0.5">{Math.round(progressPercent)}%</p>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Today's Spending */}
            <div className="gsap-today-card">
              <TodaySpendingCard 
                spentToday={summary?.spent_today || 0}
                todayVaultBuffer={todayVaultBuffer}
                dailyAllowance={dailyAllowed}
                todayTxCount={summary?.today_tx_count || 0}
                onViewExpenses={handleViewExpenses}
              />
            </div>
          </header>

          <div className="px-4 sm:px-6 space-y-4 pb-24">
            <div className="gsap-section">
              <MiniCalendar
                subscriptions={subscriptions || []}
                transactions={calendarTxns}
                onAddSubscription={handleOpenSubModal}
                onDeleteSubscription={handleDeleteSubscription}
              />
            </div>
            <div className="gsap-section"><UpcomingBillsCard /></div>

            <AnimatePresence>
              {alerts.map((alert, i) => {
                let borderClass = 'border-blue-500/30 text-blue-300';
                if (alert.severity === 'danger') borderClass = 'border-rose-500/30 text-rose-300';
                else if (alert.severity === 'warning') borderClass = 'border-amber-500/30 text-amber-300';
                else if (alert.severity === 'reminder') borderClass = 'border-purple-500/30 text-purple-300';
                
                return (
                  <motion.div 
                    key={alert.id || i}
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className={`p-4 rounded-2xl bg-[#111114] border ${borderClass} relative overflow-hidden`}
                  >
                    <button 
                      onClick={() => setAlerts(alerts.filter(a => a.id !== alert.id))}
                      className="absolute top-2.5 right-2.5 p-1 text-slate-400 hover:text-white rounded-full"
                    >
                      <X className="w-4 h-4" />
                    </button>
                    <div className="flex gap-3 items-start pr-6">
                      <div className="mt-0.5">
                        {alert.severity === 'danger' || alert.severity === 'warning' ? <AlertTriangle className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
                      </div>
                      <div>
                        <h4 className="font-semibold text-sm text-white mb-0.5">{alert.title}</h4>
                        <p className="text-xs text-slate-300">{alert.message}</p>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>

            {loading ? (
              <div className="flex justify-center p-12">
                <Spinner className="w-8 h-8 text-primary" />
              </div>
            ) : (
              <>
                {summary && (
                  <div className="grid grid-cols-2 gap-3">
                    <MetricCard
                      className="gsap-metric-card"
                      title="Daily Average"
                      value={<AnimatedCounter value={summary.daily_average} />}
                      icon={<Activity className="w-4 h-4" />}
                      theme="red"
                      onClick={() => showInfoToast("Daily Average", "Average money you spend per day in this budget.", <Activity className="w-5 h-5 text-rose-400" />)}
                    />
                    <MetricCard
                      className="gsap-metric-card"
                      title="Top Category"
                      value={summary.top_category || 'None'}
                      icon={<Target className="w-4 h-4" />}
                      theme="purple"
                      onClick={() => showInfoToast("Top Category", "Where most of your money went in this budget.", <Target className="w-5 h-5 text-purple-400" />)}
                    />
                    <MetricCard
                      className="gsap-metric-card"
                      title="Spend / Day"
                      value={budget > 0 ? <AnimatedCounter value={dailyAllowed} /> : 'No Budget'}
                      subtitle={budget > 0 ? `${remainingDays} ${remainingDays === 1 ? 'day' : 'days'} left` : 'Tap to set budget'}
                      icon={<Wallet className="w-4 h-4" />}
                      theme={budget > 0 && dailyAllowed <= 0 ? 'red' : 'blue'}
                      onClick={() =>
                        budget > 0
                          ? showInfoToast(
                              "Spend Every Day",
                              `You can spend ${formatCurrency(dailyAllowed)} per day over the next ${remainingDays} day${remainingDays === 1 ? '' : 's'} out of your ${cycleDays}-day budget (${formatCurrency(Math.max(0, remaining))} left).`,
                              <Wallet className="w-5 h-5 text-sky-400" />
                            )
                          : setIsSettingsOpen(true)
                      }
                    />
                    <MetricCard
                      className="gsap-metric-card"
                      title="Secret Vault"
                      value={vaultBufferCycle > 0 ? `+${formatCurrency(vaultBufferCycle)}` : 'Active'}
                      subtitle="Extra buffer to curb spend"
                      icon={<Lock className="w-4 h-4" />}
                      theme="yellow"
                      onClick={() =>
                        showInfoToast(
                          "Secret Vault Buffer",
                          vaultBufferCycle > 0
                            ? `Secret Vault temporarily adds ${formatCurrency(vaultBufferCycle)} on top of your real spent (${formatCurrency(realSpentCycle)}) so your budget feels tighter and you spend less. None of your real transactions change.`
                            : "Secret Vault adds a small extra buffer on top of your displayed Spent total once you make normal daily purchases, nudging you to spend less. Your real transactions are never altered.",
                          <Lock className="w-5 h-5 text-amber-400" />
                        )
                      }
                    />
                  </div>
                )}

                {/* Detected Recurring Subscriptions (subscriptions themselves are shown as icons on the calendar) */}
                {detectedSubs.length > 0 && (
                  <div className="gsap-section space-y-2.5">
                    {detectedSubs.slice(0, 2).map((detected) => (
                      <div
                        key={detected.merchant}
                        className="p-4 rounded-2xl bg-[#111114] border border-white/[0.08] relative"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                              Monthly Bill Found
                            </span>
                            <p className="text-xs text-slate-200 mt-1">
                              Add <strong className="text-white">{detected.merchant}</strong> ({formatCurrency(detected.amount)}/mo) to calendar?
                            </p>
                          </div>
                          <button
                            onClick={() => handleDismissDetectedSubscription(detected.merchant)}
                            className="p-1 text-slate-400 hover:text-white rounded-lg"
                            title="Dismiss"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="flex gap-2 mt-3">
                          <button
                            onClick={() => handleAcceptDetectedSubscription(detected)}
                            className="btn-12 px-4 py-1.5 text-xs"
                          >
                            <span className="inline-flex items-center gap-1">
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add {formatCurrency(detected.amount)}/mo</span>
                            </span>
                          </button>
                          <button
                            onClick={() => handleDismissDetectedSubscription(detected.merchant)}
                            className="btn-12 px-4 py-1.5 text-xs border-white/40"
                          >
                            <span>Ignore</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Goals Widget */}
                {goals.length > 0 && (
                  <div className="gsap-section bg-[#111114] p-5 rounded-2xl border border-white/[0.07]">
                    <div className="flex justify-between items-center mb-4">
                      <h3 className="text-base font-display font-semibold text-white flex items-center">
                        <Target className="w-4 h-4 mr-2 text-yellow-400" />
                        Savings Goals
                      </h3>
                      <button 
                        onClick={() => appNavigate('/goals')} 
                        className="text-xs font-medium text-yellow-400 hover:text-yellow-300 flex items-center bg-transparent border-none cursor-pointer p-0"
                      >
                        View All <ArrowRight className="w-3 h-3 ml-1" />
                      </button>
                    </div>
                    
                    <div className="space-y-4">
                      {goals.slice(0, 2).map((goal: any) => {
                        const saved = goal.saved_amount ?? goal.current_amount ?? 0;
                        const progress = goal.target_amount > 0 ? Math.min((saved / goal.target_amount) * 100, 100) : 0;
                        return (
                          <div key={goal.id}>
                            <div className="flex justify-between items-end mb-1.5 text-sm">
                              <span className="font-medium flex items-center gap-2 text-slate-200">
                                <GoalIcon icon={goal.icon} className="w-4 h-4 text-yellow-400 shrink-0" />
                                <span>{goal.name}</span>
                              </span>
                              <span className="text-yellow-400 text-xs font-semibold">{progress.toFixed(0)}%</span>
                            </div>
                            <div className="h-2 bg-[#000000] rounded-full overflow-hidden">
                              <div 
                                className="gsap-bar h-full bg-yellow-400 rounded-full"
                                style={{ width: `${progress}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {categories && categories.length > 0 && (
                  <div className="gsap-section"><CategoryDonutChart data={categories} /></div>
                )}

                {trends && trends.length > 0 && (
                  <div className="gsap-section"><SpendingLineChart data={trends} /></div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Modals & Overlays */}
        {isSettingsOpen && (
          <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
        )}
        {isSMSDisclosureOpen && (
          <SMSDisclosureModal
            isOpen={isSMSDisclosureOpen}
            onAccept={handleAcceptSMS}
            onEnableNotifications={handleEnableNotifications}
            onDecline={handleDeclineSMS}
          />
        )}

        <BottomNav />
      </AuthGuard>
    </ErrorBoundary>
  );
}

