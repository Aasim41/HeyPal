'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { Shield, BellRing, CheckCircle2, Lock, ArrowRight } from 'lucide-react';
import { Button } from './ui/Button';

interface SMSDisclosureModalProps {
  isOpen: boolean;
  onAccept: () => void;
  onEnableNotifications?: () => void;
  onDecline: () => void;
}

export function SMSDisclosureModal({ isOpen, onAccept, onEnableNotifications, onDecline }: SMSDisclosureModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
      <motion.div
        initial={{ scale: 0.94, opacity: 0, y: 10 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.94, opacity: 0, y: 10 }}
        className="w-full max-w-sm bg-[#111114] border border-white/[0.08] rounded-3xl p-6 shadow-2xl text-white relative"
      >
        {/* Header Icon */}
        <div className="flex items-center justify-center mb-4">
          <div className="relative">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 flex items-center justify-center text-emerald-400">
              <BellRing className="w-7 h-7" />
            </div>
            <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#111114] border border-emerald-500/40 flex items-center justify-center text-emerald-400">
              <Shield className="w-3.5 h-3.5" />
            </div>
          </div>
        </div>

        {/* Title */}
        <div className="text-center mb-4">
          <h3 className="font-display font-bold text-lg text-white mb-1">
            Auto-Track UPI &amp; Bank Alerts
          </h3>
          <p className="text-xs text-slate-400">
            Auto-tracking from UPI payments and bank alerts on-device
          </p>
        </div>

        {/* Google Play Required Prominent Disclosure */}
        <div className="space-y-3 mb-5 bg-[#18181C] border border-white/[0.06] p-4 rounded-2xl text-xs text-slate-300 leading-relaxed">
          <p>
            To log expenses automatically (including small UPI payments under ₹500), Lumina reads push notifications strictly from PhonePe, GPay, Paytm, and banking apps, with optional bank SMS fallback.
          </p>

          <div className="space-y-2 pt-1">
            <div className="flex items-start gap-2 text-zinc-200">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-zinc-300" />
              <span><strong>Stays on your phone:</strong> All alerts are parsed locally and duplicates are merged automatically.</span>
            </div>
            <div className="flex items-start gap-2 text-slate-300">
              <Lock className="w-4 h-4 shrink-0 mt-0.5 text-sky-400" />
              <span><strong>Private:</strong> Personal chats and OTPs are ignored and <strong>never uploaded</strong> or shared.</span>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="space-y-2.5">
          {onEnableNotifications && (
            <button
              onClick={onEnableNotifications}
              className="btn-12 w-full py-3.5 px-4 text-xs"
            >
              <span className="inline-flex items-center gap-2">
                <span>Enable UPI &amp; Bank Notifications</span>
                <ArrowRight className="w-4 h-4" />
              </span>
            </button>
          )}

          <button
            onClick={onAccept}
            className="btn-12 w-full py-3 px-4 text-xs border-white/60"
          >
            <span className="inline-flex items-center gap-2">
              <span>{onEnableNotifications ? 'Allow Bank SMS Alerts Too' : 'Allow Auto-Tracking'}</span>
              <ArrowRight className="w-4 h-4" />
            </span>
          </button>

          <button
            onClick={onDecline}
            className="btn-12 w-full py-3 px-4 text-xs border-white/40"
          >
            <span>Enter Manually Instead</span>
          </button>
        </div>

        <p className="text-[10px] text-slate-500 text-center mt-3">
          You can turn this off anytime in Android Settings.
        </p>
      </motion.div>
    </div>
  );
}
