'use client';

import { ArrowLeft, FileText, Shield, AlertTriangle, Mail } from 'lucide-react';
import { appBack } from '@/lib/utils';

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[#FAF6F1] text-[#2B1D16] p-5 pb-28 safe-pt">
      <div className="max-w-2xl mx-auto space-y-4">
        <header className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => appBack('/')}
            className="w-10 h-10 rounded-full bg-white border border-[#E2D8CE] flex items-center justify-center text-[#2A6B4F]"
            aria-label="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-display font-bold text-xl text-[#1A382B]">Terms of Service</h1>
            <p className="text-[11px] text-[#5D7466]">HeyPal • Effective December 2026</p>
          </div>
        </header>

        <section className="p-4 rounded-3xl bg-white border border-[#E2D8CE] space-y-2 text-xs text-[#4A3329] leading-relaxed">
          <h2 className="font-bold text-sm text-[#1A382B] flex items-center gap-1.5">
            <FileText className="w-4 h-4 text-[#2A6B4F]" /> 1. About HeyPal
          </h2>
          <p>
            HeyPal is an on-device daily life companion for expense tracking, health &amp; habit logging, focus planning, journaling, and optional Google Drive backup &amp; Google Calendar sync.
          </p>
        </section>

        <section className="p-4 rounded-3xl bg-white border border-[#E2D8CE] space-y-2 text-xs text-[#4A3329] leading-relaxed">
          <h2 className="font-bold text-sm text-[#1A382B] flex items-center gap-1.5">
            <Shield className="w-4 h-4 text-[#1E7585]" /> 2. User Data &amp; Optional Google Connection
          </h2>
          <p>
            You own all data stored in HeyPal and in your connected Google Drive and Google Calendar. HeyPal never moves money, initiates payments, or accesses accounts beyond the scopes you explicitly approve during onboarding.
          </p>
        </section>

        <section className="p-4 rounded-3xl bg-white border border-[#E2D8CE] space-y-2 text-xs text-[#4A3329] leading-relaxed">
          <h2 className="font-bold text-sm text-[#1A382B] flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-[#9E6E2B]" /> 3. Informational Purpose Only
          </h2>
          <p>
            Budget forecasts, health estimates (steps/calories/sleep), and the on-device AI companion are provided for personal organization and reflection — not as medical, legal, mental health, or financial advice.
          </p>
        </section>

        <section className="p-4 rounded-3xl bg-white border border-[#E2D8CE] space-y-1 text-xs text-[#4A3329]">
          <h2 className="font-bold text-sm text-[#1A382B] flex items-center gap-1.5">
            <Mail className="w-4 h-4 text-[#2A6B4F]" /> 4. Contact
          </h2>
          <p>Support: <strong>aasimbhs41@gmail.com</strong></p>
        </section>
      </div>
    </div>
  );
}
