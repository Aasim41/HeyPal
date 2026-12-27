'use client';

import React from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { CRISIS_HELPLINES, getAiDisclosure } from '@/lib/koraSafety';

interface ChatSafetySheetProps {
  displayName: string;
  age?: number;
  isMinor: boolean;
  onClose: () => void;
}

export const ChatSafetySheet = React.memo(function ChatSafetySheet({
  displayName,
  age,
  isMinor,
  onClose,
}: ChatSafetySheetProps) {
  return (
    <div
      className="fixed inset-0 z-[120] bg-[#3F2C21]/40 flex items-end justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[82vh] overflow-y-auto bg-white rounded-3xl border border-[#E8D2BB] p-5 space-y-3.5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-lg text-[#3F2C21] flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#1D7A5F]" /> Safety &amp; Privacy
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sheet"
            className="p-2 rounded-full bg-[#FAF6F1] text-[#7A543B]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-[#594435] leading-relaxed">{getAiDisclosure(displayName, age)}</p>
        <ul className="space-y-1.5 text-xs text-[#594435]">
          <li>• <strong>No guilt-tripping:</strong> Take breaks anytime. Your data waits quietly without pressure.</li>
          <li>• <strong>Device-only storage:</strong> Chats and memories stay on your device, with AES-256-GCM encryption available.</li>
          <li>• <strong>You control memory:</strong> View, edit, delete, or turn off saved memories anytime.</li>
          <li>• <strong>Age-appropriate limits:</strong> {isMinor ? 'Active (under-18 safety guardrails enabled).' : 'Automatically enabled if profile age is under 18.'}</li>
        </ul>
        <div className="pt-2 border-t border-[#ECE1D5] space-y-1.5">
          <p className="text-xs font-bold text-[#9E2F3B]">Real Help Resources</p>
          {CRISIS_HELPLINES.slice(0, 4).map((line) => (
            <div key={line.name} className="flex items-center justify-between text-xs py-1">
              <span><strong>{line.name}</strong> ({line.region})</span>
              {line.tel ? (
                <a href={`tel:${line.tel}`} className="font-bold text-[#9E2F3B] underline">
                  {line.contact}
                </a>
              ) : (
                <span className="text-[#7A543B]">{line.contact}</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
});
