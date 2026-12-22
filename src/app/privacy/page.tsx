'use client';

import { ArrowLeft, Shield, Lock, EyeOff, Database, CheckCircle2, QrCode, FileText, Mail, AlertCircle, HelpCircle } from 'lucide-react';
import { appBack } from '@/lib/utils';

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-[#000000] text-white p-4 sm:p-6 pb-28 safe-pt">
      {/* Header */}
      <div className="max-w-2xl mx-auto flex items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-3">
          <button
            onClick={() => appBack('/')}
            className="p-2.5 rounded-xl bg-[#111114] border border-white/[0.08] text-white transition-colors active:scale-95 cursor-pointer"
            title="Go Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-xl font-bold font-display text-white">Privacy Policy</h1>
            <p className="text-[11px] text-slate-400">Lumina Smart Expense • Effective December 2026</p>
          </div>
        </div>
        <span className="text-[11px] font-semibold text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 rounded-full shrink-0">
          On-Device
        </span>
      </div>

      <div className="space-y-5 max-w-2xl mx-auto">
        {/* Core Guarantee Card */}
        <div className="p-5 rounded-2xl bg-[#111114] border border-emerald-500/25 text-emerald-200 space-y-2.5">
          <div className="flex items-center gap-2.5 font-bold text-base text-emerald-300">
            <Shield className="w-5 h-5 text-emerald-400 shrink-0" />
            <span>Zero-Knowledge & Privacy-First Architecture</span>
          </div>
          <p className="text-xs text-emerald-200/90 leading-relaxed">
            Lumina is engineered from the ground up to guarantee absolute privacy for your personal finances. We operate with a <strong>Zero-Knowledge Architecture</strong>: all your financial transactions, bank SMS alerts, account balances, and budgeting records are stored strictly on your physical device. We do not maintain any central cloud database storing your financial records.
          </p>
        </div>

        {/* Section 1: Information Collection & Usage */}
        <div className="p-5 rounded-3xl bg-white/5 border border-white/10 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <Database className="w-4 h-4" />
            </div>
            <h2 className="font-semibold text-sm text-white">1. Information We Process & Where It Lives</h2>
          </div>
          <p className="text-xs text-white/70 leading-relaxed">
            When you use Lumina, the application processes information locally to give you automated expense tracking, smart budget forecasting, and debt tracking.
          </p>
          <div className="space-y-2 text-xs text-white/70 pl-2">
            <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/5 space-y-1">
              <strong className="text-white">Profile & Preferences:</strong> Your name, avatar, monthly budget targets, and financial persona are stored locally in your browser/device database.
            </div>
            <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/5 space-y-1">
              <strong className="text-white">Transaction Ledger:</strong> Records of your expenses, income credits, merchant names, and categories are stored in an encrypted on-device IndexedDB database.
            </div>
          </div>
        </div>

        {/* Section 2: UPI Notifications & Optional SMS Permissions (Google Play Disclosure) */}
        <div className="p-5 rounded-3xl bg-white/5 border border-white/10 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/20 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
              <EyeOff className="w-4 h-4" />
            </div>
            <h2 className="font-semibold text-sm text-white">2. Notification Access &amp; Optional SMS Parsing</h2>
          </div>
          <p className="text-xs text-white/70 leading-relaxed">
            For auto-tracking from UPI payments and bank alerts, Lumina requests optional Android Notification Access (<code className="text-cyan-300">BIND_NOTIFICATION_LISTENER_SERVICE</code>) and optional bank SMS permissions (<code className="text-cyan-300">READ_SMS</code> / <code className="text-cyan-300">RECEIVE_SMS</code>).
          </p>
          <div className="p-3.5 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-200 text-xs space-y-1.5">
            <strong className="text-cyan-300">Strict Functional Scope:</strong>
            <p className="leading-relaxed">
              Our on-device listener reads notifications exclusively from whitelisted payment and banking apps (PhonePe, Google Pay, Paytm, BHIM, CRED, Amazon Pay, SBI, HDFC, ICICI, Axis, Kotak, IDFC, BOB, PNB, Canara, Union, IndusInd, Yes Bank) and matches transaction alerts locally. Personal messages, messaging apps, promotional cashback spam, and OTPs are ignored.
            </p>
          </div>
          <ul className="text-xs text-white/70 space-y-2 pl-2">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span><strong>Zero Telemetry Uploads:</strong> Notification text and SMS text never leave your device and are never uploaded to any remote server or third party.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span><strong>OTPs &amp; Personal Chats Discarded:</strong> Lumina explicitly filters out non-payment apps, OTPs, payment requests, and promotional notifications.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span><strong>Revocable Anytime:</strong> You can disable Notification Access or SMS permission at any time in Android Settings while still using manual 2-tap chips, widgets, and CSV import.</span>
            </li>
          </ul>
        </div>

        {/* Section 3: Screen Privacy & Device Protection */}
        <div className="p-5 rounded-3xl bg-white/5 border border-white/10 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-purple-500/20 border border-purple-500/30 flex items-center justify-center text-purple-400">
              <Lock className="w-4 h-4" />
            </div>
            <h2 className="font-semibold text-sm text-white">3. Screen Privacy & Local Storage Protection</h2>
          </div>
          <p className="text-xs text-white/70 leading-relaxed">
            Lumina enables Android&apos;s <code className="text-purple-300">FLAG_SECURE</code> protection to block screenshots and prevent sensitive balances from appearing in recent-apps switcher previews, and disables unencrypted cloud auto-backup (<code className="text-purple-300">allowBackup=&quot;false&quot;</code>).
          </p>
          <p className="text-xs text-white/60 leading-relaxed">
            Your ledger lives exclusively in private app storage on your physical device unless you explicitly export an encrypted backup file.
          </p>
        </div>

        {/* Section 4: Camera & QR / Receipt Scanning */}
        <div className="p-5 rounded-3xl bg-white/5 border border-white/10 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <QrCode className="w-4 h-4" />
            </div>
            <h2 className="font-semibold text-sm text-white">4. Camera Permission for QR & Receipt Scanning</h2>
          </div>
          <p className="text-xs text-white/70 leading-relaxed">
            Lumina requests optional camera permission strictly to scan UPI QR codes offline via on-device Google ML Kit and attach/parse physical receipts when requested by you. No camera frames are recorded or uploaded without your explicit action.
          </p>
        </div>

        {/* Section 5: Non-Custodial Financial Architecture */}
        <div className="p-5 rounded-3xl bg-white/5 border border-white/10 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-500/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
              <FileText className="w-4 h-4" />
            </div>
            <h2 className="font-semibold text-sm text-white">5. Non-Custodial Architecture</h2>
          </div>
          <p className="text-xs text-white/70 leading-relaxed">
            Lumina is not a bank, non-banking financial company (NBFC), or payment gateway. Lumina operates purely as a private analytical and personal finance bookkeeping application.
          </p>
          <p className="text-xs text-white/60 leading-relaxed">
            Lumina never holds funds, never processes payment settlements, and never accesses your bank account credentials, debit card details, or banking PINs.
          </p>
        </div>

        {/* Section 6: Data Ownership, Export & Deletion */}
        <div className="p-5 rounded-3xl bg-white/5 border border-white/10 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-rose-500/20 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <AlertCircle className="w-4 h-4" />
            </div>
            <h2 className="font-semibold text-sm text-white">6. Your Data Rights & Deletion Guarantee</h2>
          </div>
          <p className="text-xs text-white/70 leading-relaxed">
            Because your financial records belong exclusively to you, Lumina provides complete data sovereignty:
          </p>
          <ul className="text-xs text-white/70 space-y-2 pl-2">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span><strong>Instant Full Data Wipe:</strong> Tapping "Delete Account & Wipe All Data" in Settings instantly purges all transactions, budgets, and keys from your local storage permanently.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span><strong>Offline Backup & Export:</strong> You can export your full transaction ledger anytime as an encrypted JSON backup or printable statement.</span>
            </li>
          </ul>
        </div>

        {/* Section 7: Developer Contact & Grievance */}
        <div className="p-5 rounded-3xl bg-white/5 border border-white/10 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-violet-500/20 border border-violet-500/30 flex items-center justify-center text-violet-400">
              <Mail className="w-4 h-4" />
            </div>
            <h2 className="font-semibold text-sm text-white">7. Contact & Privacy Officer</h2>
          </div>
          <p className="text-xs text-white/70 leading-relaxed">
            If you have questions regarding this Privacy Policy, your rights under applicable privacy laws, or data handling practices in Lumina, please contact our team:
          </p>
          <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/5 text-xs text-white/80 space-y-1">
            <p><strong>App:</strong> Lumina Smart Expense (Android)</p>
            <p><strong>Support Email:</strong> <span className="text-emerald-400">aasimbhs41@gmail.com</span></p>
            <p><strong>Developer:</strong> Lumina Financial Technologies</p>
          </div>
        </div>

        <p className="text-center text-[11px] text-white/40 pt-4">
          © {new Date().getFullYear()} Lumina Smart Expense. All rights reserved.
        </p>
      </div>
    </div>
  );
}
