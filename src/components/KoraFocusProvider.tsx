'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Pause, Play, Timer } from 'lucide-react';
import { db, generateId, nowISO } from '@/lib/db';
import { awardXp, ensureKoraProfile } from '@/lib/koraStore';
import { appNavigate } from '@/lib/utils';
import toast from 'react-hot-toast';

const FOCUS_STORAGE_KEY = 'kora_focus_state';

interface StoredFocusState {
  durationMin: number;
  secondsLeft: number;
  running: boolean;
  endTimeMs: number | null;
  mode: 'focus' | 'break';
  subject: string;
}

interface FocusCtx {
  durationMin: number;
  secondsLeft: number;
  running: boolean;
  mode: 'focus' | 'break';
  subject: string;
  screenAwake: boolean;
  setSubject: (s: string) => void;
  setPreset: (mins: number, nextMode: 'focus' | 'break') => void;
  toggleRun: () => void;
  reset: () => void;
}

const KoraFocusContext = createContext<FocusCtx | null>(null);

export function useKoraFocus() {
  const ctx = useContext(KoraFocusContext);
  if (!ctx) throw new Error('useKoraFocus must be used inside KoraFocusProvider');
  return ctx;
}

function readStoredFocus(): StoredFocusState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(FOCUS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredFocusState;
    if (!parsed || typeof parsed.durationMin !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeStoredFocus(state: StoredFocusState) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(FOCUS_STORAGE_KEY, JSON.stringify(state));
  } catch {}
}

