'use client';

import React from 'react';
import { ArrowLeft, Bell } from 'lucide-react';
import { BottomNav } from '@/components/BottomNav';
import { HealthPanel } from '@/components/life/HealthPanel';
import { useKoraGsapEntrance } from '@/components/KoraGsapMotion';
import { appNavigate } from '@/lib/utils';

export default function HealthPage() {
  const scopeRef = useKoraGsapEntrance([]);
  return (
    <div ref={scopeRef} className="min-h-screen bg-[#E4F2EC] text-[#193A30] pb-28">
      <header className="sticky top-0 z-30 bg-[#D8ECE3] border-b border-[#BBD9CC] px-5 pt-5 pb-3.5 safe-pt flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => appNavigate('/life/')} className="w-9 h-9 rounded-full bg-white border border-[#C7E3DB] flex items-center justify-center text-[#1D7A5F] active:scale-95" aria-label="Back to Life">
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-display font-bold text-xl text-[#193A30]">Health</h1>
            <p className="text-xs text-[#456B5E]">Vitals, targets &amp; medicines</p>
          </div>
        </div>
        <button type="button" onClick={() => appNavigate('/life/reminders/')} className="w-9 h-9 rounded-full bg-white border border-[#C6E2E7] flex items-center justify-center text-[#1E7585] active:scale-95" aria-label="Water and health reminders">
          <Bell className="w-4 h-4" />
        </button>
      </header>
      <main className="px-4 pt-4">
        <HealthPanel />
      </main>
      <BottomNav />
    </div>
  );
}
