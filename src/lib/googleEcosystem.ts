'use client';

import { Capacitor, registerPlugin } from '@capacitor/core';
import { db, nowISO, toLocalDateStr, todayISO, type DBMemory, type DBTimeBlock } from './db';
import { buildMonthlyPdfReport } from './koraPdfReport';
import { extractEventTopic, parseEventDateFromText, saveMemorySecure, scheduleMemoryPrepInPlanner } from './koraCompanionEngine';
import { ensureKoraProfile } from './koraStore';
import { emitDataUpdated } from './dataEvents';
import { createTransaction } from './api';
import {
  rescheduleAllKoraNotifications,
  scheduleDayPlannerNotifications,
  scheduleMemoryFollowUpNotifications,
} from './koraNotifications';

export const GOOGLE_SCOPES = {
  email: 'email',
  profile: 'profile',
  driveAppData: 'https://www.googleapis.com/auth/drive.appdata',
  driveFile: 'https://www.googleapis.com/auth/drive.file',
  calendarEvents: 'https://www.googleapis.com/auth/calendar.events',
  gmailReadonly: 'https://www.googleapis.com/auth/gmail.readonly',
} as const;

export const CORE_SCOPES = [
  GOOGLE_SCOPES.email,
  GOOGLE_SCOPES.profile,
  GOOGLE_SCOPES.driveAppData,
  GOOGLE_SCOPES.driveFile,
  GOOGLE_SCOPES.calendarEvents,
];

interface HeyPalGoogleAuthPluginInterface {
  authorize(opts: { scopes: string[] }): Promise<{ accessToken: string; grantedScopes: string[] }>;
  clearToken(opts: { token: string }): Promise<void>;
  getSigningInfo(): Promise<{ packageName: string; sha1: string }>;
}

const HeyPalGoogleAuth = registerPlugin<HeyPalGoogleAuthPluginInterface>('HeyPalGoogleAuth');

const STATE_KEY = 'heypal_google_sync_state_v1';

export interface GoogleSyncState {
  email?: string;
  name?: string;
  accessToken?: string;
  tokenSavedAt?: number;
  grantedScopes: string[];
  gmailConnected?: boolean;
  lastDriveBackupAt?: string;
  lastCalendarSyncAt?: string;
  lastGmailScanAt?: string;
  lastDriveFolderId?: string;
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
}

export function isGoogleAuthNativePlatform(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function loadGoogleSyncState(): GoogleSyncState {
  if (typeof window === 'undefined') return { grantedScopes: [] };
  try {
    const raw = window.localStorage.getItem(STATE_KEY);
    if (!raw) return { grantedScopes: [] };
    return { grantedScopes: [], ...(JSON.parse(raw) as Partial<GoogleSyncState>) };
  } catch {
    return { grantedScopes: [] };
  }
}

function saveGoogleSyncState(next: GoogleSyncState): GoogleSyncState {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STATE_KEY, JSON.stringify(next));
    } catch {}
  }
  return next;
}

export async function getGoogleSigningInfo(): Promise<{ packageName: string; sha1: string }> {
  if (!isGoogleAuthNativePlatform()) {
    return { packageName: 'com.heypal.app', sha1: 'Available inside Android APK' };
  }
  try {
    return await HeyPalGoogleAuth.getSigningInfo();
  } catch {
    return { packageName: 'com.heypal.app', sha1: '' };
  }
}

async function fetchGoogleProfile(accessToken: string): Promise<{ email?: string; name?: string }> {
  try {
    const res = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return {};
    const data = await res.json();
    return { email: data.email, name: data.name };
  } catch {
    return {};
  }
}

/**
 * Connects Google Drive (AppData + visible HeyPal folder) and Google Calendar.
 * Gmail stays a separate opt-in step because Google requires stricter OAuth verification for gmail.readonly.
 */
export async function connectGoogleCore(): Promise<GoogleSyncState> {
  if (!isGoogleAuthNativePlatform()) {
    throw new Error('Google Sign-In runs inside the HeyPal Android app');
  }
  const res = await HeyPalGoogleAuth.authorize({ scopes: CORE_SCOPES });
  const info = await fetchGoogleProfile(res.accessToken);
  const prev = loadGoogleSyncState();
  return saveGoogleSyncState({
    ...prev,
    email: info.email || prev.email,
    name: info.name || prev.name,
    accessToken: res.accessToken,
    tokenSavedAt: Date.now(),
    grantedScopes: Array.from(new Set([...(prev.grantedScopes || []), ...(res.grantedScopes || CORE_SCOPES)])),
  });
}

