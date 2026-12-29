'use client';

import React, { useEffect } from 'react';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('HeyPal route error:', error);
  }, [error]);

  return (
    <div className="min-h-screen bg-[#FAF6F1] text-[#2E1F18] flex items-center justify-center p-5">
      <div className="w-full max-w-sm bg-white border border-[#E5D7C8] rounded-3xl p-6 space-y-4 text-center">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-[#FDF2EC] border border-[#EED5C7] flex items-center justify-center">
          <AlertTriangle className="w-6 h-6 text-[#B5542B]" />
        </div>
        <div className="space-y-1">
          <h2 className="font-display font-bold text-lg text-[#2E1F18]">Page could not load</h2>
          <p className="text-xs text-[#7A6150]">
            Your local HeyPal data is safe. Try reloading this page or return home.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => reset()}
            className="py-2.5 px-3 rounded-xl bg-[#2A6B4F] text-white text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Try again
          </button>
          <button
            type="button"
            onClick={() => window.location.assign('/')}
            className="py-2.5 px-3 rounded-xl bg-[#FAF6F1] border border-[#E5D7C8] text-[#3F2C21] text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <Home className="w-3.5 h-3.5" /> Home
          </button>
        </div>
      </div>
    </div>
  );
}
