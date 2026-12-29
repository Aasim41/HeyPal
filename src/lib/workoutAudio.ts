'use client';

// Tiny offline Web Audio cues for workout set check-offs and rest countdowns (zero asset files)
let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as any).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function beep(freq: number, durationSec: number, gainPeak = 0.08, delaySec = 0) {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime + delaySec);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime + delaySec);
    gain.gain.exponentialRampToValueAtTime(gainPeak, ctx.currentTime + delaySec + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delaySec + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + delaySec);
    osc.stop(ctx.currentTime + delaySec + durationSec + 0.02);
  } catch {}
}

export const workoutAudio = {
  setTick: () => beep(660, 0.09, 0.07),
  countdownTick: () => beep(520, 0.08, 0.06),
  restDone: () => {
    beep(660, 0.12, 0.09, 0);
    beep(880, 0.18, 0.1, 0.14);
  },
  sessionComplete: () => {
    beep(523.25, 0.12, 0.08, 0);
    beep(659.25, 0.12, 0.08, 0.11);
    beep(783.99, 0.22, 0.1, 0.22);
  },
};