export async function connectGoogleGmail(): Promise<GoogleSyncState> {
  if (!isGoogleAuthNativePlatform()) {
    throw new Error('Gmail scan runs inside the HeyPal Android app');
  }
  const scopes = [...CORE_SCOPES, GOOGLE_SCOPES.gmailReadonly];
  const res = await HeyPalGoogleAuth.authorize({ scopes });
  const info = await fetchGoogleProfile(res.accessToken);
  const prev = loadGoogleSyncState();
  return saveGoogleSyncState({
    ...prev,
    email: info.email || prev.email,
    name: info.name || prev.name,
    accessToken: res.accessToken,
    tokenSavedAt: Date.now(),
    gmailConnected: true,
    grantedScopes: Array.from(new Set([...(prev.grantedScopes || []), ...(res.grantedScopes || scopes)])),
  });
}

export async function disconnectGoogle(): Promise<void> {
  const prev = loadGoogleSyncState();
  if (isGoogleAuthNativePlatform() && prev.accessToken) {
    try {
      await HeyPalGoogleAuth.clearToken({ token: prev.accessToken });
    } catch {}
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STATE_KEY);
    } catch {}
  }
}

async function ensureFreshToken(requireGmail = false): Promise<string> {
  const st = loadGoogleSyncState();
  const ageMs = st.tokenSavedAt ? Date.now() - st.tokenSavedAt : Number.MAX_SAFE_INTEGER;
  const hasToken = Boolean(st.accessToken) && ageMs < 45 * 60_000;
  const hasGmail = !requireGmail || Boolean(st.gmailConnected);
  if (hasToken && hasGmail) {
    return st.accessToken!;
  }
  const next = requireGmail ? await connectGoogleGmail() : await connectGoogleCore();
  if (!next.accessToken) throw new Error('Could not acquire Google access token');
  return next.accessToken;
}

async function googleFetch(url: string, token: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.headers || {}),
    },
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Google API error ${res.status}${errText ? `: ${errText.slice(0, 140)}` : ''}`);
  }
  return res;
}

// ── GOOGLE DRIVE (AppData Backup + Visible HeyPal Folder + PDFs + Reminders) ───────────

async function getOrCreateHeyPalFolder(token: string): Promise<string> {
  const query = encodeURIComponent(
    "name = 'HeyPal' and mimeType = 'application/vnd.google-apps.folder' and trashed = false"
  );
  const res = await googleFetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)&spaces=drive`,
    token
  );
  const data = await res.json();
  if (data.files?.length > 0) {
    return data.files[0].id as string;
  }
  const createRes = await googleFetch('https://www.googleapis.com/drive/v3/files?fields=id', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'HeyPal',
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  const created = await createRes.json();
  return created.id as string;
}

async function findDriveFileId(
  token: string,
  name: string,
  opts: { appData?: boolean; folderId?: string } = {}
): Promise<string | null> {
  const parts = [`name = '${name.replace(/'/g, "\\'")}'`, 'trashed = false'];
  if (opts.folderId) parts.push(`'${opts.folderId}' in parents`);
  const q = encodeURIComponent(parts.join(' and '));
  const spaces = opts.appData ? 'appDataFolder' : 'drive';
  const res = await googleFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&spaces=${spaces}&fields=files(id,name)`,
    token
  );
  const data = await res.json();
  return data.files?.[0]?.id || null;
}

async function uploadMultipartDriveFile(
  token: string,
  name: string,
  content: Blob | string,
  mimeType: string,
  opts: { appData?: boolean; folderId?: string } = {}
): Promise<string> {
  const existingId = await findDriveFileId(token, name, opts);
  const metadata: Record<string, any> = { name, mimeType };
  if (!existingId) {
    if (opts.appData) metadata.parents = ['appDataFolder'];
    else if (opts.folderId) metadata.parents = [opts.folderId];
  }

  const boundary = `heypal_${Date.now()}`;
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const body = new Blob(
    [
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`,
      JSON.stringify(metadata),
      `\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
      blob,
      `\r\n--${boundary}--`,
    ],
    { type: `multipart/related; boundary=${boundary}` }
  );

  const url = existingId
    ? `https://www.googleapis.com/upload/drive/v3/files/${existingId}?uploadType=multipart&fields=id`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id`;

  const res = await googleFetch(url, token, {
    method: existingId ? 'PATCH' : 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  });
  const saved = await res.json();
  return saved.id as string;
}

