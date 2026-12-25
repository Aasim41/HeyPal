'use client';

import React, { useEffect, useState } from 'react';
import { Sparkles, Check, X } from 'lucide-react';
import type { DBKoraProfile } from '@/lib/db';
import {
  applyBuddyFix,
  computeBuddyFix,
  dismissBuddyFix,
  type BuddyFixSuggestion,
} from '@/lib/buddyFixEngine';
import { appNavigate } from '@/lib/utils';
import toast from 'react-hot-toast';

interface BuddyFixCardProps {
  profile: DBKoraProfile;
  refreshToken?: number;
  onApplied: () => void;
}

/**
 * Proactive, one-tap action card where the buddy notices real patterns
 * (low sleep + heavy tasks, habit streak at risk, overspending, low mood streak)
 * and offers a single concrete fix. Zero guilt, easy dismiss.
 */
export function BuddyFixCard({ profile, refreshToken = 0, onApplied }: BuddyFixCardProps) {
  const [fix, setFix] = useState<BuddyFixSuggestion | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    computeBuddyFix(profile)
      .then((res) => {
        if (alive) setFix(res);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [profile, refreshToken]);

  if (!fix) return null;

  const handleAccept = async () => {
    if (fix.kind === 'mood_streak') {
      dismissBuddyFix(fix.id);
      setFix(null);
      appNavigate('/life/focus/');
      return;
    }
    setBusy(true);
    try {
      const msg = await applyBuddyFix(fix);
      toast.success(msg);
      setFix(null);
      onApplied();
    } catch {
      toast.error('Could not apply action');
    } finally {
      setBusy(false);
    }
  };

  const handleDismiss = () => {
    dismissBuddyFix(fix.id);
    setFix(null);
  };

  return (
    <section
      data-gsap="card"
      className="rounded-3xl border p-4 space-y-2.5"
      style={{ backgroundColor: fix.bg, borderColor: fix.border }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <span
            className="w-8 h-8 rounded-xl text-white flex items-center justify-center shrink-0 mt-0.5"
            style={{ backgroundColor: fix.color }}
          >
            <Sparkles className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wide" style={{ color: fix.color }}>
              {profile.companionName?.trim() || 'HeyPal'} noticed • {fix.title}
            </p>
            <p className="text-xs font-semibold text-[#2E1F18] mt-0.5 leading-snug">{fix.message}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss suggestion"
          className="p-1 rounded-full text-[#7A6150] hover:bg-black/5 shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex items-center gap-2 pl-10">
        <button
          type="button"
          onClick={handleAccept}
          disabled={busy}
          className="px-3.5 py-2 rounded-xl text-white text-[11px] font-bold flex items-center gap-1.5 active:scale-[0.97] disabled:opacity-60"
          style={{ backgroundColor: fix.color }}
        >
          <Check className="w-3.5 h-3.5" />
          {busy ? 'Applying...' : fix.ctaLabel}
        </button>
        {fix.secondaryLabel && fix.secondaryHref ? (
          <button
            type="button"
            onClick={() => {
              dismissBuddyFix(fix.id);
              setFix(null);
              appNavigate(fix.secondaryHref!);
            }}
            className="px-3 py-2 rounded-xl bg-white border text-[11px] font-bold active:scale-[0.97]"
            style={{ borderColor: fix.border, color: fix.color }}
          >
            {fix.secondaryLabel}
          </button>
        ) : (
          <button
            type="button"
            onClick={handleDismiss}
            className="px-3 py-2 rounded-xl text-[11px] font-semibold text-[#6F584A]"
          >
            Not now
          </button>
        )}
      </div>
    </section>
  );
}
