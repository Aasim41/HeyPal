'use client';

import React from 'react';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#FAF6F1] text-[#2E1F18] flex items-center justify-center p-5 font-sans">
        <div className="w-full max-w-sm bg-white border border-[#E5D7C8] rounded-3xl p-6 space-y-4 text-center">
          <h1 className="font-bold text-lg">HeyPal hit an unexpected issue</h1>
          <p className="text-xs text-[#7A6150]">
            Your data stays safely stored on this device. Tap below to restart cleanly.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            className="w-full py-2.5 rounded-xl bg-[#2A6B4F] text-white text-xs font-bold"
          >
            Restart HeyPal
          </button>
        </div>
      </body>
    </html>
  );
}
