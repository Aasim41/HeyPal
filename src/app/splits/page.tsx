'use client';

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Users, Plus, Check, Trash2, X, Receipt, ArrowRight, User as UserIcon, Zap, MessageCircle, Copy, Share2, ArrowLeft } from 'lucide-react';
import { AuthGuard } from '@/components/AuthGuard';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { BottomNav } from '@/components/BottomNav';
import { getSplits, getBalances, createSplit, toggleSplitMemberPaid, settleSplitMember, deleteSplit } from '@/lib/api';
import { formatCurrency, formatLocalDate, appBack } from '@/lib/utils';
import { splitPaiseEqually, toPaise, fromPaise } from '@/lib/db';
import { soundFX } from '@/lib/soundFx';
import { useAuth } from '@/hooks/useAuth';
import { usePageEntrance } from '@/hooks/usePageEntrance';
import { useHorizontalSwipe } from '@/hooks/useHorizontalSwipe';
import confetti from 'canvas-confetti';
import toast from 'react-hot-toast';

export default function SplitsPage() {
  const pageRef = useRef<HTMLDivElement>(null);
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'balances' | 'activity'>('balances');
  const [tabDir, setTabDir] = useState<1 | -1>(1);
  const [splits, setSplits] = useState<any[]>([]);
  const [balances, setBalances] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const switchSplitsTab = (next: 'balances' | 'activity') => {
    if (next === activeTab) return;
    setTabDir(next === 'activity' ? 1 : -1);
    setActiveTab(next);
    soundFX.playTap();
  };

  const swipeHandlers = useHorizontalSwipe({
    onSwipeLeft: () => {
      if (activeTab === 'balances') switchSplitsTab('activity');
    },
    onSwipeRight: () => {
      if (activeTab === 'activity') switchSplitsTab('balances');
    },
  });

  usePageEntrance(pageRef, { enabled: !loading, replayKey: activeTab });
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form state
  const [title, setTitle] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [date, setDate] = useState(() => formatLocalDate(new Date()));
  const [payerName, setPayerName] = useState('You');
  const [members, setMembers] = useState([{ name: '', share_amount: '', percentage: '' }]);
  const [splitMode, setSplitMode] = useState<'amount' | 'percentage'>('amount');
  const [sourceTxId, setSourceTxId] = useState<string | null>(null);
  const [splitCategory, setSplitCategory] = useState<string>('Miscellaneous');
  
  const [settleModalOpen, setSettleModalOpen] = useState<any>(null);

  const fetchData = async () => {
    try {
      const [splitsData, balancesData] = await Promise.all([
        getSplits(),
        getBalances().catch(() => [])
      ]);
      setSplits(splitsData);
      setBalances(balancesData);
    } catch (e) {
      toast.error('Failed to load splits data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();

    // Prefill modal when navigating from an expense on /transactions
    if (typeof window !== 'undefined' && window.location.search) {
      const params = new URLSearchParams(window.location.search);
      const qAmount = params.get('amount');
      const qMerchant = params.get('merchant') || params.get('title');
      const qDate = params.get('date');
      const qTxId = params.get('txId');
      const qCategory = params.get('category');

      if (qAmount || qMerchant || qTxId) {
        const parsedAmt = parseFloat(qAmount || '');
        if (qMerchant) setTitle(qMerchant);
        if (qAmount && Number.isFinite(parsedAmt)) setTotalAmount(String(parsedAmt));
        if (qDate && /^\d{4}-\d{2}-\d{2}/.test(qDate)) setDate(qDate.slice(0, 10));
        if (qCategory) setSplitCategory(qCategory);
        if (qTxId) setSourceTxId(qTxId);

        const defaultFriendShare = Number.isFinite(parsedAmt) && parsedAmt > 0
          ? (splitPaiseEqually(parsedAmt, 2)[1] ?? 0).toFixed(2)
          : '';
        setMembers([{ name: '', share_amount: defaultFriendShare, percentage: '' }]);
        setIsModalOpen(true);
      }
    }
  }, []);

  const handleAddMember = () => setMembers([...members, { name: '', share_amount: '', percentage: '' }]);
  const handleRemoveMember = (index: number) => {
    const newMembers = [...members];
    newMembers.splice(index, 1);
    setMembers(newMembers);
  };

  const handleMemberChange = (index: number, field: string, value: string) => {
    const newMembers = [...members];
    newMembers[index] = { ...newMembers[index], [field]: value };
    if (splitMode === 'percentage' && field === 'percentage' && totalAmount) {
      const amt = parseFloat(totalAmount);
      const pct = parseFloat(value);
      newMembers[index].share_amount = (!isNaN(amt) && !isNaN(pct)) ? ((amt * pct) / 100).toFixed(2) : '';
    }
    setMembers(newMembers);
  };

  const splitEqually = () => {
    const amt = parseFloat(totalAmount);
    if (isNaN(amt) || amt <= 0 || members.length === 0) return;
    const payerLower = (payerName || 'You').trim().toLowerCase();
    const hasSelfRow = members.some(m => m.name.trim().toLowerCase() === payerLower);
    const peopleCount = hasSelfRow ? members.length : members.length + 1;
    const exactShares = splitPaiseEqually(amt, peopleCount);

    if (splitMode === 'amount') {
      setMembers(members.map((m, idx) => ({
        ...m,
        share_amount: (exactShares[hasSelfRow ? idx : idx + 1] ?? 0).toFixed(2),
      })));
    } else {
      const splitPct = (100 / peopleCount).toFixed(2);
      setMembers(members.map((m, idx) => ({
        ...m,
        percentage: splitPct,
        share_amount: (exactShares[hasSelfRow ? idx : idx + 1] ?? 0).toFixed(2),
      })));
    }
  };

  // Live computation of the user's own 1-person share
  const totalBillPaise = toPaise(parseFloat(totalAmount) || 0);
  const payerLowerLive = (payerName || 'You').trim().toLowerCase();
  const explicitSelf = members.find(m => m.name.trim().toLowerCase() === payerLowerLive);
  const friendsSharePaise = members.reduce((sum, m) => {
    if (m.name.trim().toLowerCase() === payerLowerLive) return sum;
    return sum + toPaise(parseFloat(m.share_amount) || 0);
  }, 0);
  const yourShareAmount = explicitSelf
    ? fromPaise(toPaise(parseFloat(explicitSelf.share_amount) || 0))
    : fromPaise(Math.max(0, totalBillPaise - friendsSharePaise));

  const closeSplitModal = () => {
    setIsModalOpen(false);
    setSourceTxId(null);
    setSplitCategory('Miscellaneous');
    if (typeof window !== 'undefined' && window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  };

  useEffect(() => {
    if (!isModalOpen && !settleModalOpen) return;
    const handleBack = (e: Event) => {
      e.preventDefault();
      if (settleModalOpen) { setSettleModalOpen(null); return; }
      if (isModalOpen) { closeSplitModal(); }
    };
    window.addEventListener('lumina_modal_back_pressed', handleBack);
    return () => window.removeEventListener('lumina_modal_back_pressed', handleBack);
  }, [isModalOpen, settleModalOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !totalAmount || members.length === 0) return;
    if (friendsSharePaise > totalBillPaise) {
      toast.error("Friends' shares cannot exceed the total bill amount");
      return;
    }

    setIsSubmitting(true);
    try {
      await createSplit({
        title,
        total_amount: parseFloat(totalAmount),
        date,
        category: splitCategory,
        payer_name: payerName || 'You',
        source_tx_id: sourceTxId || undefined,
        user_share: yourShareAmount,
        members: members.map(m => ({ name: m.name.trim(), share_amount: parseFloat(m.share_amount) || 0 })),
      });
      soundFX.playSuccess();
      toast.success(
        sourceTxId
          ? `Split saved! Only ${formatCurrency(yourShareAmount)} counts as your expense.`
          : 'Bill split created!'
      );
      setIsModalOpen(false);
      setTitle('');
      setTotalAmount('');
      setSourceTxId(null);
      setSplitCategory('Miscellaneous');
      setMembers([{ name: '', share_amount: '', percentage: '' }]);
      if (typeof window !== 'undefined' && window.location.search) {
        window.history.replaceState({}, '', window.location.pathname);
      }
      fetchData();
    } catch (e) {
      toast.error('Failed to create split');
    } finally {
      setIsSubmitting(false);
    }
  };

  const togglePaid = async (billId: string, memberId: string) => {
    try {
      const res = await toggleSplitMemberPaid(billId, memberId);
      soundFX.playChaChing();
      if (res?.is_paid === 'true') {
        confetti({
          particleCount: 35,
          spread: 55,
          origin: { y: 0.65 }
        });
        toast.success(
          res.ledgerAmount && res.ledgerAmount > 0
            ? `Paid! Added ${formatCurrency(res.ledgerAmount)} settlement to Money ledger.`
            : 'Marked as settled!',
          { icon: '🎉' }
        );
      } else {
        toast.success('Marked unpaid & removed settlement entry.');
      }
      fetchData();
    } catch (e) {
      toast.error('Failed to update status');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteSplit(id);
      toast.success('Deleted');
      fetchData();
    } catch (e) {
      toast.error('Failed to delete');
    }
  };

  // 1-Tap WhatsApp Request
  const handleShareWhatsApp = (memberName: string, amount: number, billTitle: string) => {
    const text = `Hey ${memberName}! Your share for "${billTitle}" is ₹${amount}. Let me know once settled! 😊`;
    const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    window.open(waUrl, '_blank');
  };

  return (
    <ErrorBoundary>
      <AuthGuard>
        <div ref={pageRef} className="min-h-screen bg-[#060D09] text-white pt-10 pb-24 safe-pt">
          {/* Top Bar */}
          <div className="gsap-header p-5 pb-2">
            <div className="flex justify-between items-center mb-5">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => appBack('/')}
                  className="p-2 rounded-xl bg-[#111114] border border-white/[0.08] text-white transition-colors active:scale-95 cursor-pointer"
                  title="Back"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div>
                  <h1 className="text-xl font-display font-bold flex items-center gap-2">
                    <span>Split Bills</span>
                  </h1>
                  <p className="text-xs text-slate-400">Share bills with friends</p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(true)}
                className="btn-12 px-3.5 py-2 text-xs"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Split</span>
                </span>
              </button>
            </div>

            {/* Segmented Tabs with Flowing Glider */}
            <div className="relative flex p-1 bg-[#111114] border border-white/[0.07] rounded-xl mb-5">
              <button
                type="button"
                onClick={() => switchSplitsTab('balances')}
                className={`relative z-10 flex-1 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  activeTab === 'balances' ? 'text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                {activeTab === 'balances' && (
                  <motion.div
                    layoutId="splits-tab-glider"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 bg-emerald-500 rounded-lg -z-10"
                  />
                )}
                Balances ({balances.length})
              </button>
              <button
                type="button"
                onClick={() => switchSplitsTab('activity')}
                className={`relative z-10 flex-1 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  activeTab === 'activity' ? 'text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                {activeTab === 'activity' && (
                  <motion.div
                    layoutId="splits-tab-glider"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 bg-emerald-500 rounded-lg -z-10"
                  />
                )}
                Recent Bills ({splits.length})
              </button>
            </div>
          </div>

          {/* Swipeable Content */}
          <div
            className="px-5 min-h-[52vh]"
            data-no-swipe="true"
            onTouchStart={swipeHandlers.onTouchStart}
            onTouchEnd={swipeHandlers.onTouchEnd}
          >
            {loading ? (
              <div className="text-center py-12 text-xs text-slate-400">Loading...</div>
            ) : (
              <AnimatePresence mode="wait" initial={false}>
                {activeTab === 'balances' ? (
                  <motion.div
                    key="balances"
                    initial={{ opacity: 0, x: tabDir * 24 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: tabDir * -24 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="space-y-3"
                  >
                {balances.length === 0 ? (
                  <div className="text-center py-12 bg-[#111114] border border-white/[0.07] rounded-2xl p-6">
                    <Users className="w-10 h-10 text-slate-500 mx-auto mb-3" />
                    <h3 className="font-semibold text-white text-base mb-1">All Settled</h3>
                    <p className="text-xs text-slate-400 max-w-xs mx-auto mb-4">
                      Nobody owes anything right now.
                    </p>
                    <button
                      onClick={() => setIsModalOpen(true)}
                      className="btn-12 px-5 py-2 text-xs"
                    >
                      <span>Split a Bill</span>
                    </button>
                  </div>
                ) : (
                  balances.map((b: any, idx: number) => {
                    const isOwed = b.balance > 0;
                    return (
                      <div
                        key={idx}
                        className="gsap-stagger bg-[#111114] border border-white/[0.07] p-4 rounded-2xl flex justify-between items-center"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-[#18181C] flex items-center justify-center font-bold text-sm text-emerald-400">
                            {b.name?.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <h4 className="font-semibold text-sm text-white">{b.name}</h4>
                            <p className="text-[11px] text-slate-400">
                              {isOwed ? 'Owes you' : 'You owe'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="text-right">
                            <span className={`text-sm font-bold tabular-nums ${isOwed ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {formatCurrency(Math.abs(b.balance))}
                            </span>
                          </div>
                          {isOwed && (
                            <button
                              type="button"
                              onClick={() => handleShareWhatsApp(b.name, Math.abs(b.balance), 'our split bills')}
                              className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/25 active:scale-95 transition-all cursor-pointer"
                              title="Send gentle WhatsApp reminder"
                              aria-label={`Remind ${b.name} on WhatsApp`}
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            onClick={() => setSettleModalOpen(b)}
                            className="btn-12 px-3.5 py-1.5 text-xs"
                          >
                            <span>Settle</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
                  </motion.div>
                ) : (
                  <motion.div
                    key="activity"
                    initial={{ opacity: 0, x: tabDir * 24 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: tabDir * -24 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="space-y-4"
                  >
                {splits.length === 0 ? (
                  <div className="text-center py-16 text-white/40 text-xs">No split bill activity yet.</div>
                ) : (
                  splits.map((split: any) => (
                    <div
                      key={split.id}
                      className="bg-white/5 border border-white/10 p-4 rounded-3xl space-y-3"
                    >
                      <div className="flex justify-between items-start">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400">
                            <Receipt className="w-5 h-5" />
                          </div>
                          <div>
                            <h3 className="font-bold text-base text-white">{split.title}</h3>
                            <p className="text-[11px] text-white/50">
                              {split.payer_name || 'You'} paid <span className="font-bold text-white">{formatCurrency(split.total_amount)}</span>
                              {split.user_share !== undefined && (
                                <span className="text-emerald-400"> • Your expense: {formatCurrency(split.user_share)}</span>
                              )}
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={() => handleDelete(split.id)}
                          className="p-1.5 text-white/40 hover:text-rose-400 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Members List with WhatsApp & QR Actions */}
                      <div className="space-y-2 pt-2 border-t border-white/10">
                        {split.members?.map((m: any) => {
                          const isPaid = m.is_paid === 'true';
                          return (
                            <div
                              key={m.id}
                              className="bg-black/30 border border-white/5 p-2.5 rounded-2xl flex items-center justify-between"
                            >
                              <div className="min-w-0 pr-2">
                                <p className={`text-xs font-bold ${isPaid ? 'line-through text-white/30' : 'text-white'}`}>
                                  {m.name}
                                </p>
                                <p className="text-[11px] font-mono text-emerald-400 font-bold">
                                  {formatCurrency(m.share_amount)}
                                </p>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {!isPaid && (
                                  <>
                                    {/* 1-Tap WhatsApp Request */}
                                    <button
                                      type="button"
                                      onClick={() => handleShareWhatsApp(m.name, m.share_amount, split.title)}
                                      className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/25 active:scale-95 transition-all cursor-pointer"
                                      title="Request on WhatsApp"
                                    >
                                      <MessageCircle className="w-3.5 h-3.5" />
                                    </button>

                                    {/* Copy Reminder Text */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (typeof navigator !== 'undefined' && navigator.clipboard) {
                                          navigator.clipboard.writeText(`Hey ${m.name}! Your share for "${split.title}" is ₹${m.share_amount}. Let me know once settled! 😊`);
                                          toast.success('Reminder copied!');
                                        }
                                      }}
                                      className="p-2 rounded-xl bg-white/10 border border-white/10 text-white/80 hover:bg-white/20 hover:text-white active:scale-95 transition-all cursor-pointer"
                                      title="Copy Reminder"
                                    >
                                      <Copy className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}

                                {/* Mark as Paid Button */}
                                <button
                                  type="button"
                                  onClick={() => togglePaid(split.id, m.id)}
                                  className={`px-2.5 py-1.5 rounded-xl text-[10px] font-bold transition-all ${
                                    isPaid
                                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                      : 'bg-white/10 text-white/80 hover:bg-emerald-500 hover:text-black'
                                  }`}
                                >
                                  {isPaid ? 'PAID ✓' : 'Mark Paid'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
                  </motion.div>
                )}
              </AnimatePresence>
            )}
          </div>
        </div>

        {/* New Split Bill Modal */}
        <AnimatePresence>
          {isModalOpen && (
            <div className="fixed inset-0 z-[1000] flex items-end sm:items-center justify-center p-0 sm:p-4">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={closeSplitModal}
                className="absolute inset-0 bg-black/80"
              />
              <motion.div
                initial={{ opacity: 0, y: 150 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 150 }}
                className="w-full sm:max-w-md bg-[#111114] border-t sm:border border-white/[0.08] p-6 rounded-t-3xl sm:rounded-3xl shadow-2xl relative z-10 max-h-[90vh] overflow-y-auto"
              >
                <div className="flex justify-between items-center mb-5 pb-3 border-b border-white/10">
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <Users className="w-5 h-5 text-emerald-400" />
                    <span>Create Bill Split</span>
                  </h2>
                  <button type="button" onClick={closeSplitModal} className="p-1.5 rounded-full bg-white/10 cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="text-[11px] font-bold text-white/60 uppercase tracking-wider mb-1 block">Description</label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={e => setTitle(e.target.value)}
                      placeholder="e.g. Dinner at Paradise, Flat Rent"
                      className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-white/60 uppercase tracking-wider mb-1 block">Total Amount (₹)</label>
                      <input
                        type="number"
                        step="any"
                        required
                        value={totalAmount}
                        onChange={e => setTotalAmount(e.target.value)}
                        placeholder="0.00"
                        className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:border-emerald-500 font-bold"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-white/60 uppercase tracking-wider mb-1 block">Date</label>
                      <input
                        type="date"
                        required
                        value={date}
                        onChange={e => setDate(e.target.value)}
                        className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  {/* Friends / Members */}
                  <div className="bg-white/5 p-4 rounded-2xl border border-white/10 space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-bold text-white uppercase tracking-wider">Split Between</span>
                      <button
                        type="button"
                        onClick={splitEqually}
                        className="text-[11px] text-emerald-400 font-bold hover:underline cursor-pointer"
                      >
                        Split Equally
                      </button>
                    </div>

                    <div className="space-y-2">
                      {members.map((member, i) => (
                        <div key={i} className="flex gap-2">
                          <input
                            type="text"
                            required
                            placeholder="Friend's Name"
                            value={member.name}
                            onChange={e => handleMemberChange(i, 'name', e.target.value)}
                            className="flex-1 bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                          />
                          <input
                            type="number"
                            step="any"
                            required
                            placeholder="₹0"
                            value={member.share_amount}
                            onChange={e => handleMemberChange(i, 'share_amount', e.target.value)}
                            className="w-24 bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs font-bold text-white focus:outline-none focus:border-emerald-500 text-right"
                          />
                          {members.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveMember(i)}
                              className="text-white/40 hover:text-rose-400 px-1"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={handleAddMember}
                      className="w-full py-2 border border-dashed border-white/20 rounded-xl text-xs font-bold text-white/60 hover:text-white transition-colors"
                    >
                      + Add Friend
                    </button>

                    {totalBillPaise > 0 && (
                      <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs">
                        <span className="text-white/60">
                          {sourceTxId ? 'Your share (replaces expense)' : 'Your share (1 person)'}
                        </span>
                        <span className={`font-bold tabular-nums ${friendsSharePaise > totalBillPaise ? 'text-rose-400' : 'text-emerald-400'}`}>
                          {formatCurrency(yourShareAmount)}
                        </span>
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-3.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm rounded-xl active:scale-95 transition-colors cursor-pointer"
                  >
                    {isSubmitting ? 'Saving...' : 'Save Split'}
                  </button>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Settle Up Overlay */}
        <AnimatePresence>
          {settleModalOpen && (
            <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setSettleModalOpen(null)}
                className="absolute inset-0 bg-black/80"
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="w-full max-w-sm bg-[#111114] p-6 rounded-2xl relative z-10 border border-white/[0.08] shadow-2xl text-center space-y-4"
              >
                <div className="w-14 h-14 mx-auto rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                  <ArrowRight className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="font-bold text-xl text-white">Settle Balance</h3>
                  <p className="font-black text-3xl text-emerald-400 mt-1">{formatCurrency(Math.abs(settleModalOpen.balance ?? settleModalOpen.net_balance ?? 0))}</p>
                  <p className="text-xs text-white/60 mt-0.5">
                    {(settleModalOpen.balance ?? settleModalOpen.net_balance) > 0 ? `${settleModalOpen.name} pays you` : `You pay ${settleModalOpen.name}`}
                  </p>
                </div>

                <div className="space-y-2 pt-2">
                  <button
                    onClick={async () => {
                      try {
                        await settleSplitMember(settleModalOpen.name);
                        soundFX.playChaChing();
                        confetti({
                          particleCount: 50,
                          spread: 70,
                          origin: { y: 0.6 }
                        });
                        toast.success(`Settled all dues with ${settleModalOpen.name}! 🎉`);
                        setSettleModalOpen(null);
                        fetchData();
                      } catch {
                        toast.error('Failed to update balance');
                      }
                    }}
                    className="w-full py-3.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs rounded-xl flex items-center justify-center gap-2 active:scale-95 cursor-pointer"
                  >
                    <Check className="w-4 h-4 stroke-[3]" />
                    <span>Mark Paid</span>
                  </button>
                  <button
                    onClick={() => setSettleModalOpen(null)}
                    className="w-full py-2.5 text-xs text-white/50 hover:text-white transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        <BottomNav />
      </AuthGuard>
    </ErrorBoundary>
  );
}
