'use client';

import React from 'react';
import { ArrowLeft, StickyNote } from 'lucide-react';
import { BottomNav } from '@/components/BottomNav';
import { MindPanel } from '@/components/life/MindMemoryPanel';
import { useKoraGsapEntrance } from '@/components/KoraGsapMotion';
import { appNavigate } from '@/lib/utils';

export default function MindPage() {
  const scopeRef = useKoraGsapEntrance([]);
  return (
    <div ref={scopeRef} className="min-h-screen bg-[#EAE6F5] text-[#2F2242] pb-28">
      <header className="sticky top-0 z-30 bg-[#E1DCF0] border-b border-[#CFC7E6] px-5 pt-5 pb-3.5 safe-pt flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => appNavigate('/life/')}
            className="w-9 h-9 rounded-full bg-white border border-[#DCD2EB] flex items-center justify-center text-[#6B518A] active:scale-95"
            aria-label="Back to Life"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-display font-bold text-xl text-[#342645]">Mood &amp; Journal</h1>
            <p className="text-xs text-[#7A6394]">Track how you feel, breathe, and reflect</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => appNavigate('/life/notes/')}
          className="px-3 py-1.5 rounded-full bg-white border border-[#DCD2EB] text-xs font-bold text-[#6B518A] flex items-center gap-1.5 shrink-0 active:scale-95"
        >
          <StickyNote className="w-3.5 h-3.5" /> Notes
        </button>
      </header>
      <main className="px-4 pt-4">
        <MindPanel />
      </main>
      <BottomNav />
    </div>
  );
}
