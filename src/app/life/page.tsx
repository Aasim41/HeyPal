'use client';

import React, { useEffect, useState } from 'react';
import {
  HeartPulse,
  Timer,
  CheckSquare,
  BookOpen,
  Bell,
  CalendarClock,
  Calendar,
  BarChart3,
} from 'lucide-react';
import { BottomNav } from '@/components/BottomNav';
import { useKoraGsapEntrance } from '@/components/KoraGsapMotion';
import { ensureKoraProfile } from '@/lib/koraStore';
import { appNavigate } from '@/lib/utils';

export default function LifeHubPage() {
  const [goals, setGoals] = useState<string[]>(['money', 'health', 'focus', 'wellness']);
  const [gender, setGender] = useState<string | undefined>(undefined);
  const [cycleEnabled, setCycleEnabled] = useState(false);
  const scopeRef = useKoraGsapEntrance([goals.join(','), gender || '']);

  useEffect(() => {
    ensureKoraProfile().then((p) => {
      setGoals(p.primaryGoals || ['money', 'health', 'focus', 'wellness']);
      setGender(p.gender);
      setCycleEnabled(Boolean(p.periodTrackerEnabled));
    });
  }, []);

  const tiles = [
    ...(goals.includes('health') ? [
      { title: 'Health', sub: 'Score, vitals & meds', href: '/life/health/', bg: '#EEF7F5', border: '#C7E3DB', accent: '#1D7A5F', icon: HeartPulse },
    ] : []),
    ...(goals.includes('health') && gender === 'female' && cycleEnabled ? [
      { title: 'Cycle', sub: 'Phase & dates', href: '/life/cycle/', bg: '#FCF1F4', border: '#EBD0D8', accent: '#A84D64', icon: Calendar },
    ] : []),
    ...(goals.includes('focus') ? [
      { title: 'Focus Timer', sub: 'In-app sessions', href: '/life/focus/', bg: '#FDF3EC', border: '#ECCEB9', accent: '#B56338', icon: Timer },
      { title: 'Tasks & Grid', sub: 'Habits & to-do', href: '/life/tasks/', bg: '#F1F6FB', border: '#D0DFEB', accent: '#3B628A', icon: CheckSquare },
      { title: 'Day Planner', sub: 'Schedule & routine', href: '/life/planner/', bg: '#FBF5EC', border: '#E7D8C2', accent: '#9B6532', icon: CalendarClock },
    ] : []),
    ...(goals.includes('wellness') ? [
      { title: 'Mood & Journal', sub: 'Reflect & breathe', href: '/life/mind/', bg: '#F5F2FA', border: '#DCD2EB', accent: '#6B518A', icon: BookOpen },
    ] : []),
    { title: 'Weekly Review', sub: 'Stats & PDF', href: '/life/review/', bg: '#FCF6EB', border: '#E8D7B8', accent: '#9E6E2B', icon: BarChart3 },
  ];

  return (
    <div ref={scopeRef} className="min-h-screen bg-[#FAF6F1] text-[#3F2C21] pb-28">
      <header className="px-5 pt-6 pb-4 flex items-center justify-between safe-pt" data-gsap="hero">
        <div>
          <h1 className="font-display font-bold text-2xl">Life</h1>
          <p className="text-xs text-[#8A6D57]">Curated from your goals</p>
        </div>
        <button type="button" onClick={() => appNavigate('/life/reminders/')} className="w-10 h-10 rounded-2xl bg-[#E8F5F7] border border-[#C6E2E7] text-[#1E7585] flex items-center justify-center active:scale-95" aria-label="Reminders">
          <Bell className="w-4 h-4" />
        </button>
      </header>

      <main className="px-5 grid grid-cols-2 gap-3">
        {tiles.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.title}
              data-gsap="card"
              type="button"
              onClick={() => appNavigate(t.href)}
              className="rounded-3xl p-4 border text-left space-y-3 active:scale-95 transition-transform"
              style={{ backgroundColor: t.bg, borderColor: t.border }}
            >
              <div className="w-10 h-10 rounded-2xl bg-white flex items-center justify-center border" style={{ borderColor: t.border, color: t.accent }}>
                <Icon className="w-5 h-5" />
              </div>
              <div>
                <p className="font-display font-bold text-sm" style={{ color: t.accent }}>{t.title}</p>
                <p className="text-[11px] text-[#5C534C] mt-0.5">{t.sub}</p>
              </div>
            </button>
          );
        })}
      </main>
      <BottomNav />
    </div>
  );
}