export async function backupAllToGoogleDrive(): Promise<{ filesSaved: number; backupAt: string }> {
  const token = await ensureFreshToken(false);
  const [
    koraProfile,
    transactions,
    recurringBills,
    categoryBudgets,
    goals,
    splitBills,
    splitMembers,
    debts,
    habits,
    tasks,
    timeBlocks,
    reminders,
    medicines,
    healthLogs,
    workouts,
    moodEntries,
    journalEntries,
    memories,
    focusSessions,
    cycleLogs,
    routineItems,
  ] = await Promise.all([
    db.koraProfile.toArray().catch(() => []),
    db.transactions.toArray().catch(() => []),
    db.recurringBills.toArray().catch(() => []),
    db.categoryBudgets.toArray().catch(() => []),
    db.goals.toArray().catch(() => []),
    db.splitBills.toArray().catch(() => []),
    db.splitMembers.toArray().catch(() => []),
    db.debts.toArray().catch(() => []),
    db.habits.toArray().catch(() => []),
    db.tasks.toArray().catch(() => []),
    db.timeBlocks.toArray().catch(() => []),
    db.reminders.toArray().catch(() => []),
    db.medicines.toArray().catch(() => []),
    db.healthLogs.toArray().catch(() => []),
    db.workouts.toArray().catch(() => []),
    db.moodEntries.toArray().catch(() => []),
    db.journalEntries.toArray().catch(() => []),
    db.memories.toArray().catch(() => []),
    db.focusSessions.toArray().catch(() => []),
    db.cycleLogs.toArray().catch(() => []),
    db.routineItems.toArray().catch(() => []),
  ]);

  const backupAt = nowISO();
  const payload = JSON.stringify(
    {
      version: 1,
      app: 'HeyPal',
      backupAt,
      tables: {
        koraProfile,
        transactions,
        recurringBills,
        categoryBudgets,
        goals,
        splitBills,
        splitMembers,
        debts,
        habits,
        tasks,
        timeBlocks,
        reminders,
        medicines,
        healthLogs,
        workouts,
        moodEntries,
        journalEntries,
        memories,
        focusSessions,
        cycleLogs,
        routineItems,
      },
    },
    null,
    2
  );

  // 1. Save full database backup to hidden appDataFolder
  await uploadMultipartDriveFile(token, 'heypal-backup.json', payload, 'application/json', {
    appData: true,
  });

  // 2. Also save visible snapshots into user's "HeyPal" Drive folder
  const folderId = await getOrCreateHeyPalFolder(token);
  const importantRemindersJson = JSON.stringify(
    {
      updatedAt: backupAt,
      reminders: reminders.filter((r) => !r.completed),
      bills: recurringBills,
      medicines,
      memories: memories.filter((m) => Boolean(m.followUpDate)),
    },
    null,
    2
  );

  await uploadMultipartDriveFile(token, 'heypal-backup-latest.json', payload, 'application/json', {
    folderId,
  });
  await uploadMultipartDriveFile(
    token,
    'heypal-important-reminders.json',
    importantRemindersJson,
    'application/json',
    { folderId }
  );

  const prev = loadGoogleSyncState();
  saveGoogleSyncState({ ...prev, lastDriveBackupAt: backupAt, lastDriveFolderId: folderId });
  return { filesSaved: 3, backupAt };
}

export async function uploadMonthlyPdfToGoogleDrive(): Promise<string> {
  const token = await ensureFreshToken(false);
  const folderId = await getOrCreateHeyPalFolder(token);
  const { filename, blob } = await buildMonthlyPdfReport();
  await uploadMultipartDriveFile(token, filename, blob, 'application/pdf', { folderId });
  const prev = loadGoogleSyncState();
  saveGoogleSyncState({ ...prev, lastDriveBackupAt: nowISO(), lastDriveFolderId: folderId });
  return filename;
}

