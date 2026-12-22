'use client';

import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { BottomNav } from '@/components/BottomNav';
import { MemoryVaultPanel } from '@/components/life/MindMemoryPanel';
import { useKoraGsapEntrance } from '@/components/KoraGsapMotion';
import { appNavigate } from '@/lib/utils';

export default function NotesPage() {
  const scopeRef = useKoraGsapEntrance([]);
  return (
    <div ref={scopeRef} className="min-h-screen bg-[#FBF6EE] text-[#3F2B12] pb-28">
      <header className="sticky top-0 z-30 bg-[#FBF6EE] border-b border-[#E6DAC2] px-5 pt-5 pb-3.5 safe-pt flex items-center gap-3">
        <button
          type="button"
          onClick={() => appNavigate('/life/')}
          className="w-9 h-9 rounded-full bg-white border border-[#E6DAC2] flex items-center justify-center text-[#7D5625] active:scale-95"
          aria-label="Back to Life"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h1 className="font-display font-bold text-xl text-[#3F2B12]">Personal Notes</h1>
          <p className="text-xs text-[#8C704C]">Keep ideas, reminders, and goals handy</p>
        </div>
      </header>
      <main className="px-4 pt-4">
        <MemoryVaultPanel />
      </main>
      <BottomNav />
    </div>
  );
}