export function KoraFocusProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const [durationMin, setDurationMin] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [mode, setMode] = useState<'focus' | 'break'>('focus');
  const [subject, setSubjectState] = useState('');
  const [screenAwake, setScreenAwake] = useState(false);
  const endTimeRef = useRef<number | null>(null);
  const completedRef = useRef(false);
  const wakeLockRef = useRef<any>(null);

  const finishSession = useCallback(async (mins: number, finishedMode: 'focus' | 'break', subj: string) => {
    if (completedRef.current) return;
    completedRef.current = true;
    endTimeRef.current = null;
    setRunning(false);
    setSecondsLeft(0);
    writeStoredFocus({ durationMin: mins, secondsLeft: 0, running: false, endTimeMs: null, mode: finishedMode, subject: subj });

    try {
      await db.focusSessions.put({
        id: generateId(),
        subject: subj.trim() || 'Focus session',
        durationMin: mins,
        mode: finishedMode,
        completedAt: nowISO(),
      });
      if (finishedMode === 'focus') {
        const cur = await ensureKoraProfile();
        await awardXp(Math.min(80, mins * 2), 4, {
          totalFocusMin: (cur.totalFocusMin || 0) + mins,
        });
        toast.success(`${mins} min focus session completed.`);
      } else {
        toast.success('Break finished.');
      }
    } catch {}
  }, []);

  // Hydrate persisted timer state across appNavigate full page reloads
  useEffect(() => {
    const saved = readStoredFocus();
    if (saved) {
      setDurationMin(saved.durationMin);
      setMode(saved.mode || 'focus');
      setSubjectState(saved.subject || '');

      if (saved.running && saved.endTimeMs) {
        const left = Math.max(0, Math.ceil((saved.endTimeMs - Date.now()) / 1000));
        if (left <= 0) {
          finishSession(saved.durationMin, saved.mode || 'focus', saved.subject || '');
        } else {
          endTimeRef.current = saved.endTimeMs;
          completedRef.current = false;
          setSecondsLeft(left);
          setRunning(true);
        }
      } else {
        endTimeRef.current = null;
        setSecondsLeft(typeof saved.secondsLeft === 'number' ? saved.secondsLeft : saved.durationMin * 60);
        setRunning(false);
      }
      return;
    }

    ensureKoraProfile()
      .then((p) => {
        if (p.defaultFocusMin) {
          setDurationMin(p.defaultFocusMin);
          setSecondsLeft(p.defaultFocusMin * 60);
        }
      })
      .catch(() => {});
  }, [finishSession]);

  // Keep screen gently awake via Web Wake Lock API during active Focus sessions
  useEffect(() => {
    const shouldHold = running && mode === 'focus';
    let cancelled = false;

    const release = async () => {
      try {
        if (wakeLockRef.current) {
          await wakeLockRef.current.release();
          wakeLockRef.current = null;
        }
      } catch {}
      if (!cancelled) setScreenAwake(false);
    };

    const acquire = async () => {
      if (!shouldHold || typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
        await release();
        return;
      }
      try {
        const sentinel = await (navigator as any).wakeLock.request('screen');
        if (cancelled) {
          sentinel.release().catch(() => {});
          return;
        }
        wakeLockRef.current = sentinel;
        setScreenAwake(true);
        sentinel.addEventListener?.('release', () => {
          if (!cancelled) setScreenAwake(false);
        });
      } catch {
        if (!cancelled) setScreenAwake(false);
      }
    };

    acquire();

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && shouldHold) acquire();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      release();
    };
  }, [running, mode]);

  // Accurate wall-clock tick while running
  useEffect(() => {
    if (!running) return;
    if (!endTimeRef.current) {
      endTimeRef.current = Date.now() + secondsLeft * 1000;
      writeStoredFocus({ durationMin, secondsLeft, running: true, endTimeMs: endTimeRef.current, mode, subject });
    }
    const id = window.setInterval(() => {
      const target = endTimeRef.current;
      if (!target) return;
      const left = Math.max(0, Math.ceil((target - Date.now()) / 1000));
      if (left <= 0) {
        window.clearInterval(id);
        finishSession(durationMin, mode, subject);
      } else {
        setSecondsLeft(left);
      }
    }, 500);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, durationMin, mode, subject, finishSession]);

  const setSubject = useCallback((next: string) => {
    setSubjectState(next);
    const saved = readStoredFocus();
    writeStoredFocus({
      durationMin: saved?.durationMin ?? durationMin,
      secondsLeft: saved?.secondsLeft ?? secondsLeft,
      running: saved?.running ?? running,
      endTimeMs: endTimeRef.current,
      mode: saved?.mode ?? mode,
      subject: next,
    });
  }, [durationMin, secondsLeft, running, mode]);

  const setPreset = useCallback((mins: number, nextMode: 'focus' | 'break') => {
    endTimeRef.current = null;
    completedRef.current = false;
    setRunning(false);
    setMode(nextMode);
    setDurationMin(mins);
    setSecondsLeft(mins * 60);
    writeStoredFocus({ durationMin: mins, secondsLeft: mins * 60, running: false, endTimeMs: null, mode: nextMode, subject });
  }, [subject]);

  const toggleRun = useCallback(() => {
    setRunning((prev) => {
      if (prev) {
        const left = endTimeRef.current
          ? Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000))
          : secondsLeft;
        endTimeRef.current = null;
        setSecondsLeft(left);
        writeStoredFocus({ durationMin, secondsLeft: left, running: false, endTimeMs: null, mode, subject });
        return false;
      } else {
        completedRef.current = false;
        const startLeft = secondsLeft > 0 ? secondsLeft : durationMin * 60;
        const target = Date.now() + startLeft * 1000;
        endTimeRef.current = target;
        setSecondsLeft(startLeft);
        writeStoredFocus({ durationMin, secondsLeft: startLeft, running: true, endTimeMs: target, mode, subject });
        return true;
      }
    });
  }, [durationMin, secondsLeft, mode, subject]);

  const reset = useCallback(() => {
    endTimeRef.current = null;
    completedRef.current = false;
    setRunning(false);
    setSecondsLeft(durationMin * 60);
    writeStoredFocus({ durationMin, secondsLeft: durationMin * 60, running: false, endTimeMs: null, mode, subject });
  }, [durationMin, mode, subject]);

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const onFocusPage = pathname.includes('/life/focus');
  const showFloatingBar = running && !onFocusPage;

  return (
    <KoraFocusContext.Provider
      value={{ durationMin, secondsLeft, running, mode, subject, screenAwake, setSubject, setPreset, toggleRun, reset }}
    >
      {showFloatingBar && (
        <div
          className="fixed z-[100]"
          style={{ left: 'max(1rem, calc(50% - 216px))', bottom: 'calc(5rem + env(safe-area-inset-bottom, 0px))' }}
        >
          <div className="bg-[#7A543B] text-white rounded-full px-3 py-1.5 flex items-center gap-2 shadow-md border border-[#61412D]">
            <button
              type="button"
              onClick={() => appNavigate('/life/focus/')}
              className="flex items-center gap-1.5 text-xs font-bold tabular-nums"
            >
              <Timer className="w-3.5 h-3.5" />
              <span>{mode === 'focus' ? 'Focus' : 'Break'} {mm}:{ss}</span>
            </button>
            <button
              type="button"
              onClick={toggleRun}
              className="p-1 rounded-full bg-white/20"
              aria-label={running ? 'Pause timer' : 'Resume timer'}
            >
              {running ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            </button>
          </div>
        </div>
      )}
      {children}
    </KoraFocusContext.Provider>
  );
}