export async function restoreFromGoogleDrive(): Promise<{ restoredRecords: number; backupAt?: string }> {
  const token = await ensureFreshToken(false);
  const fileId = await findDriveFileId(token, 'heypal-backup.json', { appData: true });
  if (!fileId) {
    throw new Error('No HeyPal backup found in Google Drive yet');
  }
  const res = await googleFetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, token);
  const data = await res.json();
  if (!data?.tables || typeof data.tables !== 'object') {
    throw new Error('Drive backup file format is invalid');
  }

  let count = 0;
  const tableMap: Array<[string, any]> = [
    ['koraProfile', db.koraProfile],
    ['transactions', db.transactions],
    ['recurringBills', db.recurringBills],
    ['categoryBudgets', db.categoryBudgets],
    ['goals', db.goals],
    ['splitBills', db.splitBills],
    ['splitMembers', db.splitMembers],
    ['debts', db.debts],
    ['habits', db.habits],
    ['tasks', db.tasks],
    ['timeBlocks', db.timeBlocks],
    ['reminders', db.reminders],
    ['medicines', db.medicines],
    ['healthLogs', db.healthLogs],
    ['workouts', db.workouts],
    ['moodEntries', db.moodEntries],
    ['journalEntries', db.journalEntries],
    ['memories', db.memories],
    ['focusSessions', db.focusSessions],
    ['cycleLogs', db.cycleLogs],
    ['routineItems', db.routineItems],
  ];

  for (const [key, tbl] of tableMap) {
    const rows = data.tables[key];
    if (Array.isArray(rows) && rows.length > 0) {
      await tbl.bulkPut(rows);
      count += rows.length;
    }
  }

  const profile = await ensureKoraProfile();
  await rescheduleAllKoraNotifications(profile).catch(() => {});
  emitDataUpdated('all');
  return { restoredRecords: count, backupAt: data.backupAt };
}

