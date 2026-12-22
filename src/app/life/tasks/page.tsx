'use client';

import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { BottomNav } from '@/components/BottomNav';
import { TasksHabitsPanel } from '@/components/life/FocusTasksPanel';
import { useKoraGsapEntrance } from '@/components/KoraGsapMotion';
import { appNavigate } from '@/lib/utils';

export default function TasksPage() {
  const scopeRef = useKoraGsapEntrance([]);
  return (
    <div ref={scopeRef} className="min-h-screen bg-[#F4F5F7] text-[#222B36] pb-28">
      <header className="sticky top-0 z-30 bg-[#F4F5F7] border-b border-[#D8DCE2] px-5 pt-5 pb-3.5 safe-pt flex items-center gap-3">
        <button
          type="button"
          onClick={() => appNavigate('/life/')}
          className="w-9 h-9 rounded-full bg-white border border-[#D8DCE2] flex items-center justify-center text-[#3B4958] active:scale-95"
          aria-label="Back to Life"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h1 className="font-display font-bold text-xl text-[#222B36]">Tasks &amp; Habits</h1>
          <p className="text-xs text-[#59687A]">Stay organized one small step at a time</p>
        </div>
      </header>
      <main className="px-4 pt-4">
        <TasksHabitsPanel />
      </main>
      <BottomNav />
    </div>
  );
}
