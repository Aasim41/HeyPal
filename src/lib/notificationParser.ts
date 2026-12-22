import { toLocalDateStr } from './db';

export interface RawPaymentNotification {
  packageName: string;
  title: string;
  text: string;
  timestamp?: number;
}

export interface ParsedNotificationTransaction {
  amount: number;
  merchant: string;
  date: string; // YYYY-MM-DD local
  type: 'debit' | 'credit';
  sourceApp: string;
  notifHash: string;
  timestampMs: number;
  rawText: string;
}

const PACKAGE_LABELS: Record<string, string> = {
  'com.phonepe.app': 'PhonePe',
  'com.phonepe.app.business': 'PhonePe Business',
  'com.google.android.apps.nbu.paisa.user': 'Google Pay',
  'com.google.android.apps.nbu.paisa.merchant': 'GPay Business',
  'net.one97.paytm': 'Paytm',
  'com.paytm.merchants': 'Paytm Business',
  'in.org.npci.upiapp': 'BHIM',
  'com.dreamplug.androidapp': 'CRED',
  'in.amazon.mShop.android.shopping': 'Amazon Pay',
  'com.naviapp': 'Navi UPI',
  'com.mobikwik_new': 'MobiKwik',
  'com.fampay.in': 'FamPay',
  'money.jupiter': 'Jupiter',
  'com.epifi.paisa': 'Fi Money',
  'indwin.c3.shareapp': 'Slice',
  'money.super.payments': 'Super.money',
  'com.sbi.lotusintouch': 'SBI YONO',
  'com.sbi.SBIFreedomPlus': 'SBI',
  'com.snapwork.hdfc': 'HDFC Bank',
  'com.hdfc.payzapp': 'PayZapp',
  'com.csam.icici.bank.imobile': 'iMobile Pay',
  'com.axis.mobile': 'Axis Bank',
  'com.msf.kbank.mobile': 'Kotak Bank',
  'com.kotak811mobilebankingapp': 'Kotak 811',
  'com.idfcfirstbank.optimus': 'IDFC First',
  'com.bankofbaroda.mconnect': 'Bank of Baroda',
  'com.Version1': 'PNB One',
  'com.canarabank.mobility': 'Canara Bank',
  'com.infrasoft.uboi': 'Union Bank',
  'com.fss.indus': 'IndusInd',
  'com.indusind.indie': 'INDIE',
  'in.yesbank': 'Yes Bank',
};

// Reject promotional, reward, reminder, KYC, OTP, and request push notifications
const NON_TRANSACTIONAL_PATTERNS = [
  /\b(?:win\s+(?:up\s*to|upto)?|scratch\s*card|lucky\s*draw|jackpot|voucher|flat\s*(?:rs\.?|₹)?\s*\d+\s*off|up\s*to\s*(?:rs\.?|₹)|upto\s*(?:rs\.?|₹)|get\s+(?:up\s*to\s*)?(?:rs\.?|₹)?\s*\d+\s*cashback|earn\s+(?:rs\.?|₹)|claim\s+your)\b/i,
  /\b(?:bill\s+(?:is\s+)?due|due\s+(?:on|by)|reminder|upcoming|scheduled|auto-?pay\s+(?:is\s+)?(?:set|created|scheduled|enabled))\b/i,
  /\b(?:requested\s+(?:money|₹|rs)|payment\s+request|collect\s+request|approve\s+(?:the\s+)?payment|tap\s+to\s+pay)\b/i,
  /\b(?:otp|verification\s+code|complete\s+(?:your\s+)?kyc|update\s+kyc|refer\s+(?:and|&)\s+earn|link\s+your\s+rupay|pre-?approved\s+loan|credit\s+score)\b/i,
  /\b(?:failed|declined|unsuccessful|could\s+not\s+be\s+completed|timed\s+out|pending)\b/i,
];

const DEBIT_INDICATORS = [
  /\b(?:you\s+)?paid\b/i,
  /\bsent\b/i,
  /\bdebited\b/i,
  /\bspent\b/i,
  /\bdeducted\b/i,
  /\bwithdrawn\b/i,
  /\bpayment\s+(?:of|to)\b/i,
  /\bcompleted\s+(?:a\s+)?payment\b/i,
  /\btransferred\s+to\b/i,
];

const CREDIT_INDICATORS = [
  /\breceived\b/i,
  /\bcredited\b/i,
  /\bpaid\s+you\b/i,
  /\bsent\s+you\b/i,
  /\bmoney\s+received\b/i,
  /\brefund(?:ed)?\b/i,
  /\bcashback\s+(?:credited|received|added)\b/i,
];

const AMOUNT_PATTERNS = [
  /(?:paid|sent|received|debited|credited|spent|payment\s+of|money\s+received(?:\s*[:=-])?)\s*(?:rs\.?|re\.?|inr\.?|₹)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i,
  /(?:rs\.?|re\.?|inr\.?|₹)\s*([0-9,]+(?:\.[0-9]{1,2})?)\s*(?:paid|sent|received|debited|credited|spent|transferred)/i,
  /(?:rs\.?|re\.?|inr\.?|₹)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i,
];