export async function listHeyPalDriveFiles(): Promise<DriveFileItem[]> {
  const token = await ensureFreshToken(false);
  const folderId = await getOrCreateHeyPalFolder(token);
  const q = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
  const res = await googleFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime desc&pageSize=15&fields=files(id,name,mimeType,modifiedTime,size)`,
    token
  );
  const data = await res.json();
  return (data.files || []) as DriveFileItem[];
}

// ── GOOGLE CALENDAR (2-Way Day Planner + Important Reminders + Buddy Memory Prep) ─────

function toRfc3339Local(dateISO: string, hour: number, minute = 0): string {
  const d = new Date(`${dateISO}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00`);
  return d.toISOString();
}

export async function syncGoogleCalendarTwoWay(): Promise<{ imported: number; pushed: number; memoriesAdded: number }> {
  const token = await ensureFreshToken(false);
  const profile = await ensureKoraProfile();
  const now = new Date();
  const timeMin = now.toISOString();
  const maxDate = new Date(now);
  maxDate.setDate(maxDate.getDate() + 30);
  const timeMax = maxDate.toISOString();

  // 1. PULL upcoming events from primary Google Calendar
  const listRes = await googleFetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=50&timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(timeMax)}`,
    token
  );
  const listData = await listRes.json();
  const gEvents: any[] = listData.items || [];

  const existingBlocks: DBTimeBlock[] = await db.timeBlocks.toArray().catch(() => []);
  const existingMemories: DBMemory[] = await db.memories.toArray().catch(() => []);
  let imported = 0;
  let memoriesAdded = 0;
  const pushedIds = new Set<string>();

  for (const ev of gEvents) {
    const heypalId = ev?.extendedProperties?.private?.heypalId;
    if (heypalId) pushedIds.add(heypalId);

    const summary = (ev.summary || '').trim();
    if (!summary) continue;
    const startRaw: string | undefined = ev.start?.dateTime || ev.start?.date;
    if (!startRaw) continue;
    const isAllDay = !ev.start?.dateTime;
    const startDate = new Date(isAllDay ? `${startRaw}T09:00:00` : startRaw);
    const dateISO = toLocalDateStr(startDate);
    const startHour = isAllDay ? 9 : Math.max(6, Math.min(23, startDate.getHours()));
    const startMinute = isAllDay ? 0 : startDate.getMinutes();

    let durationMin = 60;
    if (!isAllDay && ev.end?.dateTime) {
      const diff = Math.round((new Date(ev.end.dateTime).getTime() - startDate.getTime()) / 60000);
      durationMin = diff >= 30 && diff <= 240 ? diff : 60;
    }

    const dupBlock = existingBlocks.some(
      (b) => b.date === dateISO && b.title.toLowerCase() === summary.toLowerCase()
    );
    if (!dupBlock) {
      await db.timeBlocks.put({
        id: `gcal_${ev.id}`,
        date: dateISO,
        startHour,
        startMinute,
        durationMin,
        title: summary,
        category: /exam|study|class|quiz|viva|lecture/i.test(summary)
          ? 'study'
          : /gym|doctor|dentist|workout|run/i.test(summary)
            ? 'health'
            : 'work',
        done: false,
        created_at: nowISO(),
      });
      imported++;
    }

    // Turn important events into Buddy Memories (auto eve-prep + follow-up!)
    if (/\b(exam|test|quiz|interview|presentation|meeting|appointment|viva|deadline|trip|flight|match|birthday)\b/i.test(summary)) {
      const dupMem = existingMemories.some((m) => m.followUpDate === dateISO);
      if (!dupMem) {
        const mem = await saveMemorySecure(
          {
            category: 'notes',
            content: `${summary} (from Google Calendar)`,
            followUpDate: dateISO,
          },
          profile.encryptionEnabled !== false
        );
        existingMemories.push(mem);
        await scheduleMemoryPrepInPlanner(mem, profile).catch(() => {});
        memoriesAdded++;
      }
    }
  }

  // 2. PUSH upcoming HeyPal Planner blocks & enabled Reminders to Google Calendar (deduped!)
  const today = todayISO();
  const [blocks, reminders] = await Promise.all([
    db.timeBlocks.toArray().catch(() => []),
    db.reminders.toArray().catch(() => []),
  ]);

  let pushed = 0;
  for (const b of blocks.filter((x) => x.date >= today && !x.id.startsWith('gcal_') && !pushedIds.has(`tb_${x.id}`)).slice(0, 15)) {
    const startISO = toRfc3339Local(b.date, b.startHour, b.startMinute || 0);
    const endDate = new Date(new Date(startISO).getTime() + (b.durationMin || 60) * 60000);
    await googleFetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        summary: b.title,
        description: `Synced from HeyPal Day Planner (${b.category})`,
        start: { dateTime: startISO },
        end: { dateTime: endDate.toISOString() },
        extendedProperties: { private: { heypalId: `tb_${b.id}` } },
      }),
    });
    pushed++;
  }

  for (const r of reminders.filter((x) => x.enabled !== false && !x.completed && x.dateISO && x.dateISO >= today && !pushedIds.has(`rem_${x.id}`)).slice(0, 10)) {
    const [hr, mn] = (r.timeHHMM || '09:00').split(':').map((n) => parseInt(n, 10) || 0);
    const startISO = toRfc3339Local(r.dateISO!, hr, mn);
    const endDate = new Date(new Date(startISO).getTime() + 30 * 60000);
    await googleFetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        summary: `HeyPal: ${r.title}`,
        description: r.note || 'Reminder synced from HeyPal',
        start: { dateTime: startISO },
        end: { dateTime: endDate.toISOString() },
        extendedProperties: { private: { heypalId: `rem_${r.id}` } },
      }),
    });
    pushed++;
  }

  await scheduleDayPlannerNotifications().catch(() => {});
  await scheduleMemoryFollowUpNotifications().catch(() => {});
  emitDataUpdated('all');

  const prev = loadGoogleSyncState();
  saveGoogleSyncState({ ...prev, lastCalendarSyncAt: nowISO() });
  return { imported, pushed, memoriesAdded };
}

// ── GMAIL (Strictly Read-Only Smart Receipt & Event Scan) ─────────────────────────────

