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
    <div ref={pageRef} className="min-h-screen bg-[#FAF6F1] text-[#2B1D16] flex flex-col justify-between items-center p-6 text-center select-none">
      <div className="gsap-header pt-6 safe-pt">
        <LuminaLogo size={28} showText={true} />
      </div>

      <div className="flex flex-col items-center justify-center my-auto w-full max-w-sm px-2">
        <div className="gsap-hero relative mb-6">
          <div className="w-24 h-24 rounded-2xl bg-white border border-[#E2D8CE] flex items-center justify-center">
            <Compass className="w-11 h-11 text-[#2A6B4F]" />
          </div>
          <div className="absolute -bottom-2 -right-2 px-2.5 py-0.5 rounded-full bg-[#FCF1EF] border border-[#E8C5BE] text-[#9E3E2F] font-mono text-xs font-bold">
            404
          </div>
        </div>

        <h1 className="gsap-stagger text-2xl font-bold font-display tracking-tight text-[#1A382B] mb-2">
          Page not found
        </h1>
        <p className="gsap-stagger text-sm text-[#5D7466] leading-relaxed mb-8">
          This page doesn&apos;t exist or may have moved. Head back to HeyPal Home.
        </p>

        <div className="gsap-stagger flex flex-col w-full gap-3">
          <button
            type="button"
            onClick={() => appNavigate('/')}
            className="w-full py-3.5 px-6 rounded-2xl bg-[#2A6B4F] text-[#FAF6F1] text-sm font-bold flex items-center justify-center gap-2 active:scale-[0.98]"
          >
            <Home className="w-4 h-4" />
            <span>Back to Home</span>
          </button>

          <button
            type="button"
            onClick={() => appBack('/')}
            className="w-full py-3 px-6 rounded-2xl bg-white border border-[#E2D8CE] text-[#4A3329] text-xs font-bold flex items-center justify-center gap-2 active:scale-[0.98]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Go Back</span>
          </button>
        </div>
      </div>

      <p className="text-[11px] text-[#7A6150] pb-4">
        HeyPal
      </p>
    </div>
  );
}
