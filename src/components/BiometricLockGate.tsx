'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Fingerprint, Lock } from 'lucide-react';
import { ensureKoraProfile } from '@/lib/koraStore';
import { subscribeDataUpdated } from '@/lib/dataEvents';
import { isBiometricPlatform, promptBiometricUnlock } from '@/lib/nativeBiometric';

const RELOCK_MS = 15_000;

/**
 * Protects private journal entries, chat memories, and expense history behind Android
 * BiometricPrompt when enabled in Account settings.
 * Quiet no-op on web or when lock is disabled.
 */
export function BiometricLockGate({ children }: { children: React.ReactNode }) {
  const [enabled, setEnabled] = useState(false);
  const [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const backgroundAtRef = useRef<number | null>(null);
  const promptedRef = useRef(false);

  const checkSetting = useCallback(async (initial = false) => {
    if (!isBiometricPlatform()) return;
    try {
      const p = await ensureKoraProfile();
      const on = Boolean(p.biometricLockEnabled);
      setEnabled(on);
      if (initial && on) {
        setLocked(true);
      } else if (!on) {
        setLocked(false);
      }
    } catch {}
  }, []);

  const triggerUnlock = useCallback(async () => {
    if (!isBiometricPlatform()) {
      setLocked(false);
      return;
    }
    setBusy(true);
    setErrorMsg('');
    const res = await promptBiometricUnlock(
      'Unlock HeyPal',
      'Verify to view your journal, chats, and finances'
    );
    setBusy(false);
    if (res.verified) {
      setLocked(false);
      promptedRef.current = false;
    } else {
      setErrorMsg(res.error || 'Could not verify. Tap below to try again.');
    }
  }, []);

  useEffect(() => {
    checkSetting(true);
    return subscribeDataUpdated(() => {
      checkSetting(false);
    });
  }, [checkSetting]);

  useEffect(() => {
    if (locked && enabled && !promptedRef.current) {
      promptedRef.current = true;
      triggerUnlock();
    }
  }, [locked, enabled, triggerUnlock]);

  useEffect(() => {
    if (!isBiometricPlatform()) return;
    const onVis = () => {
      if (document.hidden) {
        backgroundAtRef.current = Date.now();
      } else if (enabled && backgroundAtRef.current) {
        const away = Date.now() - backgroundAtRef.current;
        backgroundAtRef.current = null;
        if (away >= RELOCK_MS) {
          promptedRef.current = false;
          setLocked(true);
        }
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [enabled]);

  return (
    <>
      {children}
      {locked && enabled && (
        <div className="fixed inset-0 z-[999] bg-[#FAF6F1] flex flex-col items-center justify-center px-8 text-center">
          <div className="w-16 h-16 rounded-2xl bg-[#2A6B4F] text-[#FAF6F1] flex items-center justify-center mb-5">
            <Lock className="w-7 h-7" />
          </div>
          <h1 className="font-display font-bold text-2xl text-[#1A382B]">HeyPal is Locked</h1>
          <p className="text-xs text-[#5D7466] mt-1.5 max-w-[260px] leading-relaxed">
            Your journal, chat memories, and expense history are protected on this device.
          </p>

          {errorMsg && (
            <p className="mt-4 px-3 py-2 rounded-xl bg-[#FBEAE7] border border-[#E5C1BA] text-[11px] font-semibold text-[#9E3E2F]">
              {errorMsg}
            </p>
          )}

          <button
            type="button"
            onClick={triggerUnlock}
            disabled={busy}
            className="mt-6 px-6 py-3.5 rounded-2xl bg-[#2A6B4F] text-[#FAF6F1] text-sm font-bold flex items-center gap-2 active:scale-[0.98] disabled:opacity-60"
          >
            <Fingerprint className="w-5 h-5" />
            {busy ? 'Checking...' : 'Unlock with Fingerprint / PIN'}
          </button>
        </div>
      )}
    </>
  );
}
