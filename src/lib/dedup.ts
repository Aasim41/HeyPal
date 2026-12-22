import type { DBTransaction } from './db';
import { toPaise } from './db';

export interface DedupeCandidate {
  amount: number;
  date: string; // YYYY-MM-DD
  merchant: string;
  type: 'debit' | 'credit';
  timestampMs?: number;
  smsHash?: string;
  source?: string;
}

const DEFAULT_TIME_WINDOW_MS = 15 * 60 * 1000; // 15 minutes across Quick Pay / Notification / SMS
const GENERIC_WINDOW_MS = 5 * 60 * 1000;       // 5 minutes when merchant text is generic (e.g. "UPI Payment")

const GENERIC_LABELS = new Set([
  'upi payment',
  'money received',
  'gpay',
  'google pay',
  'google pay payment',
  'phonepe',
  'phonepe payment',
  'paytm',
  'paytm payment',
  'bhim',
  'bhim payment',
  'cred',
  'amazon pay',
  'bank',
  'quick pay',
  'expense',
  'income',
  'miscellaneous',
  'chai & snacks',
  'food & dining',
]);

const MERCHANT_STOPWORDS = new Set([
  'upi', 'pay', 'payment', 'payments', 'ltd', 'pvt', 'private', 'limited',
  'india', 'store', 'shop', 'traders', 'enterprises', 'mr', 'mrs', 'ms',
  'the', 'and', 'for', 'via', 'bank', 'order', 'orders',
]);

export function normalizeMerchantTokens(name: string): { norm: string; tokens: string[] } {
  const norm = (name || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const tokens = norm
    .split(' ')
    .filter(t => t.length >= 3 && !MERCHANT_STOPWORDS.has(t));
  return { norm, tokens };
}

export function isGenericMerchantLabel(name: string): boolean {
  const norm = (name || '').toLowerCase().replace(/[^a-z0-9\s&]/g, ' ').replace(/\s+/g, ' ').trim();
  return !norm || GENERIC_LABELS.has(norm) || /\bpayment$/.test(norm);
}

export function merchantsMatch(a: string, b: string): boolean {
  const na = normalizeMerchantTokens(a);
  const nb = normalizeMerchantTokens(b);
  if (!na.norm || !nb.norm) return false;
  if (na.norm === nb.norm) return true;

  if (na.norm.length >= 4 && nb.norm.length >= 4) {
    if (na.norm.includes(nb.norm) || nb.norm.includes(na.norm)) return true;
  }

  const setB = new Set(nb.tokens);
  return na.tokens.some(t => setB.has(t));
}

function getTxnTimestampMs(txn: Partial<DBTransaction>): number | null {
  if (txn.created_at) {
    const parsed = Date.parse(txn.created_at);
    if (!isNaN(parsed) && parsed > 0) return parsed;
  }
  return null;
}

/**
 * Matches a candidate transaction against existing rows using:
 * 1. Exact sms_hash / notif_hash (if provided)
 * 2. Exact integer paise amount + matching debit/credit direction
 * 3. Time window (15m for matching merchants / pending reconciliation, 5m when one label is generic)
 *    with safe calendar-day fallback when precise timestamps are unavailable (e.g. legacy backfill)
 */
export function findDuplicateTransaction(
  candidate: DedupeCandidate,
  existingTxns: DBTransaction[],
  windowMs: number = DEFAULT_TIME_WINDOW_MS
): DBTransaction | null {
  const candPaise = toPaise(candidate.amount);
  if (candPaise <= 0) return null;

  if (candidate.smsHash) {
    const exactHash = existingTxns.find(t => t.sms_hash && t.sms_hash === candidate.smsHash);
    if (exactHash) return exactHash;
  }

  const candIsGeneric = isGenericMerchantLabel(candidate.merchant);

  for (const existing of existingTxns) {
    if (existing.status === 'cancelled') continue;
    if (['SecretVault', 'SecretVault_Processed'].includes(existing.category)) continue;

    const existType = existing.type || (['Income', 'Salary', 'Refund'].includes(existing.category) ? 'credit' : 'debit');
    if (existType !== candidate.type) continue;

    const existPaise = existing.amount_paise ?? toPaise(existing.amount);
    if (existPaise !== candPaise) continue;

    const existMerchant = existing.merchant_clean || existing.merchant_raw || '';
    const existIsGeneric = isGenericMerchantLabel(existMerchant);

    // Pending quick-pay reconciliation matches by amount + type within window or same/adjacent day
    if (existing.status === 'pending') {
      const existTs = getTxnTimestampMs(existing);
      if (existTs && candidate.timestampMs && Math.abs(candidate.timestampMs - existTs) <= 30 * 60 * 1000) {
        return existing;
      }
      if (existing.date === candidate.date) {
        return existing;
      }
    }

    const existTs = getTxnTimestampMs(existing);
    if (existTs && candidate.timestampMs) {
      const delta = Math.abs(candidate.timestampMs - existTs);
      // Outside the deduplication window, keep separate (e.g. two ₹20 coffees 30 mins apart)
      if (delta > windowMs) {
        continue;
      }
      if (merchantsMatch(existMerchant, candidate.merchant)) {
        return existing;
      }
      if ((candIsGeneric || existIsGeneric) && delta <= GENERIC_WINDOW_MS) {
        return existing;
      }
      continue;
    }

    // Fallback when timestamps are date-only (e.g. SMS historical backfill)
    if (existing.date === candidate.date) {
      if (!candIsGeneric && !existIsGeneric && merchantsMatch(existMerchant, candidate.merchant)) {
        return existing;
      }
    }
  }

  return null;
}
