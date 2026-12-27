'use client';

import React, { useState } from 'react';
import { X, Heart, Coffee, Sparkles, Check, Trophy, Clock } from 'lucide-react';
import {
  getAffinityTier,
  getPatAvailability,
  getTodaySnackMeta,
  isCareTrioComplete,
  type BuddyCareState,
} from '@/lib/buddyCare';
import { KoraAvatar } from '@/components/KoraAvatar';
import { KoraBackdrop } from '@/components/KoraBackdrop';
import type { DBKoraProfile, KoraMoodState } from '@/lib/db';

interface BuddyCareSheetProps {
  profile: DBKoraProfile;
  mood: KoraMoodState;
  care: BuddyCareState;
  onClose: () => void;
  onPat: () => void;
  onGiveSnack: () => void;
  onShareWin: (text: string) => Promise<void>;
  onClaimBonus: () => void;
}

export const BuddyCareSheet = React.memo(function BuddyCareSheet({
  profile,
  mood,
  care,
  onClose,
  onPat,
  onGiveSnack,
  onShareWin,
  onClaimBonus,
}: BuddyCareSheetProps) {
  const [winText, setWinText] = useState('');
  const [savingWin, setSavingWin] = useState(false);

  const avail = getPatAvailability(care);
  const snack = getTodaySnackMeta();
  const bond = Math.min(100, Math.max(0, profile.bond || 10));
  const tier = getAffinityTier(bond);
  const trioDone = isCareTrioComplete(care);
  const buddyName = profile.companionName?.trim() || 'HeyPal';

  const handleWinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!winText.trim()) return;
    setSavingWin(true);
    try {
      await onShareWin(winText.trim());
      setWinText('');
    } finally {
      setSavingWin(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-[#3F2C21]/40 flex items-end justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[85vh] overflow-y-auto bg-white rounded-3xl border border-[#E5D8C9] p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display font-bold text-lg text-[#3F2C21]">{buddyName}&apos;s Daily Care</h2>
            <p className="text-[11px] text-[#7A6150]">{tier} • Bond {bond}%</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close buddy care"
            className="p-2 rounded-full bg-[#FAF6F1] text-[#7A543B]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <KoraBackdrop backdropId={profile.backdrop || 'none'} className="p-4 flex items-center gap-3.5 rounded-2xl">
          <KoraAvatar
            mood={mood}
            paletteId={profile.palette}
            auraId={profile.aura}
            accessoryId={profile.accessory}
            eyeStyle={profile.eyeStyle}
            cheekStyle={profile.cheekStyle}
            size={68}
            interactive={false}
          />
          <div className="flex-1 bg-white/90 rounded-2xl p-3 border border-[#E5D8C9] space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-bold text-[#5C4434]">
              <span>Pat Energy</span>
              <span>{avail.remaining}/{avail.max} left</span>
            </div>
            <div className="h-2 rounded-full bg-[#EAE0D5] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#2A6B4F] transition-all duration-300"
                style={{ width: `${avail.energyPct}%` }}
              />
            </div>
            {avail.cooldownLabel ? (
              <p className="text-[10px] text-[#8A6D57] flex items-center gap-1">
                <Clock className="w-3 h-3" /> Resting — refills in {avail.cooldownLabel}
              </p>
            ) : (
              <p className="text-[10px] text-[#4B6E5C]">
                3 mindful pats every 2 hours (no spam clicking).
              </p>
            )}
          </div>
        </KoraBackdrop>

        {/* Daily Care Trio */}
        <div className="space-y-2.5">
          <p className="text-[10px] font-bold uppercase tracking-wide text-[#8A6D57]">
            Daily Care Trio — finish all 3 for +40 XP
          </p>

          {/* 1. Mindful Pat */}
          <div className="p-3 rounded-2xl bg-[#FAF6F1] border border-[#E8D8C6] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${care.patTimestamps.length > 0 ? 'bg-[#2A6B4F] text-white' : 'bg-white text-[#B56338] border border-[#E8D8C6]'}`}>
                {care.patTimestamps.length > 0 ? <Check className="w-4 h-4" /> : <Heart className="w-4 h-4" />}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#3F2C21]">1. Give a Pat</p>
                <p className="text-[10px] text-[#7A6150]">
                  {avail.remaining > 0 ? `${avail.remaining} left right now` : `Refills in ${avail.cooldownLabel}`}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={avail.remaining === 0}
              onClick={onPat}
              className="px-3 py-1.5 rounded-xl bg-[#B56338] text-white text-[11px] font-bold disabled:opacity-40 shrink-0"
            >
              Pat
            </button>
          </div>

          {/* 2. Daily Craving / Treat */}
          <div className="p-3 rounded-2xl bg-[#FAF6F1] border border-[#E8D8C6] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${care.snackGiven ? 'bg-[#2A6B4F] text-white' : 'bg-white text-[#7A543B] border border-[#E8D8C6]'}`}>
                {care.snackGiven ? <Check className="w-4 h-4" /> : <Coffee className="w-4 h-4" />}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#3F2C21]">2. Daily Treat: {snack.label}</p>
                <p className="text-[10px] text-[#7A6150]">
                  {care.snackGiven ? 'Enjoyed today (+12 XP)' : 'Once per day boost (+12 XP • Bond +4)'}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={care.snackGiven}
              onClick={onGiveSnack}
              className="px-3 py-1.5 rounded-xl bg-[#6F4E37] text-white text-[11px] font-bold disabled:opacity-40 shrink-0"
            >
              {care.snackGiven ? 'Done' : 'Give'}
            </button>
          </div>

          {/* 3. Share 1 Small Win */}
          <div className="p-3 rounded-2xl bg-[#FAF6F1] border border-[#E8D8C6] space-y-2">
            <div className="flex items-center gap-2.5">
              <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${care.winShared ? 'bg-[#2A6B4F] text-white' : 'bg-white text-[#6B518A] border border-[#E8D8C6]'}`}>
                {care.winShared ? <Check className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
              </span>
              <div>
                <p className="text-xs font-bold text-[#3F2C21]">3. Tell {buddyName} 1 Small Win</p>
                <p className="text-[10px] text-[#7A6150]">
                  {care.winShared ? 'Saved to Journal today (+18 XP)' : 'Saves to Journal (+18 XP • Bond +6)'}
                </p>
              </div>
            </div>
            {!care.winShared && (
              <form onSubmit={handleWinSubmit} className="flex gap-1.5">
                <input
                  value={winText}
                  onChange={(e) => setWinText(e.target.value)}
                  placeholder="Something you finished or felt proud of..."
                  className="flex-1 min-w-0 rounded-xl bg-white border border-[#E5D8C9] px-3 py-2 text-xs outline-none"
                />
                <button
                  type="submit"
                  disabled={savingWin || !winText.trim()}
                  className="px-3 py-2 rounded-xl bg-[#6B518A] text-white text-[11px] font-bold disabled:opacity-40 shrink-0"
                >
                  Save
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Bonus Chest */}
        {trioDone && (
          <button
            type="button"
            disabled={care.bonusClaimed}
            onClick={onClaimBonus}
            className={`w-full py-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-2 ${
              care.bonusClaimed
                ? 'bg-[#E3F1EA] text-[#1D7A5F] border border-[#9ECDB6]'
                : 'bg-[#2A6B4F] text-white active:scale-[0.98]'
            }`}
          >
            <Trophy className="w-4 h-4" />
            {care.bonusClaimed ? 'Daily Care Bonus Claimed!' : 'Claim Daily Care Bonus (+40 XP)'}
          </button>
        )}
      </div>
    </div>
  );
});
