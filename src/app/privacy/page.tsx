'use client';

import { ArrowLeft, Shield, Lock, Database, HardDrive, Calendar, Mail } from 'lucide-react';
import { appBack } from '@/lib/utils';

export default function PrivacyPolicyPage() {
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
            <h1 className="font-display font-bold text-xl text-[#1A382B]">Privacy Policy</h1>
            <p className="text-[11px] text-[#5D7466]">HeyPal • Effective December 2026</p>
          </div>
        </header>

        <section className="p-4 rounded-3xl bg-[#EBF2EC] border border-[#C6DCCB] space-y-1.5">
          <p className="text-xs font-bold text-[#1A382B] flex items-center gap-1.5">
            <Shield className="w-4 h-4 text-[#2A6B4F]" /> On-Device First &amp; Zero-Knowledge
          </p>
          <p className="text-xs text-[#3A5848] leading-relaxed">
            HeyPal stores your expenses, health metrics, habits, focus logs, journal entries, and buddy memories locally on your device. We do not operate a central database selling or storing your personal records.
          </p>
        </section>

        <section className="p-4 rounded-3xl bg-white border border-[#E2D8CE] space-y-2 text-xs text-[#4A3329] leading-relaxed">
          <h2 className="font-bold text-sm text-[#1A382B] flex items-center gap-1.5">
            <Database className="w-4 h-4 text-[#2A6B4F]" /> 1. Data Stored Locally
          </h2>
          <p>
            Profile settings, transactions, health logs, habits, reminders, mood logs, and AI companion memories stay in your device storage. Optional AES-256-GCM encryption protects chat messages and memories.
          </p>
        </section>

        <section className="p-4 rounded-3xl bg-white border border-[#E2D8CE] space-y-2 text-xs text-[#4A3329] leading-relaxed">
          <h2 className="font-bold text-sm text-[#1A382B] flex items-center gap-1.5">
            <HardDrive className="w-4 h-4 text-[#1E7585]" /> 2. Google Drive &amp; Google Calendar Data
          </h2>
          <p>
            When you voluntarily connect Google during onboarding, HeyPal requests only:
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>drive.appdata &amp; drive.file:</strong> Back up/restore your HeyPal data and save monthly PDF reports into your own Google Drive. HeyPal cannot see or modify your other Drive files.</li>
            <li><strong>calendar.events:</strong> 2-way sync between HeyPal Day Planner, reminders, and your primary Google Calendar.</li>
          </ul>
          <p className="pt-1 font-semibold text-[#1A382B] flex items-start gap-1.5">
            <Calendar className="w-4 h-4 text-[#3B628A] shrink-0 mt-0.5" />
            <span>
              HeyPal&apos;s use and transfer of information received from Google APIs adheres to the Google API Services User Data Policy, including the Limited Use requirements.
            </span>
          </p>
        </section>

        <section className="p-4 rounded-3xl bg-white border border-[#E2D8CE] space-y-2 text-xs text-[#4A3329] leading-relaxed">
          <h2 className="font-bold text-sm text-[#1A382B] flex items-center gap-1.5">
            <Lock className="w-4 h-4 text-[#6B518A]" /> 3. Security &amp; Revocation
          </h2>
          <p>
            HeyPal protects private screens with Android FLAG_SECURE and optional Fingerprint/PIN lock. You may revoke Google access anytime from your Google Account permissions page or clear app data directly on your device.
          </p>
        </section>

        <section className="p-4 rounded-3xl bg-white border border-[#E2D8CE] space-y-1 text-xs text-[#4A3329]">
          <h2 className="font-bold text-sm text-[#1A382B] flex items-center gap-1.5">
            <Mail className="w-4 h-4 text-[#2A6B4F]" /> 4. Contact
          </h2>
          <p>Questions or privacy requests: <strong>aasimbhs41@gmail.com</strong></p>
        </section>
      </div>
    </div>
  );
}
