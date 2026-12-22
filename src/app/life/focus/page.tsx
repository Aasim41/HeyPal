'use client';

import React, { useEffect, useState } from 'react';
import { ArrowLeft, Volume2, VolumeX, CloudRain, Coffee, AudioLines } from 'lucide-react';
import { BottomNav } from '@/components/BottomNav';
import { FocusPanel } from '@/components/life/FocusTasksPanel';
import { useKoraGsapEntrance } from '@/components/KoraGsapMotion';
import { ambientMixer } from '@/lib/koraAudio';
import { appNavigate } from '@/lib/utils';

export default function FocusPage() {
  const scopeRef = useKoraGsapEntrance([]);
  const [rain, setRain] = useState(0);
  const [brown, setBrown] = useState(0);
  const [cafe, setCafe] = useState(0);

  useEffect(() => {
    return () => {
      ambientMixer.stopAll();
    };
  }, []);

  const updateChannel = (ch: 'rain' | 'brown' | 'cafe', val: number) => {
    if (ch === 'rain') setRain(val);
    if (ch === 'brown') setBrown(val);
    if (ch === 'cafe') setCafe(val);
    ambientMixer.setVolume(ch, val / 100);
  };

  const anyOn = rain > 0 || brown > 0 || cafe > 0;

  return (
    <div ref={scopeRef} className="min-h-screen bg-[#F6E9DE] text-[#3A2218] pb-28">
      <header className="sticky top-0 z-30 bg-[#EFE0D2] border-b border-[#DFC7B2] px-5 pt-5 pb-3.5 safe-pt flex items-center gap-3">
        <button type="button" onClick={() => appNavigate('/life/')} className="w-9 h-9 rounded-full bg-white border border-[#E5CEC0] flex items-center justify-center text-[#8C4A2F] active:scale-95" aria-label="Back to Life">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h1 className="font-display font-bold text-xl text-[#3A2218]">Focus Timer</h1>
          <p className="text-xs text-[#7D5E4F]">Set a timer with offline ambient sound</p>
        </div>
      </header>
      <main className="px-4 pt-4 space-y-4">
        <FocusPanel />

        {/* Offline Ambient Sound Mixer */}
        <div className="bg-white border border-[#EAD5C8] rounded-3xl p-4 space-y-3" data-gsap="card">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-[#8C4A2F]" />
              <h2 className="text-sm font-bold text-[#3A2218]">Background Sound Mixer</h2>
            </div>
            {anyOn && (
              <button
                type="button"
                onClick={() => {
                  setRain(0); setBrown(0); setCafe(0);
                  ambientMixer.stopAll();
                }}
                className="text-xs font-bold text-[#8C4A2F] flex items-center gap-1"
              >
                <VolumeX className="w-3.5 h-3.5" /> Mute
              </button>
            )}
          </div>

          {[
            { id: 'rain' as const, label: 'Soft Rain', desc: 'Mist, breeze & droplets', val: rain, icon: CloudRain },
            { id: 'brown' as const, label: 'Brown Noise', desc: 'Deep steady focus rumble', val: brown, icon: AudioLines },
            { id: 'cafe' as const, label: 'Cafe Ambience', desc: 'Distant chatter, cups & steam', val: cafe, icon: Coffee },
          ].map((ch) => {
            const Icon = ch.icon;
            return (
              <div key={ch.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold text-[#5C3A2B]">
                  <span className="flex items-center gap-1.5">
                    <Icon className="w-3.5 h-3.5 text-[#8C4A2F]" />
                    <span>{ch.label}</span>
                    <span className="text-[10px] font-normal text-[#967565]">• {ch.desc}</span>
                  </span>
                  <span>{ch.val}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={ch.val}
                  onChange={(e) => updateChannel(ch.id, Number(e.target.value))}
                  className="w-full accent-[#8C4A2F]"
                />
              </div>
            );
          })}
          <p className="text-[11px] text-[#8C6A5B]">Works completely offline — generated on your device.</p>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
