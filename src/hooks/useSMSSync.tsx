import { useEffect, useRef, useCallback } from 'react';
import { parseMultipleSMS, ParsedTransaction } from '@/lib/smsParser';
import { parsePaymentNotification, RawPaymentNotification } from '@/lib/notificationParser';
import { parseUpiReceiptText } from '@/lib/upiReceiptParser';
import { findDuplicateTransaction, isGenericMerchantLabel } from '@/lib/dedup';
import { categorize, extractMerchantSignals } from '@/lib/categorizer';
import { normalizeOverrideKey } from '@/lib/learnedCategorizer';
import { cleanMerchantName, normalizeAmount } from '@/lib/cleaner';
import { db, DBTransaction, generateId, nowISO, toLocalDateStr, toPaise, fromPaise, calcEligibleRoundUpPaise } from '@/lib/db';
import { invalidateTransactionCache, isVaultRoundUpEnabled } from '@/lib/api';
import { isAuthenticated, getUser } from '@/lib/auth';
import { parseBillFromSMS, saveTrackedBill } from '@/lib/billTracker';
import { emitDataUpdated } from '@/lib/dataEvents';
import { getMoneySnapshot } from '@/lib/koraStore';
import { syncKoraWidgetSnapshot } from '@/lib/koraWidgetBridge';
import { soundFX } from '@/lib/soundFx';
import toast from 'react-hot-toast';

const SMS_PARSER_VERSION = 'v6';
const SMS_BASELINE_KEY = 'lumina_sms_baseline_ts';

// One-time migration to clean up outdated SMS caches and re-sync cleanly
async function ensureParserMigration(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const currentVersion = localStorage.getItem('lumina_sms_parser_version');
    if (currentVersion === SMS_PARSER_VERSION) return;

    // Reset synced hashes cache to allow full re-sync of past 60 days
    localStorage.removeItem('lumina_synced_sms');
    localStorage.removeItem('lumina_last_sms_sync');
    localStorage.removeItem('lumina_transactions');
    localStorage.removeItem('lumina_summary');
    localStorage.removeItem('lumina_categories');
    localStorage.removeItem('lumina_trends');
    localStorage.setItem('lumina_sms_parser_version', SMS_PARSER_VERSION);

    window.dispatchEvent(new Event('lumina_refresh_data'));
  } catch (e) {
    console.warn('SMS parser migration warning:', e);
  }
}

// Get stored hashes of already-synced SMS to avoid duplicates
function getSyncedHashes(): Set<string> {
  try {
    const stored = localStorage.getItem('lumina_synced_sms');
    if (stored) return new Set(JSON.parse(stored));
  } catch {}
  return new Set();
}

function addSyncedHashes(hashes: string[]) {
  const existing = getSyncedHashes();
  hashes.forEach(h => existing.add(h));
  const arr = Array.from(existing);
  const trimmed = arr.slice(Math.max(0, arr.length - 5000));
  localStorage.setItem('lumina_synced_sms', JSON.stringify(trimmed));
}

function setLastSyncTime(time: number) {
  localStorage.setItem('lumina_last_sms_sync', String(time));
}

