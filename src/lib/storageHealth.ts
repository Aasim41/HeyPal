'use client';

import { db } from './db';

const MAX_SYNCED_SMS_HASHES = 3000;
const PERSIST_REQUESTED_KEY = 'heypal_storage_persist_requested';

export interface StorageHealthReport {
  usageMb: number;
  quotaMb: number;
  persisted: boolean;
  txCount: number;
  habitCount: number;
  reminderCount: number;
  journalCount: number;
}

/**
 * Requests durable storage from Chromium/Android WebView so the OS does not evict
 * IndexedDB records under low-disk pressure, and prunes overgrown localStorage caches.
 */
export async function ensureDurableStorageAndPrune(): Promise<void> {
  if (typeof window === 'undefined') return;

  try {
    if (navigator.storage?.persist && localStorage.getItem(PERSIST_REQUESTED_KEY) !== '1') {
      localStorage.setItem(PERSIST_REQUESTED_KEY, '1');
      await navigator.storage.persist().catch(() => false);
    }
  } catch {}

  try {
    const rawHashes = localStorage.getItem('lumina_synced_sms');
    if (rawHashes && rawHashes.length > 120_000) {
      const parsed = JSON.parse(rawHashes);
      if (Array.isArray(parsed) && parsed.length > MAX_SYNCED_SMS_HASHES) {
        const trimmed = parsed.slice(parsed.length - MAX_SYNCED_SMS_HASHES);
        localStorage.setItem('lumina_synced_sms', JSON.stringify(trimmed));
      }
    }
  } catch {
    try {
      localStorage.removeItem('lumina_synced_sms');
    } catch {}
  }

  // Drop obsolete cache keys left over from legacy versions
  try {
    localStorage.removeItem('heypal_consumed_launch_url');
    localStorage.removeItem('lumina_transactions');
    localStorage.removeItem('lumina_summary');
    localStorage.removeItem('lumina_categories');
    localStorage.removeItem('lumina_trends');
  } catch {}
}

/**
 * Privacy-safe storage diagnostics for Account → About HeyPal.
 * Contains NO transaction amounts, SMS text, journal entries, or personal identifiers.
 */
export async function getStorageHealthReport(): Promise<StorageHealthReport> {
  let usageMb = 0;
  let quotaMb = 0;
  let persisted = false;

  try {
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      usageMb = Math.round(((est.usage || 0) / (1024 * 1024)) * 100) / 100;
      quotaMb = Math.round(((est.quota || 0) / (1024 * 1024)) * 10) / 10;
    }
    if (navigator.storage?.persisted) {
      persisted = await navigator.storage.persisted();
    }
  } catch {}

  const [txCount, habitCount, reminderCount, journalCount] = await Promise.all([
    db.transactions.count().catch(() => 0),
    db.habits.count().catch(() => 0),
    db.reminders.count().catch(() => 0),
    db.journalEntries.count().catch(() => 0),
  ]);

  return {
    usageMb,
    quotaMb,
    persisted,
    txCount,
    habitCount,
    reminderCount,
    journalCount,
  };
}
