'use client';

import { useRef } from 'react';
import { LuminaLogo } from '@/components/LuminaLogo';
import { Home, Compass, ArrowLeft } from 'lucide-react';
import { appNavigate, appBack } from '@/lib/utils';
import { usePageEntrance } from '@/hooks/usePageEntrance';

export default function NotFound() {
  const pageRef = useRef<HTMLDivElement>(null);
  usePageEntrance(pageRef);

  return (
    <div ref={pageRef} className="min-h-screen bg-[#000000] text-white flex flex-col justify-between items-center p-6 text-center select-none">
      {/* Top Header */}
      <div className="gsap-header pt-6 safe-pt">
        <LuminaLogo size={28} showText={true} />
      </div>

      {/* Center 404 Content */}
      <div className="flex flex-col items-center justify-center my-auto w-full max-w-sm px-2">
        <div className="gsap-hero relative mb-6">
          <div className="w-24 h-24 rounded-2xl bg-[#111114] border border-white/[0.08] flex items-center justify-center">
            <Compass className="w-11 h-11 text-zinc-200" />
          </div>
          <div className="absolute -bottom-2 -right-2 px-2.5 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-400 font-mono text-xs font-bold">
            404
          </div>
        </div>

        <h1 className="gsap-stagger text-2xl font-bold font-display tracking-tight text-white mb-2">
          Page not found
        </h1>
        <p className="gsap-stagger text-sm text-slate-400 leading-relaxed mb-8">
          This page doesn&apos;t exist or may have moved. Head back to your budget dashboard.
        </p>

        <div className="gsap-stagger flex flex-col w-full gap-3">
          <button
            onClick={() => appNavigate('/')}
            className="btn-12 w-full py-3.5 px-6 text-sm"
          >
            <span className="inline-flex items-center gap-2">
              <Home className="w-4 h-4" />
              <span>Back to Home</span>
            </span>
          </button>

          <button
            onClick={() => appBack('/')}
            className="btn-12 w-full py-3 px-6 text-xs border-white/40"
          >
            <span className="inline-flex items-center gap-2">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Go Back</span>
            </span>
          </button>
        </div>
      </div>

      {/* Footer Branding */}
      <p className="text-[11px] text-slate-500 pb-4">
        Lumina Smart Expense
      </p>
    </div>
  );
}