async function readSMSMessages(allowPrompt: boolean = false): Promise<Array<{ body: string; sender: string; date: string }>> {
  try {
    const { Capacitor, registerPlugin } = await import('@capacitor/core');
    if (!Capacitor.isNativePlatform()) {
      return []; // Silently return empty on web
    }

    const NativeSms = registerPlugin<any>('NativeSms');

    // Never surprise users with a permission popup during background auto-sync
    if (!allowPrompt && typeof NativeSms.checkPermission === 'function') {
      const check = await NativeSms.checkPermission();
      if (!check?.granted) return [];
    } else if (allowPrompt && typeof NativeSms.requestPermission === 'function') {
      const perm = await NativeSms.requestPermission();
      if (!perm?.granted) return [];
    }

    // Seed baseline to last 7 days on first read so recent bank SMS aren't silently dropped
    let storedBaseline = localStorage.getItem(SMS_BASELINE_KEY);
    if (!storedBaseline) {
      storedBaseline = String(Date.now() - (7 * 24 * 60 * 60 * 1000));
      localStorage.setItem(SMS_BASELINE_KEY, storedBaseline);
    }

    const baselineTs = parseInt(storedBaseline, 10) || (Date.now() - (7 * 24 * 60 * 60 * 1000));
    const sixtyDaysAgo = Date.now() - (60 * 24 * 60 * 60 * 1000);
    const minTimestamp = Math.max(sixtyDaysAgo, baselineTs);

    const result = await NativeSms.getSms({ sinceTimestamp: minTimestamp });
    if (!result || !result.smsList || !Array.isArray(result.smsList)) return [];

    return result.smsList
      .filter((sms: any) => {
        let smsTime = parseInt(sms.date || '0');
        if (smsTime > 0 && smsTime < 1e11) smsTime *= 1000;
        return smsTime >= minTimestamp;
      })
      .map((sms: any) => {
        let smsTime = parseInt(sms.date || '0');
        if (smsTime > 0 && smsTime < 1e11) smsTime *= 1000;
        if (!smsTime || isNaN(smsTime)) smsTime = Date.now();
        return {
          body: sms.body || '',
          sender: sms.address || '',
          date: toLocalDateStr(new Date(smsTime)),
        };
      });
  } catch (e) {
    console.warn('SMS read failed (permission likely denied):', e);
    return [];
  }
}

async function readPendingNotifications(): Promise<RawPaymentNotification[]> {
  try {
    const { Capacitor, registerPlugin } = await import('@capacitor/core');
    if (!Capacitor.isNativePlatform()) return [];
    const NativeNotification = registerPlugin<any>('NativeNotification');
    const res = await NativeNotification.drainPendingNotifications();
    return Array.isArray(res?.notifications) ? res.notifications : [];
  } catch {
    return [];
  }
}

export async function isNotificationAccessEnabled(): Promise<boolean> {
  try {
    const { Capacitor, registerPlugin } = await import('@capacitor/core');
    if (!Capacitor.isNativePlatform()) return false;
    const NativeNotification = registerPlugin<any>('NativeNotification');
    const res = await NativeNotification.isEnabled();
    return Boolean(res?.enabled);
  } catch {
    return false;
  }
}

export async function openNotificationAccessSettings(): Promise<boolean> {
  try {
    const { Capacitor, registerPlugin } = await import('@capacitor/core');
    if (!Capacitor.isNativePlatform()) return false;
    const NativeNotification = registerPlugin<any>('NativeNotification');
    await NativeNotification.openSettings();
    return true;
  } catch {
    return false;
  }
}

interface IncomingParsedEvent {
  amount: number;
  merchant: string;
  date: string;
  type: 'debit' | 'credit';
  hash: string;
  rawBody: string;
  source: 'auto_sms' | 'auto_notification' | 'receipt_share';
  timestampMs?: number;
}