function hashNotification(pkg: string, combined: string, minuteBucket: number): string {
  let hash = 0;
  const str = `${pkg}|${combined.toLowerCase().trim()}|${minuteBucket}`;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  return `notif_${Math.abs(hash).toString(36)}`;
}

function stripBalanceClauses(text: string): string {
  return text
    .replace(/(?:avl\.?|avbl\.?|avail\.?|available|updated|total)\s*(?:a\/c\s*)?(?:bal(?:ance)?|limit)\s*[:=-]?\s*(?:rs\.?|re\.?|inr\.?|₹)?\s*[0-9,]+(?:\.[0-9]{1,2})?/gi, ' ')
    .replace(/\b(?:bal(?:ance)?)\s*(?:is|:|-)?\s*(?:rs\.?|re\.?|inr\.?|₹)\s*[0-9,]+(?:\.[0-9]{1,2})?/gi, ' ');
}

function extractAmount(combined: string): number | null {
  const cleaned = stripBalanceClauses(combined);
  for (const pat of AMOUNT_PATTERNS) {
    const match = cleaned.match(pat);
    if (match) {
      const val = parseFloat(match[1].replace(/,/g, ''));
      if (!isNaN(val) && val > 0 && val < 10000000) {
        return val;
      }
    }
  }
  return null;
}

function detectType(combined: string): 'debit' | 'credit' | null {
  // Handle "Rahul paid you ₹500" / "Ananya sent you ₹200" before generic "paid"
  if (/\b(?:paid|sent)\s+you\b/i.test(combined) || /\bmoney\s+received\b/i.test(combined)) {
    return 'credit';
  }
  const hasCredit = CREDIT_INDICATORS.some(p => p.test(combined));
  const hasDebit = DEBIT_INDICATORS.some(p => p.test(combined));

  if (hasCredit && !hasDebit) return 'credit';
  if (hasDebit && !hasCredit) return 'debit';
  if (hasCredit && hasDebit) {
    const cIdx = combined.search(/\b(?:received|credited|paid\s+you|sent\s+you|refund(?:ed)?)\b/i);
    const dIdx = combined.search(/\b(?:paid|sent|debited|spent|deducted)\b/i);
    if (cIdx !== -1 && (dIdx === -1 || cIdx < dIdx)) return 'credit';
    return 'debit';
  }
  return null;
}

function cleanExtractedMerchant(raw: string, fallback: string): string {
  const cleaned = raw
    .replace(/\b(?:successful|successfully|completed|via\s+upi|on\s+upi|using\s+.*|from\s+.*account.*|bank\s+a\/c.*|ref(?:\s*no\.?)?.*|utr.*)\b.*$/i, '')
    .replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || cleaned.length < 2 || /^(?:upi|bank|account|a\/c|you)$/i.test(cleaned)) {
    return fallback;
  }
  return cleaned.slice(0, 48);
}

function extractMerchant(combined: string, type: 'debit' | 'credit', appLabel: string): string {
  if (type === 'credit') {
    const beforePaidYou = combined.match(/^([A-Za-z0-9][A-Za-z0-9\s.&'_-]{1,35}?)\s+(?:paid|sent)\s+you\b/i);
    if (beforePaidYou) {
      return cleanExtractedMerchant(beforePaidYou[1], 'Money Received');
    }
    const fromMatch = combined.match(/\bfrom\s+([A-Za-z0-9][A-Za-z0-9\s.&'_-]{1,40}?)(?:\s+(?:to|via|on|in|for|successful|successfully|using|deposited|credited)|[.|!]|$)/i);
    if (fromMatch) {
      return cleanExtractedMerchant(fromMatch[1], 'Money Received');
    }
    return 'Money Received';
  }

  const toMatch = combined.match(/(?:\b(?:to|at)\s+)([A-Za-z0-9][A-Za-z0-9\s.&'_-]{1,40}?)(?:\s+(?:for|via|on|from|successful|successfully|using|is|was|with|paid|debited|spent)|[.|!]|$)/i);
  if (toMatch) {
    return cleanExtractedMerchant(toMatch[1], `${appLabel} Payment`);
  }

  return `${appLabel} Payment`;
}

export function parsePaymentNotification(input: RawPaymentNotification): ParsedNotificationTransaction | null {
  const title = (input.title || '').trim();
  const text = (input.text || '').trim();
  const combined = [title, text].filter(Boolean).join(' | ').replace(/\s+/g, ' ').trim();
  if (!combined) return null;

  for (const rejectPat of NON_TRANSACTIONAL_PATTERNS) {
    if (rejectPat.test(combined)) return null;
  }

  const type = detectType(combined);
  if (!type) return null;

  const amount = extractAmount(combined);
  if (!amount) return null;

  const timestampMs = input.timestamp && input.timestamp > 0 ? input.timestamp : Date.now();
  const appLabel = PACKAGE_LABELS[input.packageName] || 'UPI';
  const merchant = extractMerchant(combined, type, appLabel);
  const date = toLocalDateStr(new Date(timestampMs));
  const minuteBucket = Math.floor(timestampMs / 60000);
  const notifHash = hashNotification(input.packageName, combined, minuteBucket);

  return {
    amount,
    merchant,
    date,
    type,
    sourceApp: appLabel,
    notifHash,
    timestampMs,
    rawText: combined,
  };
}
