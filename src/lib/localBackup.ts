'use client';

import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { db, nowISO, todayISO } from './db';
import { ensureKoraProfile } from './koraStore';
import { rescheduleAllKoraNotifications } from './koraNotifications';
import { emitDataUpdated } from './dataEvents';

const BACKUP_MAGIC = 'HEYPAL_BACKUP_V1';
const PBKDF2_ITERS = 100_000;

const ALL_TABLES: Array<[string, () => any]> = [
  ['koraProfile', () => db.koraProfile],
  ['transactions', () => db.transactions],
  ['recurringBills', () => db.recurringBills],
  ['categoryBudgets', () => db.categoryBudgets],
  ['goals', () => db.goals],
  ['splitBills', () => db.splitBills],
  ['splitMembers', () => db.splitMembers],
  ['debts', () => db.debts],
  ['habits', () => db.habits],
  ['tasks', () => db.tasks],
  ['timeBlocks', () => db.timeBlocks],
  ['reminders', () => db.reminders],
  ['medicines', () => db.medicines],
  ['healthLogs', () => db.healthLogs],
  ['workouts', () => db.workouts],
  ['moodEntries', () => db.moodEntries],
  ['journalEntries', () => db.journalEntries],
  ['memories', () => db.memories],
  ['focusSessions', () => db.focusSessions],
  ['cycleLogs', () => db.cycleLogs],
  ['routineItems', () => db.routineItems],
];

function bytesToB64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function deriveKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: PBKDF2_ITERS, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function exportLocalBackup(passphrase?: string): Promise<{ filename: string; encrypted: boolean; recordCount: number }> {
  const tables: Record<string, any[]> = {};
  let recordCount = 0;
  for (const [key, getTbl] of ALL_TABLES) {
    const rows = await getTbl().toArray().catch(() => []);
    tables[key] = rows;
    recordCount += rows.length;
  }

  const rawPayload = JSON.stringify({
    magic: BACKUP_MAGIC,
    version: 1,
    createdAt: nowISO(),
    tables,
  });

  const cleanPass = (passphrase || '').trim();
  let fileContent = rawPayload;
  let encrypted = false;

  if (cleanPass.length >= 4 && typeof crypto !== 'undefined' && crypto.subtle) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(cleanPass, salt);
    const cipherBuf = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      new TextEncoder().encode(rawPayload)
    );
    fileContent = JSON.stringify({
      magic: BACKUP_MAGIC,
      encrypted: true,
      salt: bytesToB64(salt),
      iv: bytesToB64(iv),
      data: bytesToB64(new Uint8Array(cipherBuf)),
    });
    encrypted = true;
  }

  const filename = `heypal-backup-${todayISO()}.heypal`;

  if (Capacitor.isNativePlatform()) {
    const written = await Filesystem.writeFile({
      path: filename,
      data: fileContent,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({
      title: 'HeyPal Backup',
      text: encrypted
        ? 'Encrypted HeyPal backup file (.heypal) — keep your passphrase safe.'
        : 'HeyPal backup file (.heypal)',
      url: written.uri,
      dialogTitle: 'Save or share HeyPal backup',
    });
  } else {
    const blob = new Blob([fileContent], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return { filename, encrypted, recordCount };
}

export async function isBackupEncrypted(fileText: string): Promise<boolean> {
  try {
    const parsed = JSON.parse(fileText);
    return parsed?.magic === BACKUP_MAGIC && parsed?.encrypted === true;
  } catch {
    return false;
  }
}

export async function restoreLocalBackup(fileText: string, passphrase?: string): Promise<{ restoredRecords: number; createdAt?: string }> {
  let envelope: any;
  try {
    envelope = JSON.parse(fileText);
  } catch {
    throw new Error('This file is not a valid HeyPal backup');
  }

  if (envelope?.magic !== BACKUP_MAGIC) {
    throw new Error('Unsupported or corrupted backup file');
  }

  let data = envelope;
  if (envelope.encrypted) {
    const cleanPass = (passphrase || '').trim();
    if (!cleanPass) {
      throw new Error('Enter the backup passphrase to unlock this file');
    }
    if (typeof crypto === 'undefined' || !crypto.subtle) {
      throw new Error('Encryption requires a secure HTTPS / Android environment');
    }
    try {
      const salt = b64ToBytes(envelope.salt);
      const iv = b64ToBytes(envelope.iv);
      const cipher = b64ToBytes(envelope.data);
      const key = await deriveKey(cleanPass, salt);
      const plainBuf = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: iv as BufferSource },
        key,
        cipher as BufferSource
      );
      data = JSON.parse(new TextDecoder().decode(plainBuf));
    } catch {
      throw new Error('Wrong passphrase or damaged backup file');
    }
  }

  if (!data?.tables || typeof data.tables !== 'object') {
    throw new Error('Backup file is missing table data');
  }

  let restoredRecords = 0;
  for (const [key, getTbl] of ALL_TABLES) {
    const rows = data.tables[key];
    if (Array.isArray(rows) && rows.length > 0) {
      await getTbl().bulkPut(rows);
      restoredRecords += rows.length;
    }
  }

  const profile = await ensureKoraProfile();
  await rescheduleAllKoraNotifications(profile).catch(() => {});
  emitDataUpdated('all');
  return { restoredRecords, createdAt: data.createdAt };
}