async function syncTransactions(events: IncomingParsedEvent[]): Promise<{
  syncedCredits: number;
  syncedDebits: number;
  totalCreditAmount: number;
  totalDebitAmount: number;
  lastCreditMerchant: string;
  lastDebitMerchant: string;
  lastCategory: string;
}> {
  // 1. Fetch all current transactions and tracked subscriptions from IndexedDB in ONE parallel read
  const [allExistingTxns, subs] = await Promise.all([
    db.transactions.toArray(),
    db.subscriptions.toArray(),
  ]);
  const existingHashes = new Set(allExistingTxns.map(t => t.sms_hash).filter(Boolean));
  const cachedHashes = getSyncedHashes();

  // Filter parsed events to only those not already logged by hash
  const newTransactions = events.filter(t => !existingHashes.has(t.hash) && !cachedHashes.has(t.hash));

  if (newTransactions.length === 0) {
    return {
      syncedCredits: 0,
      syncedDebits: 0,
      totalCreditAmount: 0,
      totalDebitAmount: 0,
      lastCreditMerchant: '',
      lastDebitMerchant: '',
      lastCategory: '',
    };
  }

  // Build lookup of past confirmed merchant categories & tracked subscriptions
  const merchantCatCounts = new Map<string, Map<string, number>>();
  for (const existing of allExistingTxns) {
    if (!existing.category || existing.category === 'Miscellaneous' || ['SecretVault', 'SecretVault_Processed'].includes(existing.category)) {
      continue;
    }
    const sig = extractMerchantSignals(existing.merchant_clean || existing.merchant_raw || '');
    for (const rawKey of [existing.merchant_clean, existing.merchant_raw, sig.cleaned, sig.vpaStem]) {
      const key = normalizeOverrideKey(rawKey || '');
      if (!key) continue;
      let counts = merchantCatCounts.get(key);
      if (!counts) {
        counts = new Map();
        merchantCatCounts.set(key, counts);
      }
      counts.set(existing.category, (counts.get(existing.category) || 0) + 1);
    }
  }
  const knownMerchantCategories = new Map<string, string>();
  merchantCatCounts.forEach((counts, key) => {
    let bestCat = '';
    let bestCount = 0;
    counts.forEach((c, cat) => {
      if (c > bestCount) {
        bestCount = c;
        bestCat = cat;
      }
    });
    if (bestCat) knownMerchantCategories.set(key, bestCat);
  });
  const subscriptionMerchants = new Set<string>(
    subs.map(s => normalizeOverrideKey(s.merchant)).filter(Boolean)
  );

  // Pre-index pending transactions for O(1) matching
  const pendingTxns = allExistingTxns.filter(t => t.status === 'pending');
  const pendingUpdates: Array<{ id: string; changes: any }> = [];

  // Pre-index existing non-cancelled transactions for cross-source deduplication
  const existingKeySet = new Set(
    allExistingTxns
      .filter(t => t.status !== 'cancelled')
      .map(t => `${t.date}_${t.amount}_${(t.merchant_clean || '').toLowerCase().trim()}`)
  );

  let userId: string | undefined;
  try {
    const cachedUser = getUser();
    if (cachedUser?.id) {
      userId = cachedUser.id;
    } else {
      const dbUser = await db.users.toCollection().first();
      if (dbUser?.id) userId = dbUser.id;
    }
  } catch {}

  const txnsToInsert: DBTransaction[] = [];
  const newlySyncedHashes: string[] = [];

  let syncedCredits = 0;
  let syncedDebits = 0;
  let totalCreditAmount = 0;
  let totalDebitAmount = 0;
  let lastCreditMerchant = '';
  let lastDebitMerchant = '';
  let lastCategory = '';

  for (const txn of newTransactions) {
    // A. Reconcile with pending manual/UPI payment
    const pendingIdx = pendingTxns.findIndex(p => Math.abs(p.amount - txn.amount) < 0.01);
    if (pendingIdx !== -1) {
      const matchedPending = pendingTxns[pendingIdx];
      pendingTxns.splice(pendingIdx, 1);
      if (matchedPending.id) {
        pendingUpdates.push({
          id: matchedPending.id,
          changes: {
            status: 'confirmed',
            sms_hash: txn.hash,
            merchant_raw: txn.merchant || matchedPending.merchant_raw,
          }
        });
        localStorage.removeItem('lumina_pending_payment');
        newlySyncedHashes.push(txn.hash);
        if (txn.type === 'credit') {
          syncedCredits++;
          totalCreditAmount += txn.amount;
        } else {
          syncedDebits++;
          totalDebitAmount += txn.amount;
        }
        continue;
      }
    }

    // B. Cross-source deduplication (Quick Pay, Push Notification, Bank SMS)
    const cleanMerchant = cleanMerchantName(txn.merchant);
    const normAmount = normalizeAmount(txn.amount);
    const duplicate = findDuplicateTransaction(
      {
        amount: normAmount,
        date: txn.date,
        merchant: cleanMerchant,
        type: txn.type,
        timestampMs: txn.timestampMs,
        smsHash: txn.hash,
        source: txn.source,
      },
      [...allExistingTxns, ...txnsToInsert]
    );

    if (duplicate) {
      if (
        duplicate.id &&
        isGenericMerchantLabel(duplicate.merchant_clean || duplicate.merchant_raw) &&
        !isGenericMerchantLabel(cleanMerchant)
      ) {
        const betterCategory = categorize(txn.merchant, txn.type, txn.rawBody, {
          amount: txn.amount,
          knownMerchantCategories,
          subscriptionMerchants,
        });
        pendingUpdates.push({
          id: duplicate.id,
          changes: {
            merchant_raw: txn.merchant,
            merchant_clean: cleanMerchant,
            category: betterCategory,
          },
        });
        duplicate.merchant_raw = txn.merchant;
        duplicate.merchant_clean = cleanMerchant;
      }
      newlySyncedHashes.push(txn.hash);
      continue;
    }

    const dedupeKey = `${txn.date}_${txn.amount}_${cleanMerchant.toLowerCase().trim()}`;
    if (cleanMerchant !== 'Upi Payment' && cleanMerchant !== 'Money Received' && existingKeySet.has(dedupeKey)) {
      newlySyncedHashes.push(txn.hash);
      continue;
    }
    existingKeySet.add(dedupeKey);

    const category = categorize(txn.merchant, txn.type, txn.rawBody, {
      amount: txn.amount,
      knownMerchantCategories,
      subscriptionMerchants,
    });

    txnsToInsert.push({
      id: generateId(),
      user_id: userId,
      sms_hash: txn.hash,
      date: txn.date,
      merchant_raw: txn.merchant,
      merchant_clean: cleanMerchant,
      amount: normAmount,
      amount_paise: toPaise(normAmount),
      status: 'confirmed',
      currency: 'INR',
      category,
      type: txn.type,
      source: txn.source,
      created_at: txn.timestampMs ? new Date(txn.timestampMs).toISOString() : nowISO(),
    });

    newlySyncedHashes.push(txn.hash);

    if (txn.type === 'credit') {
      syncedCredits++;
      totalCreditAmount += normAmount;
      lastCreditMerchant = cleanMerchant;
      lastCategory = category;
    } else {
      syncedDebits++;
      totalDebitAmount += normAmount;
      lastDebitMerchant = cleanMerchant;
      lastCategory = category;
    }
  }

  // C. Atomic batch write to Dexie
  if (txnsToInsert.length > 0) {
    // Also queue anonymous spare-change round-ups for real SMS expenses
    const vaultRoundUpTxns: DBTransaction[] = [];
    if (isVaultRoundUpEnabled()) {
      for (const realTxn of txnsToInsert) {
        if (realTxn.type === 'debit' && !['Savings', 'SecretVault', 'SecretVault_Processed'].includes(realTxn.category)) {
          const roundUpPaise = calcEligibleRoundUpPaise(realTxn.amount);
          const roundUp = fromPaise(roundUpPaise);
          if (roundUpPaise > 0 && roundUpPaise < 1000) {
            vaultRoundUpTxns.push({
              id: generateId(),
              user_id: userId,
              sms_hash: `roundup_${realTxn.id}`,
              date: realTxn.date,
              merchant_raw: 'Spare Change Round-Up',
              merchant_clean: 'Spare Change Stash',
              amount: roundUp,
              amount_paise: roundUpPaise,
              currency: 'INR',
              category: 'SecretVault',
              type: 'debit',
              source: 'auto_roundup',
              created_at: nowISO(),
            });
          }
        }
      }
    }
    await db.transactions.bulkAdd([...txnsToInsert, ...vaultRoundUpTxns]);
  }

  // D. Update reconciled pending items
  if (pendingUpdates.length > 0) {
    await Promise.all(pendingUpdates.map(u => db.transactions.update(u.id, u.changes)));
  }

  if (newlySyncedHashes.length > 0) {
    addSyncedHashes(newlySyncedHashes);
  }

  // Invalidate UI caches and notify all components in ONE broadcast
  if (typeof window !== 'undefined' && (txnsToInsert.length > 0 || pendingUpdates.length > 0)) {
    invalidateTransactionCache();
  }

  setLastSyncTime(Date.now());

  return {
    syncedCredits,
    syncedDebits,
    totalCreditAmount,
    totalDebitAmount,
    lastCreditMerchant,
    lastDebitMerchant,
    lastCategory,
  };
}

