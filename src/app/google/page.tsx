'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  HardDrive,
  Calendar,
  Mail,
  CloudUpload,
  CloudDownload,
  FileText,
  RefreshCw,
  LogOut,
  Check,
  Copy,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
} from 'lucide-react';
import { BottomNav } from '@/components/BottomNav';
import { useKoraGsapEntrance } from '@/components/KoraGsapMotion';
import {
  backupAllToGoogleDrive,
  connectGoogleCore,
  connectGoogleGmail,
  disconnectGoogle,
  getGoogleSigningInfo,
  isGoogleAuthNativePlatform,
  listHeyPalDriveFiles,
  loadGoogleSyncState,
  restoreFromGoogleDrive,
  scanGmailForReceiptsAndEvents,
  syncGoogleCalendarTwoWay,
  uploadMonthlyPdfToGoogleDrive,
  type DriveFileItem,
  type GoogleSyncState,
} from '@/lib/googleEcosystem';
import { appNavigate } from '@/lib/utils';
import toast from 'react-hot-toast';

function fmtTime(iso?: string): string {
  if (!iso) return 'Never synced';
  const d = new Date(iso);
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function GoogleEcosystemPage() {
  const [state, setState] = useState<GoogleSyncState>({ grantedScopes: [] });
  const [signing, setSigning] = useState<{ packageName: string; sha1: string }>({
    packageName: 'com.heypal.app',
    sha1: '',
  });
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const scopeRef = useKoraGsapEntrance([]);

  const refreshLocal = useCallback(() => {
    setState(loadGoogleSyncState());
  }, []);

  useEffect(() => {
    refreshLocal();
    getGoogleSigningInfo().then(setSigning);
  }, [refreshLocal]);

  const isConnected = Boolean(state.email || state.accessToken);
  const native = isGoogleAuthNativePlatform();

  const runAction = async (key: string, fn: () => Promise<string>) => {
    setBusyKey(key);
    try {
      const msg = await fn();
      refreshLocal();
      toast.success(msg);
    } catch (err: any) {
      toast.error(err?.message || 'Action failed');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div ref={scopeRef} className="min-h-screen bg-[#F5F7F4] text-[#1A382B] pb-28">
      <header className="sticky top-0 z-30 bg-[#EBF2EC] border-b border-[#CFE0D2] px-5 pt-5 pb-3.5 safe-pt flex items-center gap-3">
        <button
          type="button"
          onClick={() => appNavigate('/account/')}
          className="w-9 h-9 rounded-full bg-white border border-[#CFE0D2] flex items-center justify-center text-[#2A6B4F] active:scale-95"
          aria-label="Back to Account"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h1 className="font-display font-bold text-xl text-[#1A382B]">Google Ecosystem</h1>
          <p className="text-xs text-[#4B6E5C]">Drive, Calendar &amp; Gmail synced privately</p>
        </div>
      </header>

      <main className="px-4 pt-4 space-y-3.5">
        {/* Connection Card */}
        <section className="bg-white border border-[#CFE0D2] rounded-3xl p-4 space-y-3" data-gsap="card">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[#1A382B]">
                {isConnected ? state.email || 'Google Connected' : 'Connect Google Account'}
              </p>
              <p className="text-[11px] text-[#4B6E5C] mt-0.5">
                {native
                  ? 'Direct device-to-Google OAuth — zero third-party server.'
                  : 'Install the Android APK to sign in with Google directly.'}
              </p>
            </div>
            {isConnected && (
              <span className="px-2 py-0.5 rounded-full bg-[#E3F1EA] text-[#1D7A5F] text-[10px] font-bold flex items-center gap-1 shrink-0">
                <Check className="w-3 h-3" /> Linked
              </span>
            )}
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() =>
                runAction('connect', async () => {
                  const res = await connectGoogleCore();
                  const files = await listHeyPalDriveFiles().catch(() => []);
                  setDriveFiles(files);
                  return res.email ? `Connected ${res.email}` : 'Drive & Calendar connected';
                })
              }
              className="flex-1 py-2.5 rounded-2xl bg-[#2A6B4F] text-white text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98] disabled:opacity-50"
            >
              <ShieldCheck className="w-4 h-4" />
              {busyKey === 'connect' ? 'Connecting...' : isConnected ? 'Reconnect Drive & Calendar' : 'Connect Drive & Calendar'}
            </button>
            {isConnected && (
              <button
                type="button"
                onClick={() =>
                  runAction('disconnect', async () => {
                    await disconnectGoogle();
                    setDriveFiles([]);
                    return 'Disconnected Google';
                  })
                }
                className="px-3.5 py-2.5 rounded-2xl bg-[#FBEAE7] border border-[#E5C1BA] text-[#9E3E2F] text-xs font-bold"
                aria-label="Disconnect Google"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </section>

        {/* Google Drive Card */}
        <section className="bg-white border border-[#CFE0D2] rounded-3xl p-4 space-y-3" data-gsap="card">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-[#EAF4F6] text-[#1E7585] flex items-center justify-center">
                <HardDrive className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-[#1A382B]">Google Drive</h2>
                <p className="text-[10px] text-[#4B6E5C]">Last backup: {fmtTime(state.lastDriveBackupAt)}</p>
              </div>
            </div>
          </div>
          <p className="text-xs text-[#4B6E5C] leading-snug">
            Backs up all data, important reminders &amp; memories into AppData + a visible <strong>HeyPal</strong> folder.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() =>
                runAction('drive_backup', async () => {
                  const res = await backupAllToGoogleDrive();
                  const files = await listHeyPalDriveFiles().catch(() => []);
                  setDriveFiles(files);
                  return `Backed up ${res.filesSaved} files to Drive`;
                })
              }
              className="py-2.5 rounded-xl bg-[#1E7585] text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              {busyKey === 'drive_backup' ? 'Saving...' : 'Back Up All'}
            </button>
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() =>
                runAction('drive_restore', async () => {
                  const res = await restoreFromGoogleDrive();
                  return `Restored ${res.restoredRecords} records`;
                })
              }
              className="py-2.5 rounded-xl bg-[#EAF4F6] border border-[#BFE0E6] text-[#1E7585] text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <CloudDownload className="w-3.5 h-3.5" />
              {busyKey === 'drive_restore' ? 'Restoring...' : 'Restore'}
            </button>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() =>
                runAction('drive_pdf', async () => {
                  const name = await uploadMonthlyPdfToGoogleDrive();
                  const files = await listHeyPalDriveFiles().catch(() => []);
                  setDriveFiles(files);
                  return `Uploaded ${name}`;
                })
              }
              className="flex-1 py-2 rounded-xl bg-[#F5F7F4] border border-[#CFE0D2] text-[#1A382B] text-[11px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <FileText className="w-3.5 h-3.5" /> Save Monthly PDF to Drive
            </button>
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() =>
                runAction('drive_list', async () => {
                  const files = await listHeyPalDriveFiles();
                  setDriveFiles(files);
                  return `Loaded ${files.length} Drive files`;
                })
              }
              className="px-3 py-2 rounded-xl bg-[#F5F7F4] border border-[#CFE0D2] text-[#1A382B] text-[11px] font-bold"
              aria-label="Refresh Drive files"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>

          {driveFiles.length > 0 && (
            <div className="pt-1 border-t border-[#E6EEE7] space-y-1.5">
              {driveFiles.slice(0, 6).map((f) => (
                <div key={f.id} className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[#1A382B] truncate pr-2">{f.name}</span>
                  <span className="text-[10px] text-[#5D7466] shrink-0">{fmtTime(f.modifiedTime)}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Google Calendar Card */}
        <section className="bg-white border border-[#CFE0D2] rounded-3xl p-4 space-y-3" data-gsap="card">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[#EEF4FA] text-[#3B628A] flex items-center justify-center">
              <Calendar className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[#1A382B]">Google Calendar</h2>
              <p className="text-[10px] text-[#4B6E5C]">Last sync: {fmtTime(state.lastCalendarSyncAt)}</p>
            </div>
          </div>
          <p className="text-xs text-[#4B6E5C] leading-snug">
            2-way sync between Day Planner, Reminders, and your Calendar. Exams, interviews, and meetings also become Buddy Memories with focus prep alerts.
          </p>
          <button
            type="button"
            disabled={busyKey !== null}
            onClick={() =>
              runAction('cal_sync', async () => {
                const res = await syncGoogleCalendarTwoWay();
                return `Calendar synced: +${res.imported} in, +${res.pushed} out, ${res.memoriesAdded} memories`;
              })
            }
            className="w-full py-2.5 rounded-xl bg-[#3B628A] text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {busyKey === 'cal_sync' ? 'Syncing Calendar...' : 'Sync Calendar Now'}
          </button>
        </section>

        {/* Gmail Card (Separate incremental consent) */}
        <section className="bg-white border border-[#CFE0D2] rounded-3xl p-4 space-y-3" data-gsap="card">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-[#FDF3EC] text-[#B56338] flex items-center justify-center">
                <Mail className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-[#1A382B]">Gmail Smart Scan</h2>
                <p className="text-[10px] text-[#4B6E5C]">
                  {state.gmailConnected ? `Last scan: ${fmtTime(state.lastGmailScanAt)}` : 'Read-only opt-in'}
                </p>
              </div>
            </div>
          </div>
          <p className="text-xs text-[#4B6E5C] leading-snug">
            Reads only the last 30 days of receipts, bills, flights, exams &amp; appointments locally on this phone. Requires Google Cloud <code>gmail.readonly</code> scope.
          </p>
          <button
            type="button"
            disabled={busyKey !== null}
            onClick={() =>
              runAction('gmail_scan', async () => {
                const res = await scanGmailForReceiptsAndEvents();
                return `Scanned ${res.scanned} emails: +${res.expensesAdded} expenses, +${res.eventsAdded} events`;
              })
            }
            className="w-full py-2.5 rounded-xl bg-[#B56338] text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Mail className="w-3.5 h-3.5" />
            {busyKey === 'gmail_scan'
              ? 'Scanning Gmail...'
              : state.gmailConnected
                ? 'Scan Gmail Now'
                : 'Enable & Scan Gmail'}
          </button>
        </section>

        {/* Google Cloud Setup Helper (live package name + SHA-1 copy) */}
        <section className="bg-white border border-[#CFE0D2] rounded-3xl overflow-hidden" data-gsap="card">
          <button
            type="button"
            onClick={() => setSetupOpen((v) => !v)}
            className="w-full px-4 py-3.5 flex items-center justify-between text-left"
          >
            <span className="text-xs font-bold text-[#1A382B]">Google Cloud OAuth Setup Info</span>
            {setupOpen ? (
              <ChevronUp className="w-4 h-4 text-[#4B6E5C]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#4B6E5C]" />
            )}
          </button>
          {setupOpen && (
            <div className="px-4 pb-4 pt-2 border-t border-[#E6EEE7] space-y-2.5 text-[11px] text-[#3A5848]">
              <p>Create an <strong>Android OAuth 2.0 Client ID</strong> in Google Cloud Console using:</p>
              <div className="p-2.5 rounded-xl bg-[#F5F7F4] border border-[#DCE7DF] flex items-center justify-between gap-2">
                <span className="truncate"><strong>Package:</strong> {signing.packageName}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(signing.packageName).catch(() => {});
                    toast.success('Package copied');
                  }}
                  className="text-[#2A6B4F] font-bold flex items-center gap-1 shrink-0"
                >
                  <Copy className="w-3 h-3" /> Copy
                </button>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F5F7F4] border border-[#DCE7DF] flex items-center justify-between gap-2">
                <span className="truncate"><strong>SHA-1:</strong> {signing.sha1 || 'Unavailable'}</span>
                {signing.sha1 && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(signing.sha1).catch(() => {});
                      toast.success('SHA-1 copied');
                    }}
                    className="text-[#2A6B4F] font-bold flex items-center gap-1 shrink-0"
                  >
                    <Copy className="w-3 h-3" /> Copy
                  </button>
                )}
              </div>
              <p className="text-[10px] leading-relaxed text-[#5D7466]">
                Enable <strong>Google Drive API</strong>, <strong>Google Calendar API</strong>, and <strong>Gmail API</strong>. While testing, add users under OAuth Consent Screen → Test Users.
              </p>
            </div>
          )}
        </section>
      </main>

      <BottomNav />
    </div>
  );
}
