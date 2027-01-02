'use client';

export interface QuietModeState {
  untilIso: string | null;
  label: string;
}

const QUIET_MODE_KEY = 'heypal_quiet_mode_v1';

export function getQuietModeState(nowMs: number = Date.now()): QuietModeState {
  if (typeof window === 'undefined') return { untilIso: null, label: '' };
  try {
    const raw = localStorage.getItem(QUIET_MODE_KEY);
    if (!raw) return { untilIso: null, label: '' };
    const parsed = JSON.parse(raw) as QuietModeState;
    if (!parsed?.untilIso) return { untilIso: null, label: '' };
    const untilMs = new Date(parsed.untilIso).getTime();
    if (!Number.isFinite(untilMs) || untilMs <= nowMs) {
      localStorage.removeItem(QUIET_MODE_KEY);
      return { untilIso: null, label: '' };
    }
    return { untilIso: parsed.untilIso, label: parsed.label || 'Quiet Mode' };
  } catch {
    return { untilIso: null, label: '' };
  }
}

export function isQuietModeActive(nowMs: number = Date.now()): boolean {
  return Boolean(getQuietModeState(nowMs).untilIso);
}

function saveQuietState(state: QuietModeState): QuietModeState {
  if (typeof window !== 'undefined') {
    try {
      if (!state.untilIso) localStorage.removeItem(QUIET_MODE_KEY);
      else localStorage.setItem(QUIET_MODE_KEY, JSON.stringify(state));
    } catch {}
  }
  return state;
}

export function setQuietModeForHours(hours: number, label?: string, nowMs: number = Date.now()): QuietModeState {
  const safeHours = Math.max(0.5, Math.min(72, hours));
  const untilIso = new Date(nowMs + safeHours * 3600 * 1000).toISOString();
  return saveQuietState({ untilIso, label: label || `${safeHours}h Quiet` });
}

export function setQuietModeUntilEndOfDay(nowMs: number = Date.now()): QuietModeState {
  const d = new Date(nowMs);
  d.setHours(23, 59, 59, 999);
  return saveQuietState({ untilIso: d.toISOString(), label: 'Quiet Today' });
}

export function setQuietModeUntilDate(dateStr: string): QuietModeState {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return { untilIso: null, label: '' };
  const [y, m, day] = dateStr.split('-').map(Number);
  const d = new Date(y, m - 1, day, 23, 59, 59, 999);
  return saveQuietState({ untilIso: d.toISOString(), label: `Exam Mode until ${dateStr}` });
}

export function clearQuietMode(): QuietModeState {
  return saveQuietState({ untilIso: null, label: '' });
}

export function formatQuietRemaining(untilIso: string | null, nowMs: number = Date.now()): string {
  if (!untilIso) return '';
  const diffMs = new Date(untilIso).getTime() - nowMs;
  if (!Number.isFinite(diffMs) || diffMs <= 0) return '';
  const mins = Math.ceil(diffMs / 60000);
  if (mins < 60) return `${mins}m left`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs < 24) return remMins > 0 ? `${hrs}h ${remMins}m left` : `${hrs}h left`;
  const days = Math.ceil(hrs / 24);
  return `${days}d left`;
}