export function useSMSSync(onSyncComplete?: (count: number) => void) {
  const isSyncing = useRef(false);
  const lastSyncTimestampRef = useRef<number>(0);

  const doSync = useCallback(async (isManual: boolean = false) => {
    if (isSyncing.current) return;
    if (!isAuthenticated()) return;

    // Debounce automated sync calls within 3 seconds to avoid duplicate processing
    const now = Date.now();
    if (!isManual && (now - lastSyncTimestampRef.current) < 3000) {
      return;
    }
    lastSyncTimestampRef.current = now;

    isSyncing.current = true;
    let toastId: string | undefined;

    if (isManual) {
      toastId = toast.loading('Scanning SMS for transactions...');
    }

    try {
      // Ensure one-time migration to clean up outdated caches
      await ensureParserMigration();

      const [messages, rawNotifs] = await Promise.all([
        readSMSMessages(isManual),
        readPendingNotifications(),
      ]);

      // Detect credit card and utility bill statements
      for (const msg of messages) {
        try {
          const bill = parseBillFromSMS(msg.body);
          if (bill) {
            saveTrackedBill(bill);
          }
        } catch {}
      }

      const parsedSms: IncomingParsedEvent[] = parseMultipleSMS(messages).map((s: ParsedTransaction) => ({
        amount: s.amount,
        merchant: s.merchant,
        date: s.date,
        type: s.type,
        hash: s.smsHash,
        rawBody: s.rawBody,
        source: 'auto_sms' as const,
      }));

      const parsedNotifs: IncomingParsedEvent[] = [];
      for (const rawNotif of rawNotifs) {
        const p = parsePaymentNotification(rawNotif);
        if (p) {
          parsedNotifs.push({
            amount: p.amount,
            merchant: p.merchant,
            date: p.date,
            type: p.type,
            hash: p.notifHash,
            rawBody: p.rawText,
            source: 'auto_notification',
            timestampMs: p.timestampMs,
          });
        }
      }

      // Process instant UPI push notifications first, then SMS so cross-source dedup prefers rich notification merchants
      const parsed = [...parsedNotifs, ...parsedSms];
      if (parsed.length === 0) {
        if (isManual) {
          toast.dismiss(toastId);
          toast.success('All transactions are up to date');
        }
        isSyncing.current = false;
        return;
      }

      const {
        syncedCredits,
        syncedDebits,
        totalCreditAmount,
        totalDebitAmount,
        lastCreditMerchant,
        lastDebitMerchant,
      } = await syncTransactions(parsed);

      const totalCount = syncedCredits + syncedDebits;

      if (isManual) {
        toast.dismiss(toastId);
      }

      if (totalCount > 0) {
        soundFX.playChaChing();
        const snap = await getMoneySnapshot().catch(() => null);
        const cur = snap?.currency || '₹';
        const leftToday = snap && snap.dailySafeLimit > 0 ? Math.max(0, snap.dailySafeLimit - snap.todaySpent) : 0;
        const budgetSuffix = snap
          ? snap.dailySafeLimit > 0
            ? ` · Spent today: ${cur}${snap.todaySpent.toLocaleString('en-IN')} · Safe left: ${cur}${leftToday.toLocaleString('en-IN')} (${cur}${snap.dailySafeLimit.toLocaleString('en-IN')}/day)`
            : ` · Spent today: ${cur}${snap.todaySpent.toLocaleString('en-IN')}`
          : '';

        let notificationTitle = 'Transactions Tracked';
        let notificationBody = `Synced ${totalCount} new transaction${totalCount > 1 ? 's' : ''}.${budgetSuffix}`;

        if (syncedCredits > 0 && syncedDebits === 0) {
          notificationTitle = 'Money Received';
          notificationBody = `₹${totalCreditAmount.toLocaleString('en-IN')} credited from ${lastCreditMerchant || 'UPI/Bank'}${budgetSuffix}`;
          toast.success(notificationBody, { duration: 4500 });
        } else if (syncedDebits > 0 && syncedCredits === 0) {
          notificationTitle = 'Expense Tracked';
          notificationBody = `₹${totalDebitAmount.toLocaleString('en-IN')} spent at ${lastDebitMerchant || 'merchant'}${budgetSuffix}`;
          toast.success(notificationBody, { duration: 4500 });
        } else {
          notificationTitle = 'Cash Flow Updated';
          notificationBody = `+₹${totalCreditAmount.toLocaleString('en-IN')} inflow (${syncedCredits}) & -₹${totalDebitAmount.toLocaleString('en-IN')} outflow (${syncedDebits})${budgetSuffix}`;
          toast.success(notificationBody, { duration: 4500 });
        }

        // Coordinate system notification with native SmsReceiver (deterministic slot 5001)
        try {
          const { Capacitor } = await import('@capacitor/core');
          if (Capacitor.isNativePlatform()) {
            const { LocalNotifications } = await import('@capacitor/local-notifications');
            if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
              try {
                await LocalNotifications.cancel({ notifications: [{ id: 5001 }] });
              } catch {}
            } else {
              await LocalNotifications.schedule({
                notifications: [
                  {
                    title: notificationTitle,
                    body: notificationBody,
                    id: 5001,
                    smallIcon: 'ic_stat_heypal',
                  },
                ],
              });
            }
          }
        } catch {}

        await syncKoraWidgetSnapshot().catch(() => {});
        emitDataUpdated('money');
        if (onSyncComplete) onSyncComplete(totalCount);
      } else if (isManual) {
        toast.success('All transactions are up to date');
      }
    } catch (e: any) {
      console.warn('SMS sync error:', e);
      if (isManual) {
        toast.dismiss(toastId);
        toast.error('Could not sync SMS. Make sure SMS permission is allowed in Android Settings.');
      }
    } finally {
      isSyncing.current = false;
    }
  }, [onSyncComplete]);

  // Commits receipts already logged silently in the background by ReceiptShareActivity into Dexie
  const handledShareHashesRef = useRef<Set<string>>(new Set());

  const processNativeReceiptItems = useCallback(async (items: any[]) => {
    if (!Array.isArray(items) || items.length === 0) return;
    if (!isAuthenticated()) return;

    const events: IncomingParsedEvent[] = [];
    for (const item of items) {
      if (!item) continue;
      // Support both pre-parsed native receipt records and legacy raw OCR payloads
      if (typeof item.amount === 'number' && item.amount > 0 && typeof item.merchant === 'string') {
        const h = typeof item.hash === 'string' && item.hash ? item.hash : `rcpt_${Date.now()}`;
        if (handledShareHashesRef.current.has(h)) continue;
        handledShareHashesRef.current.add(h);
        events.push({
          amount: item.amount,
          merchant: item.merchant,
          date: item.date || toLocalDateStr(new Date(item.timestamp || Date.now())),
          type: item.type === 'credit' ? 'credit' : 'debit',
          hash: h,
          rawBody: item.rawText || item.merchant,
          source: 'receipt_share',
          timestampMs: typeof item.timestamp === 'number' ? item.timestamp : Date.now(),
        });
        continue;
      }

      const ocrText = typeof item.ocrText === 'string' ? item.ocrText : '';
      const sharedText = typeof item.sharedText === 'string' ? item.sharedText : '';
      const ts = typeof item.timestamp === 'number' && item.timestamp > 0 ? item.timestamp : Date.now();
      const parsed = parseUpiReceiptText(ocrText, sharedText, ts, typeof item.heroAmount === 'number' ? item.heroAmount : null);
      if (!parsed || parsed.status === 'failed' || !parsed.amount || !parsed.merchant) continue;
      if (handledShareHashesRef.current.has(parsed.receiptHash)) continue;
      handledShareHashesRef.current.add(parsed.receiptHash);
      events.push({
        amount: parsed.amount,
        merchant: parsed.merchant,
        date: parsed.date,
        type: parsed.type,
        hash: parsed.receiptHash,
        rawBody: parsed.rawText,
        source: 'receipt_share',
        timestampMs: parsed.timestampMs,
      });
    }

    if (events.length === 0) return;

    try {
      const res = await syncTransactions(events);
      const total = res.syncedCredits + res.syncedDebits;
      await syncKoraWidgetSnapshot().catch(() => {});
      if (total > 0) {
        emitDataUpdated('money');
        if (onSyncComplete) onSyncComplete(total);
      }
    } catch (err) {
      console.warn('Native receipt queue sync failed:', err);
    }
  }, [onSyncComplete]);

  // Sync automatically on app open once onboarding is complete
  useEffect(() => {
    const timer = setTimeout(() => {
      if (typeof window !== 'undefined' && isAuthenticated()) {
        doSync(false);
      }
    }, 1200);

    return () => clearTimeout(timer);
  }, [doSync]);

  // Background sync: re-sync every 15 minutes
  useEffect(() => {
    const interval = setInterval(() => {
      if (typeof window !== 'undefined' && isAuthenticated()) {
        doSync(false);
      }
    }, 15 * 60 * 1000);

    return () => clearInterval(interval);
  }, [doSync]);

  // Sync when app comes back to foreground
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && typeof window !== 'undefined' && isAuthenticated()) {
        doSync(false);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [doSync]);

  // Real-time automatic SMS, UPI Push Notification, and 1-click Receipt Share listeners
  useEffect(() => {
    let smsHandle: any = null;
    let notifHandle: any = null;
    let receiptHandle: any = null;
    let isCancelled = false;

    const drainReceipts = async () => {
      try {
        const { Capacitor, registerPlugin } = await import('@capacitor/core');
        if (!Capacitor.isNativePlatform()) return;
        const NativeReceiptShare = registerPlugin<any>('NativeReceiptShare');
        const res = await NativeReceiptShare.drainPendingReceipts();
        if (!isCancelled && Array.isArray(res?.receipts) && res.receipts.length > 0) {
          await processNativeReceiptItems(res.receipts);
        }
      } catch {}
    };

    (async () => {
      try {
        const { Capacitor, registerPlugin } = await import('@capacitor/core');
        if (Capacitor.isNativePlatform()) {
          const NativeSms = registerPlugin<any>('NativeSms');
          smsHandle = await NativeSms.addListener('smsReceived', () => {
            if (!isCancelled) {
              doSync(false);
            }
          });

          const NativeNotification = registerPlugin<any>('NativeNotification');
          notifHandle = await NativeNotification.addListener('upiNotificationReceived', () => {
            if (!isCancelled) {
              doSync(false);
            }
          });

          const NativeReceiptShare = registerPlugin<any>('NativeReceiptShare');
          receiptHandle = await NativeReceiptShare.addListener('receiptShared', (payload: any) => {
            if (!isCancelled && payload) {
              processNativeReceiptItems([payload]);
            }
          });

          await drainReceipts();
        }
      } catch (err) {
        console.warn('Real-time auto-tracking listener setup:', err);
      }
    })();

    const onVisReceipt = () => {
      if (document.visibilityState === 'visible' && !isCancelled) {
        drainReceipts();
      }
    };
    document.addEventListener('visibilitychange', onVisReceipt);

    return () => {
      isCancelled = true;
      document.removeEventListener('visibilitychange', onVisReceipt);
      if (smsHandle && typeof smsHandle.remove === 'function') {
        smsHandle.remove();
      }
      if (notifHandle && typeof notifHandle.remove === 'function') {
        notifHandle.remove();
      }
      if (receiptHandle && typeof receiptHandle.remove === 'function') {
        receiptHandle.remove();
      }
    };
  }, [doSync, processNativeReceiptItems]);

  // Enable READ_SMS permission and anchor baseline to last 7 days so recent bank SMS sync immediately
  const enableSMSPermission = useCallback(async (): Promise<boolean> => {
    try {
      const { Capacitor, registerPlugin } = await import('@capacitor/core');
      if (!Capacitor.isNativePlatform()) {
        localStorage.setItem(SMS_BASELINE_KEY, String(Date.now() - (7 * 24 * 60 * 60 * 1000)));
        return true;
      }
      const NativeSms = registerPlugin<any>('NativeSms');
      let granted = false;
      if (typeof NativeSms.requestPermission === 'function') {
        const res = await NativeSms.requestPermission();
        granted = Boolean(res?.granted);
      } else {
        await NativeSms.getSms();
        granted = true;
      }
      if (granted && !localStorage.getItem(SMS_BASELINE_KEY)) {
        localStorage.setItem(SMS_BASELINE_KEY, String(Date.now() - (7 * 24 * 60 * 60 * 1000)));
      }
      return granted;
    } catch {
      return false;
    }
  }, []);

  return {
    syncNow: (isManual: boolean = true) => doSync(isManual),
    enableSMSPermission,
  };
}
