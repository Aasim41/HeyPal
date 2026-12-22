'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Clock, CheckCircle2, XCircle, Zap, ShieldAlert } from 'lucide-react';
import { db } from '@/lib/db';
import { invalidateTransactionCache } from '@/lib/api';
import { soundFX } from '@/lib/soundFx';
import { formatCurrency } from '@/lib/utils';
import toast from 'react-hot-toast';

interface PendingPaymentInfo {
  id: string;
  merchant: string;
  amount: number;
  time: number;
}

export function PendingPaymentBanner({ onReconciled }: { onReconciled?: () => void }) {
  const [pending, setPending] = useState<PendingPaymentInfo | null>(null);

  const checkPending = useCallback(() => {
    try {
      const raw = localStorage.getItem('lumina_pending_payment');
      if (!raw) {
        setPending(null);
        return;
      }
      const parsed: PendingPaymentInfo = JSON.parse(raw);
      // Expire pending check after 30 minutes
      if (Date.now() - parsed.time > 30 * 60 * 1000) {
        localStorage.removeItem('lumina_pending_payment');
        setPending(null);
        return;
      }
      setPending(parsed);
    } catch {
      setPending(null);
    }
  }, []);

  useEffect(() => {
    checkPending();
    const handleFocus = () => checkPending();
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);
    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
    };
  }, [checkPending]);

  const handleConfirm = async () => {
    if (!pending) return;
    try {
      await db.transactions.update(pending.id, {
        status: 'confirmed'
      });
      invalidateTransactionCache();
      if (typeof window !== 'undefined') {
        localStorage.removeItem('lumina_transactions');
        localStorage.removeItem('lumina_summary');
        localStorage.removeItem('lumina_categories');
        localStorage.removeItem('lumina_trends');
        window.dispatchEvent(new Event('lumina_refresh_data'));
      }
      soundFX.playChaChing();
      localStorage.removeItem('lumina_pending_payment');
      setPending(null);
      toast.success(`Payment to ${pending.merchant} confirmed.`);
      onReconciled?.();
    } catch (e) {
      toast.error('Failed to confirm payment');
    }
  };

  const handleCancel = async () => {
    if (!pending) return;
    try {
      await db.transactions.delete(pending.id);
      invalidateTransactionCache();
      if (typeof window !== 'undefined') {
        localStorage.removeItem('lumina_transactions');
        localStorage.removeItem('lumina_summary');
        localStorage.removeItem('lumina_categories');
        localStorage.removeItem('lumina_trends');
        window.dispatchEvent(new Event('lumina_refresh_data'));
      }
      localStorage.removeItem('lumina_pending_payment');
      setPending(null);
      toast('Payment marked as cancelled / failed.');
      onReconciled?.();
    } catch (e) {
      toast.error('Failed to update payment');
    }
  };

  if (!pending) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: -20, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -20, scale: 0.96 }}
        className="mb-4 p-4 rounded-2xl bg-[#111114] border border-amber-500/35 relative z-20"
      >
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 flex items-center justify-center text-amber-400 shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-semibold text-white">
                Did you pay {formatCurrency(pending.amount)}?
              </h4>
              <p className="text-xs text-slate-400 mt-0.5">
                To {pending.merchant} via UPI
              </p>
            </div>
          </div>
        </div>

        {/* 1-Tap Action Buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleConfirm}
            className="btn-12 flex-1 py-2.5 px-3 text-xs"
          >
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Yes, Paid</span>
            </span>
          </button>

          <button
            onClick={handleCancel}
            className="btn-12 py-2.5 px-3 text-xs border-white/40"
          >
            <span className="inline-flex items-center gap-1.5">
              <XCircle className="w-3.5 h-3.5" />
              <span>Cancelled</span>
            </span>
          </button>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

