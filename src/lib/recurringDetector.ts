export interface MinimalTx {
  id?: string;
  date: string;
  merchant_clean?: string;
  merchant_raw?: string;
  amount: number;
  amount_paise?: number;
  category?: string;
  type?: 'debit' | 'credit';
  status?: string;
}

export interface RecurringInsight {
  key: string;
  merchant: string;
  category: string;
  avgAmount: number;
  cadence: 'monthly' | 'biweekly' | 'weekly';
  intervalDays: number;
  lastDate: string;
  nextExpectedDate: string;
  daysUntil: number;
  occurrences: number;
  txIds: string[];
}

const RECURRING_KEYWORDS = [
  'rent',
  'wifi',
  'broadband',
  'fiber',
  'jio',
  'airtel',
  'vi ',
  'vodafone',
  'netflix',
  'spotify',
  'prime',
  'hotstar',
  'disney',
  'youtube',
  'icloud',
  'google one',
  'apple',
  'electricity',
  'power',
  'bescom',
  'tata power',
  'water bill',
  'gas',
  'maintenance',
  'emi',
  'loan',
  'insurance',
  'sip',
  'gym',
  'cult',
  'membership',
  'subscription',
];

function normalizeMerchant(tx: MinimalTx): string {
  const raw = (tx.merchant_clean || tx.merchant_raw || '').trim().toLowerCase();
  return raw
    .replace(/\b(upi|paytm|gpay|phonepe|imps|neft|pos|ref|txn|inr)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getAmount(tx: MinimalTx): number {
  if (tx.amount_paise && Number.isFinite(tx.amount_paise)) {
    return Math.abs(tx.amount_paise) / 100;
  }
  return Math.abs(Number(tx.amount || 0));
}

function parseISODate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map((n) => parseInt(n, 10));
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function daysBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

/**
 * Spots repeated UPI/SMS/manual merchants (rent, Wi-Fi, subscriptions, regular EMIs)
 * purely on-device and estimates the next expected charge date.
 */
export function detectRecurringExpenses(txs: MinimalTx[]): {
  insights: RecurringInsight[];
  upcomingSoon: RecurringInsight[];
  recurringTxIds: Set<string>;
} {
  const byMerchant = new Map<string, MinimalTx[]>();
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (const tx of txs) {
    if (tx.status === 'cancelled' || tx.type === 'credit') continue;
    const amt = getAmount(tx);
    if (amt <= 0 || !tx.date) continue;
    const key = normalizeMerchant(tx);
    if (key.length < 3) continue;
    const arr = byMerchant.get(key) || [];
    arr.push(tx);
    byMerchant.set(key, arr);
  }

  const insights: RecurringInsight[] = [];
  const recurringTxIds = new Set<string>();

  for (const [key, list] of Array.from(byMerchant.entries())) {
    const keywordMatch = RECURRING_KEYWORDS.some((kw) => key.includes(kw));
    if (list.length < 2 && !keywordMatch) continue;

    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
    const amounts = sorted.map(getAmount);
    const avgAmount = Math.round(amounts.reduce((s, n) => s + n, 0) / amounts.length);

    let cadence: RecurringInsight['cadence'] = 'monthly';
    let intervalDays = 30;
    let isRegular = false;

    if (sorted.length >= 2) {
      const gaps: number[] = [];
      for (let i = 1; i < sorted.length; i++) {
        const g = daysBetween(parseISODate(sorted[i - 1].date), parseISODate(sorted[i].date));
        if (g >= 4) gaps.push(g);
      }
      if (gaps.length > 0) {
        const avgGap = gaps.reduce((s, g) => s + g, 0) / gaps.length;
        const amountsClose = amounts.every((a) => Math.abs(a - avgAmount) <= Math.max(15, avgAmount * 0.2));
        if (avgGap >= 24 && avgGap <= 38 && (amountsClose || keywordMatch)) {
          cadence = 'monthly';
          intervalDays = Math.round(avgGap);
          isRegular = true;
        } else if (avgGap >= 11 && avgGap <= 18 && amountsClose) {
          cadence = 'biweekly';
          intervalDays = Math.round(avgGap);
          isRegular = true;
        } else if (avgGap >= 5 && avgGap <= 9 && amountsClose) {
          cadence = 'weekly';
          intervalDays = Math.round(avgGap);
          isRegular = true;
        }
      }
    } else if (keywordMatch && avgAmount >= 49) {
      // Single known subscription / rent / utility charge
      cadence = 'monthly';
      intervalDays = 30;
      isRegular = true;
    }

    if (!isRegular) continue;

    const latest = sorted[sorted.length - 1];
    const nextDate = parseISODate(latest.date);
    nextDate.setDate(nextDate.getDate() + intervalDays);
    // Roll forward if already slightly in the past (still within 1 cycle)
    while (daysBetween(today, nextDate) < -3) {
      nextDate.setDate(nextDate.getDate() + intervalDays);
    }

    const daysUntil = daysBetween(today, nextDate);
    const txIds = sorted.map((t) => t.id).filter((id): id is string => Boolean(id));
    for (const id of txIds) recurringTxIds.add(id);

    insights.push({
      key,
      merchant: (latest.merchant_clean || latest.merchant_raw || key).trim(),
      category: latest.category || 'Utilities',
      avgAmount,
      cadence,
      intervalDays,
      lastDate: latest.date,
      nextExpectedDate: toISODate(nextDate),
      daysUntil,
      occurrences: sorted.length,
      txIds,
    });
  }

  insights.sort((a, b) => a.daysUntil - b.daysUntil);
  const upcomingSoon = insights.filter((i) => i.daysUntil >= 0 && i.daysUntil <= 3);

  return { insights, upcomingSoon, recurringTxIds };
}
