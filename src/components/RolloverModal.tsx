'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Trophy, PiggyBank, X, Rocket } from 'lucide-react';
import { Button } from './ui/Button';
import { apiFetch } from '@/lib/api';
import toast from 'react-hot-toast';
import { formatCurrency } from '@/lib/utils';

export function RolloverModal({ onSuccess }: { onSuccess: () => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const [amount, setAmount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    const checkRolloverStatus = async () => {
      try {
        const res = await apiFetch('/api/analytics/rollover-status');
        if (res.has_unprocessed_savings) {
          setAmount(res.amount);
          setIsOpen(true);
        }
      } catch (error) {
        console.error('Failed to check rollover status', error);
      } finally {
        setLoading(false);
      }
    };
    checkRolloverStatus();
  }, []);

  const handleAction = async (action: 'budget' | 'vault') => {
    setProcessing(true);
    try {
      await apiFetch('/api/analytics/rollover', {
        method: 'POST',
        body: JSON.stringify({ action })
      });
      toast.success(action === 'budget' ? 'Added to Budget!' : 'Locked in Vault!');
      setIsOpen(false);
      onSuccess();
    } catch (error) {
      toast.error('Failed to process rollover');
    } finally {
      setProcessing(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 ">
        <motion.div
          initial={{ opacity: 0, scale: 0.9, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: 20 }}
          className="bg-[#111114] w-full max-w-sm rounded-3xl overflow-hidden shadow-2xl border border-white/[0.08]"
        >
          <div className="p-7 text-center relative">
            <button 
              onClick={() => setIsOpen(false)}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white bg-white/[0.06] rounded-full transition-colors z-10"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-16 h-16 mx-auto bg-emerald-500/15 rounded-2xl flex items-center justify-center mb-4">
              <Trophy className="w-8 h-8 text-emerald-400" />
            </div>
            
            <h2 className="text-xl font-display font-bold text-white mb-2">Last Month&apos;s Secret Savings</h2>
            <p className="text-slate-400 mb-5 text-xs">
              Extra money saved quietly in the background last month.
            </p>
            
            <div className="text-3xl font-display font-bold text-emerald-400 mb-6 tabular-nums">
              {formatCurrency(amount)}
            </div>

            <div className="space-y-3">
              <button 
                onClick={() => handleAction('budget')} 
                className="btn-12 w-full py-3.5 px-5 text-xs"
                disabled={processing}
              >
                <span className="inline-flex items-center gap-2">
                  <Rocket className="w-4 h-4" />
                  <span>Add to This Month&apos;s Budget</span>
                </span>
              </button>
              
              <button 
                onClick={() => handleAction('vault')} 
                className="btn-12 w-full py-3.5 px-5 text-xs border-white/40"
                disabled={processing}
              >
                <span className="inline-flex items-center gap-2">
                  <PiggyBank className="w-4 h-4" />
                  <span>Keep Hidden in Vault</span>
                </span>
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
