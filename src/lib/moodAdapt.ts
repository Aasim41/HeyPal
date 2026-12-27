'use client';

import type { KoraMoodState } from './db';

export interface MoodAdaptation {
  mode: 'momentum' | 'steady' | 'calm' | 'gentle';
  label: string;
  pageBg: string;
  skyTint?: string;
  accent: string;
  softBg: string;
  softBorder: string;
  companionMood: KoraMoodState;
  homeLine: string;
  focusMinutesHint: number;
  primaryAction: { label: string; href: string };
  secondaryAction: { label: string; href: string };
  chatToneHint: string;
}

/**
 * Dynamically adapts HeyPal's colors, Home action suggestions, and Buddy mood/tone
 * based on the user's latest logged mood score (1..5).
 */
export function getMoodAdaptation(latestScore?: number | null): MoodAdaptation {
  if (!latestScore) {
    return {
      mode: 'steady',
      label: 'Balanced',
      pageBg: '#FAF6F1',
      accent: '#7A543B',
      softBg: '#F4ECE2',
      softBorder: '#E5D8C9',
      companionMood: 'happy',
      homeLine: 'Log your mood anytime — HeyPal adapts its pace to match yours.',
      focusMinutesHint: 25,
      primaryAction: { label: 'Focus 25m', href: '/life/focus/' },
      secondaryAction: { label: 'Journal', href: '/life/mind/' },
      chatToneHint: 'steady',
    };
  }

  if (latestScore >= 5) {
    return {
      mode: 'momentum',
      label: 'Momentum Mode',
      pageBg: '#FCF7ED',
      skyTint: '#FDE8C4',
      accent: '#C97A1D',
      softBg: '#FFF3E0',
      softBorder: '#F0CFA0',
      companionMood: 'excited',
      homeLine: 'High energy today — great moment for a deep focus block or a quick game.',
      focusMinutesHint: 50,
      primaryAction: { label: 'Deep Focus 50m', href: '/life/focus/' },
      secondaryAction: { label: 'Play Game', href: '/play/' },
      chatToneHint: 'energetic and celebratory',
    };
  }

  if (latestScore === 4) {
    return {
      mode: 'steady',
      label: 'Good Flow',
      pageBg: '#F5FAF7',
      skyTint: '#E2F2EA',
      accent: '#1D7A5F',
      softBg: '#E6F5EF',
      softBorder: '#BFE2D5',
      companionMood: 'happy',
      homeLine: 'Smooth rhythm today. Keep steady with one scheduled block at a time.',
      focusMinutesHint: 25,
      primaryAction: { label: 'Focus 25m', href: '/life/focus/' },
      secondaryAction: { label: 'Habits', href: '/life/tasks/' },
      chatToneHint: 'warm and encouraging',
    };
  }

  if (latestScore === 3) {
    return {
      mode: 'calm',
      label: 'Light Pace',
      pageBg: '#F3F7FB',
      skyTint: '#E4EEF7',
      accent: '#2E6FA3',
      softBg: '#EBF4FB',
      softBorder: '#C2DDF2',
      companionMood: 'calm',
      homeLine: 'No need to rush today — a short 15-min block or quick walk works great.',
      focusMinutesHint: 15,
      primaryAction: { label: 'Easy 15m', href: '/life/focus/' },
      secondaryAction: { label: 'Day Planner', href: '/life/planner/' },
      chatToneHint: 'calm and unhurried',
    };
  }

  return {
    mode: 'gentle',
    label: 'Gentle Mode',
    pageBg: '#F6F2FA',
    skyTint: '#EAE2F2',
    accent: '#6B518A',
    softBg: '#F3ECF8',
    softBorder: '#D8C8E6',
    companionMood: 'calm',
    homeLine: 'Taking it easy today. Breathe, talk it out, or pause non-urgent plans.',
    focusMinutesHint: 10,
    primaryAction: { label: '5m Breathing', href: '/life/mind/' },
    secondaryAction: { label: 'Talk to Buddy', href: '/chat/' },
    chatToneHint: 'extra gentle, validating, and low-pressure',
  };
}