export async function scanGmailForReceiptsAndEvents(): Promise<{
  expensesAdded: number;
  eventsAdded: number;
  scanned: number;
}> {
  const token = await ensureFreshToken(true);
  const profile = await ensureKoraProfile();
  const q = encodeURIComponent(
    'newer_than:30d (debited OR paid OR receipt OR invoice OR UPI OR "bill due" OR exam OR interview OR flight OR appointment)'
  );
  const listRes = await googleFetch(
    `https://www.googleapis.com/gmail/v1/users/me/messages?maxResults=25&q=${q}`,
    token
  );
  const listData = await listRes.json();
  const messages: Array<{ id: string }> = listData.messages || [];

  const [existingTxs, existingMemoriesRaw] = await Promise.all([
    db.transactions.toArray().catch(() => []),
    db.memories.toArray().catch(() => []),
  ]);
  const existingMemories: DBMemory[] = existingMemoriesRaw;
  const seenGmailTxIds = new Set(
    existingTxs.map((t) => (t.source === 'gmail' ? t.sms_hash || '' : '')).filter(Boolean)
  );

  let expensesAdded = 0;
  let eventsAdded = 0;

  for (const m of messages) {
    const msgRes = await googleFetch(
      `https://www.googleapis.com/gmail/v1/users/me/messages/${m.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
      token
    );
    const meta = await msgRes.json();
    const headers: Array<{ name: string; value: string }> = meta.payload?.headers || [];
    const subject = headers.find((h) => h.name === 'Subject')?.value || '';
    const dateHdr = headers.find((h) => h.name === 'Date')?.value;
    const snippet = (meta.snippet || '').trim();
    const combined = `${subject} — ${snippet}`;
    const msgDateISO = dateHdr ? toLocalDateStr(new Date(dateHdr)) : todayISO();

    // 1. Bank/UPI receipt detection
    const amtMatch = combined.match(/(?:rs\.?|inr|₹|\$|€|£)\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)/i);
    const isDebit = /\b(debited|paid|payment of|charged|purchase|spent|order total|invoice)\b/i.test(combined);
    const tag = `gmail:${m.id}`;
    if (amtMatch && isDebit && !seenGmailTxIds.has(tag)) {
      const amt = parseFloat(amtMatch[1].replace(/,/g, ''));
      if (Number.isFinite(amt) && amt > 0 && amt < 500000) {
        const cleanMerchant = subject.replace(/^(re:|fwd:)/i, '').trim().slice(0, 48) || 'Email Receipt';
        await createTransaction({
          amount: amt,
          merchant: cleanMerchant,
          sms_hash: tag,
          category: /bill|electric|wifi|recharge|broadband/i.test(combined)
            ? 'Bills & Utilities'
            : /flight|uber|ola|train|irctc/i.test(combined)
              ? 'Transport'
              : /swiggy|zomato|food|order/i.test(combined)
                ? 'Food & Dining'
                : 'Shopping',
          type: 'debit',
          date: msgDateISO,
          source: 'gmail',
        });
        seenGmailTxIds.add(tag);
        expensesAdded++;
      }
    }

    // 2. Important upcoming event detection (exam / interview / flight / appointment)
    if (/\b(exam|interview|flight|appointment|presentation|viva|deadline)\b/i.test(combined)) {
      const detectedDate = parseEventDateFromText(combined);
      if (detectedDate && detectedDate >= todayISO()) {
        const topic = extractEventTopic(combined);
        const dup = existingMemories.some(
          (mem) => mem.followUpDate === detectedDate && mem.content.toLowerCase().includes(topic)
        );
        if (!dup) {
          const saved = await saveMemorySecure(
            {
              category: 'notes',
              content: `${subject.slice(0, 90)} (from Gmail)`,
              followUpDate: detectedDate,
            },
            profile.encryptionEnabled !== false
          );
          existingMemories.push(saved);
          await scheduleMemoryPrepInPlanner(saved, profile).catch(() => {});
          eventsAdded++;
        }
      }
    }
  }

  await scheduleDayPlannerNotifications().catch(() => {});
  await scheduleMemoryFollowUpNotifications().catch(() => {});
  emitDataUpdated('all');

  const prev = loadGoogleSyncState();
  saveGoogleSyncState({ ...prev, lastGmailScanAt: nowISO() });
  return { expensesAdded, eventsAdded, scanned: messages.length };
}
