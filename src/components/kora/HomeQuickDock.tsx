'use client';

import React from 'react';
import {
  Timer,
  BookOpen,
  CheckSquare,
  HeartPulse,
  CalendarClock,
  StickyNote,
  Gamepad2,
  Bell,
} from 'lucide-react';
import { appNavigate } from '@/lib/utils';

const DOCK_ITEMS = [
  { label: 'Focus', href: '/life/focus/', bg: '#FDF3EC', border: '#ECCEB9', color: '#B56338', icon: Timer },
  { label: 'Journal', href: '/life/mind/', bg: '#F5F2FA', border: '#DCD2EB', color: '#6B518A', icon: BookOpen },
  { label: 'Habits', href: '/life/tasks/', bg: '#F1F6FB', border: '#D0DFEB', color: '#3B628A', icon: CheckSquare },
  { label: 'Health', href: '/life/health/', bg: '#EEF7F5', border: '#C7E3DB', color: '#1D7A5F', icon: HeartPulse },
  { label: 'Planner', href: '/life/planner/', bg: '#FBF5EC', border: '#E7D8C2', color: '#9B6532', icon: CalendarClock },
  { label: 'Notes', href: '/life/notes/', bg: '#F4F1FA', border: '#DCD4EB', color: '#5B4A8A', icon: StickyNote },
  { label: 'Games', href: '/play/', bg: '#FFF4E5', border: '#ECCEA3', color: '#A9621C', icon: Gamepad2 },
  { label: 'Alarms', href: '/life/reminders/', bg: '#E8F5F7', border: '#C6E2E7', color: '#1E7585', icon: Bell },
] as const;

export const HomeQuickDock = React.memo(function HomeQuickDock() {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar" data-gsap="card">
      {DOCK_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.label}
            type="button"
            onClick={() => appNavigate(item.href)}
            className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-2xl border text-[11px] font-bold active:scale-95"
            style={{ backgroundColor: item.bg, borderColor: item.border, color: item.color }}
          >
            <Icon className="w-3.5 h-3.5" />
            {item.label}
          </button>
        );
      })}
    </div>
  );
});
