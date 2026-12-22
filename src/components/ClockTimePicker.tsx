'use client';

import React, { useState } from 'react';
import { Clock, X, Check } from 'lucide-react';
import { formatTime12h } from '@/lib/koraStore';

interface ClockTimePickerProps {
  label: string;
  value: string;          // "HH:MM" 24h
  onChange: (next: string) => void;
  accentColor?: string;
}

const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTES_12 = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

/**
 * Tactile flat analog clock time picker (no native browser text/dropdown inputs).
 * Zero gradients, clean solid dial with AM/PM toggle.
 */
export function ClockTimePicker({
  label,
  value,
  onChange,
  accentColor = '#7A543B',
}: ClockTimePickerProps) {
  const [open, setOpen] = useState(false);

  const parse = (hhmm: string) => {
    const [hStr, mStr] = (hhmm || '09:00').split(':');
    const h24 = Math.max(0, Math.min(23, parseInt(hStr, 10) || 0));
    const m = Math.max(0, Math.min(59, parseInt(mStr, 10) || 0));
    return {
      isPm: h24 >= 12,
      hour12: h24 % 12 === 0 ? 12 : h24 % 12,
      minute: Math.round(m / 5) * 5 % 60,
    };
  };

  const initial = parse(value);
  const [mode, setMode] = useState<'hour' | 'minute'>('hour');
  const [hour12, setHour12] = useState(initial.hour12);
  const [minute, setMinute] = useState(initial.minute);
  const [isPm, setIsPm] = useState(initial.isPm);

  const openModal = () => {
    const p = parse(value);
    setHour12(p.hour12);
    setMinute(p.minute);
    setIsPm(p.isPm);
    setMode('hour');
    setOpen(true);
  };

  const confirm = () => {
    const h24 = isPm ? (hour12 === 12 ? 12 : hour12 + 12) : (hour12 === 12 ? 0 : hour12);
    onChange(`${String(h24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`);
    setOpen(false);
  };

  const items = mode === 'hour' ? HOURS_12 : MINUTES_12;
  const activeVal = mode === 'hour' ? hour12 : minute;
  const activeIdx = Math.max(0, items.indexOf(activeVal));
  const handAngle = activeIdx * 30; // 12 slots -> 30 deg each

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        className="w-full rounded-xl bg-[#FAF6F1] border border-[#E3D4C5] px-3 py-2.5 flex items-center justify-between gap-2 text-left active:scale-[0.99]"
      >
        <div className="min-w-0">
          {label && <span className="block text-[10px] font-semibold text-[#8A6D57] leading-tight">{label}</span>}
          <span className="block text-sm font-bold text-[#3F2C21] mt-0.5 tabular-nums">
            {formatTime12h(value)}
          </span>
        </div>
        <Clock className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
      </button>

      {open && (
        <div className="fixed inset-0 z-[150] bg-[#3F2C21]/40 flex items-center justify-center p-4" onClick={() => setOpen(false)}>
          <div
            className="w-full max-w-[320px] rounded-3xl bg-white border border-[#E3D4C5] p-5 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#8A6D57]">
                {label || 'Select time'}
              </span>
              <button type="button" onClick={() => setOpen(false)} className="p-1.5 rounded-full bg-[#F5ECE2] text-[#6B4D38]" aria-label="Close clock">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Digital Readout + AM/PM */}
            <div className="flex items-center justify-between gap-2 bg-[#FAF6F1] border border-[#E3D4C5] rounded-2xl p-3">
              <div className="flex items-baseline gap-1 font-display font-bold text-3xl text-[#3F2C21] tabular-nums">
                <button
                  type="button"
                  onClick={() => setMode('hour')}
                  className="px-2 py-0.5 rounded-lg"
                  style={mode === 'hour' ? { backgroundColor: accentColor, color: '#FFFFFF' } : undefined}
                >
                  {String(hour12).padStart(2, '0')}
                </button>
                <span>:</span>
                <button
                  type="button"
                  onClick={() => setMode('minute')}
                  className="px-2 py-0.5 rounded-lg"
                  style={mode === 'minute' ? { backgroundColor: accentColor, color: '#FFFFFF' } : undefined}
                >
                  {String(minute).padStart(2, '0')}
                </button>
              </div>
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => setIsPm(false)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${!isPm ? 'text-white border-transparent' : 'bg-white text-[#6B4D38] border-[#E3D4C5]'}`}
                  style={!isPm ? { backgroundColor: accentColor } : undefined}
                >
                  AM
                </button>
                <button
                  type="button"
                  onClick={() => setIsPm(true)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${isPm ? 'text-white border-transparent' : 'bg-white text-[#6B4D38] border-[#E3D4C5]'}`}
                  style={isPm ? { backgroundColor: accentColor } : undefined}
                >
                  PM
                </button>
              </div>
            </div>

            {/* Circular Analog Clock Face */}
            <div className="flex justify-center py-1">
              <div className="relative w-56 h-56 rounded-full bg-[#FAF6F1] border-2 border-[#E3D4C5]">
                {/* Clock hand */}
                <div
                  className="absolute left-1/2 bottom-1/2 w-[3px] h-[82px] -ml-[1.5px] rounded-full origin-bottom transition-transform duration-200 pointer-events-none"
                  style={{
                    backgroundColor: accentColor,
                    transform: `rotate(${handAngle}deg)`,
                  }}
                />
                {/* Center pivot */}
                <div
                  className="absolute left-1/2 top-1/2 w-3 h-3 -ml-1.5 -mt-1.5 rounded-full pointer-events-none"
                  style={{ backgroundColor: accentColor }}
                />

                {items.map((val, idx) => {
                  const rad = ((idx * 30 - 90) * Math.PI) / 180;
                  const r = 86;
                  const x = 112 + r * Math.cos(rad);
                  const y = 112 + r * Math.sin(rad);
                  const selected = val === activeVal;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => {
                        if (mode === 'hour') {
                          setHour12(val);
                          window.setTimeout(() => setMode('minute'), 160);
                        } else {
                          setMinute(val);
                        }
                      }}
                      className={`absolute w-9 h-9 -ml-[18px] -mt-[18px] rounded-full text-xs font-bold flex items-center justify-center transition-colors ${
                        selected ? 'text-white' : 'text-[#3F2C21] hover:bg-[#EFE5D9]'
                      }`}
                      style={{
                        left: x,
                        top: y,
                        backgroundColor: selected ? accentColor : 'transparent',
                      }}
                    >
                      {mode === 'hour' ? val : String(val).padStart(2, '0')}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={confirm}
              className="w-full py-2.5 rounded-2xl text-white text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98]"
              style={{ backgroundColor: accentColor }}
            >
              <Check className="w-4 h-4" /> Set Time
            </button>
          </div>
        </div>
      )}
    </>
  );
}
