'use client';

import React from 'react';
import { ArrowLeft, Bell } from 'lucide-react';
import { BottomNav } from '@/components/BottomNav';
import { TasksHabitsPanel } from '@/components/life/FocusTasksPanel';
import { useKoraGsapEntrance } from '@/components/KoraGsapMotion';
import { appNavigate } from '@/lib/utils';

export default function HabitsPage() {
  const scopeRef = useKoraGsapEntrance([]);
  return (
    <div ref={scopeRef} className="min-h-screen bg-[#FAF6F1] text-[#3F2C21] pb-28">
      <header className="sticky top-0 z-30 bg-[#FAF6F1] border-b border-[#E5D8C9] px-5 pt-5 pb-3.5 safe-pt flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => appNavigate('/life/')}
            className="w-9 h-9 rounded-full bg-white border border-[#E5D8C9] flex items-center justify-center text-[#7A543B] active:scale-95"
            aria-label="Back to Life"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-display font-bold text-xl text-[#3F2C21]">Habits</h1>
            <p className="text-xs text-[#8A6D57]">Grids, strength &amp; habit links</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => appNavigate('/life/reminders/')}
          className="w-9 h-9 rounded-full bg-[#E8F5F7] border border-[#C6E2E7] flex items-center justify-center text-[#1E7585] active:scale-95"
          aria-label="Reminders"
        >
          <Bell className="w-4 h-4" />
        </button>
      </header>
      <main className="px-4 pt-4">
        <TasksHabitsPanel />
      </main>
      <BottomNav />
    </div>
  );
}
