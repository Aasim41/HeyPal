'use client';

import { todayISO } from './db';

const CARE_STORAGE_KEY = 'heypal_buddy_care_v1';

export const MAX_PATS_PER_WINDOW = 3;
export const PAT_COOLDOWN_MS = 2 * 60 * 60 * 1000; // 2 hours

export interface BuddyCareState {
  date: string;
  patTimestamps: number[];
  snackGiven: boolean;
  winShared: boolean;
  bonusClaimed: boolean;
  lastSnackLabel?: string;
}

const DAILY_SNACKS = [
  { label: 'Warm Chai', reaction: 'Ahhh, warm chai hits the spot! Energy up.' },
  { label: 'Cold Water', reaction: 'Crisp & refreshing! Staying hydrated together.' },
  { label: 'Coffee Sip', reaction: 'Smooth roast! Ready for calm focus.' },
  { label: 'Fresh Fruit', reaction: 'Sweet and light — nice boost!' },
  { label: 'Oat Cookie', reaction: 'Tiny crunch break! Back to feeling cozy.' },
];

export function getTodaySnackMeta(dateISO = todayISO()) {
  const sum = dateISO.split('').reduce((s, ch) => s + ch.charCodeAt(0), 0);
  return DAILY_SNACKS[sum % DAILY_SNACKS.length];
}

export function getAffinityTier(bond: number): string {
  if (bond >= 90) return 'Soul Buddy';
  if (bond >= 70) return 'Best Pal';
  if (bond >= 45) return 'Confidant';
  if (bond >= 25) return 'Sidekick';
  return 'New Friend';
}

export function loadBuddyCare(nowMs = Date.now(), dateISO = todayISO()): BuddyCareState {
  const fallback: BuddyCareState = {
    date: dateISO,
    patTimestamps: [],
    snackGiven: false,
    winShared: false,
    bonusClaimed: false,
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(CARE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<BuddyCareState>;
    if (parsed.date !== dateISO) {
      return fallback;
    }
    const recentPats = (parsed.patTimestamps || []).filter((ts) => nowMs - ts < PAT_COOLDOWN_MS);
    return {
      date: dateISO,
      patTimestamps: recentPats,
      snackGiven: Boolean(parsed.snackGiven),
      winShared: Boolean(parsed.winShared),
      bonusClaimed: Boolean(parsed.bonusClaimed),
      lastSnackLabel: parsed.lastSnackLabel,
    };
  } catch {
    return fallback;
  }
}

export function saveBuddyCare(state: BuddyCareState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CARE_STORAGE_KEY, JSON.stringify(state));
  } catch {}
}

export function getPatAvailability(state: BuddyCareState, nowMs = Date.now()): {
  remaining: number;
  max: number;
  energyPct: number;
  cooldownLabel: string;
} {
  const recent = state.patTimestamps.filter((ts) => nowMs - ts < PAT_COOLDOWN_MS);
  const remaining = Math.max(0, MAX_PATS_PER_WINDOW - recent.length);
  const energyPct = Math.round((remaining / MAX_PATS_PER_WINDOW) * 100);

  let cooldownLabel = '';
  if (remaining === 0 && recent.length > 0) {
    const oldest = Math.min(...recent);
    const leftMs = Math.max(0, PAT_COOLDOWN_MS - (nowMs - oldest));
    const mins = Math.ceil(leftMs / 60_000);
    const hrs = Math.floor(mins / 60);
    const remM = mins % 60;
    cooldownLabel = hrs > 0 ? `${hrs}h ${remM}m` : `${remM}m`;
  }

  return { remaining, max: MAX_PATS_PER_WINDOW, energyPct, cooldownLabel };
}

export function isCareTrioComplete(state: BuddyCareState): boolean {
  return state.patTimestamps.length > 0 && state.snackGiven && state.winShared;
}
