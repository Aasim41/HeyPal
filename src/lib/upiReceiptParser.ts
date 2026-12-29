import { toLocalDateStr } from './db';

export interface ParsedReceiptShare {
  status: 'parsed' | 'failed';
  amount?: number;
  merchant?: string;
  date: string;
  type: 'debit' | 'credit';
  utr?: string;
  receiptHash: string;
  timestampMs: number;
  rawText: string;
}

const FAILED_RECEIPT_PATTERN = /\b(?:payment\s+failed|transaction\s+failed|declined|unsuccessful|could\s+not\s+be\s+completed|timed\s+out)\b/i;

const UTR_PATTERNS = [
  /(?:upi\s*(?:transaction|txn)\s*id|utr(?:\s*no\.?)?|upi\s*ref(?:\s*no\.?)?|ref(?:erence)?\s*(?:no\.?|id)|refno)[:\s#-]*\n?\s*([0-9]{10,16}|[A-Za-z][A-Za-z0-9]{9,24})/i,
  /\bUPI[:/-]([0-9]{10,16})\b/i,
];

// Handles real ₹ plus common Google ML Kit Latin OCR misreads (?, €, £, ¥, §, •, *, ~, Z, R, F, T, t, I)
const CURRENCY_AMOUNT_PATTERNS = [
  /(?:₹|rs\.?|re\.?|inr\.?|\?|€|£|¥|§)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i,
  /(?:you\s+paid|paid|sent|received|amount|total|debited|credited)\s*[:=-]?\s*(?:₹|rs\.?|re\.?|inr\.?|\?|€|£|¥|§|•|\*|~)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)\b/i,
];

const HERO_LINE_PATTERN = /^(?:₹|rs\.?|re\.?|inr\.?|\?|€|£|¥|§|•|\*|~|\||[ZRFTtI])?\s*([0-9]{1,6}(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?)$/i;
const IGNORE_AMOUNT_LINE = /\b(?:utr|ref|txn|transaction|id|bal|balance|otp|phone|mobile|time|am|pm|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|202[0-9]|203[0-5])\b/i;

const IGNORE_MERCHANT_LINE = /^(?:to|from|paid\s+to|sent\s+to|received\s+from|paying|completed|successful|payment\s+successful|transaction\s+successful|paid\s+successfully|payment\s+complete|debited\s+from|credited\s+to|upi\s+transaction\s+id|google\s+transaction\s+id|transaction\s+id|upi\s+id|utr|ref.*|banking\s+name.*|verified\s+name.*|receiver\s+name.*|merchant\s+name.*|powered\s+by.*|share.*|check\s+balance|split\s+expense|pay\s+again|done|view\s+details|send\s+again|google\s+pay|gpay|phonepe|paytm|bhim|cred|amazon\s+pay|debited|credited|account|wallet|savings\s+account|primary\s+account)$/i;
const BANK_NAME_PATTERN = /^(?:hdfc|sbi|state\s+bank|icici|axis|kotak|pnb|canara|bob|bank\s+of\s+baroda|idfc|indusind|yes|union|federal|bandhan|rbl|paytm\s+payments|airtel\s+payments)(?:\s+bank.*)?$/i;
const BANKING_NAME_LABEL = /^(?:banking|verified|receiver|beneficiary|merchant)\s+name\s*[:=-]?\s*(.*)$/i;

export function extractUtrFromText(text: string): string | undefined {
  if (!text) return undefined;
  for (const pat of UTR_PATTERNS) {
    const m = text.match(pat);
    if (m && m[1]) {
      const cleaned = m[1].trim().toUpperCase();
      if (cleaned.length >= 8 && cleaned.length <= 24) {
        return cleaned;
      }
    }
  }
  return undefined;
}

function hashReceipt(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) - hash) + seed.charCodeAt(i);
    hash |= 0;
  }
  return `rcpt_${Math.abs(hash).toString(36)}`;
}

export function parseAmountToken(raw: string): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/,/g, '').trim();
  const intPart = cleaned.includes('.') ? cleaned.slice(0, cleaned.indexOf('.')) : cleaned;
  if (intPart.length > 6) return null;
  const val = parseFloat(cleaned);
  if (isNaN(val) || val <= 0 || val >= 500000) return null;
  if (!cleaned.includes('.') && /^\d{4}$/.test(cleaned) && val >= 2020 && val <= 2035) return null;
  return val;
}

function parseReceiptAmount(lines: string[], fullText: string, heroAmount?: number | null): number | null {
  // 1. Explicit currency symbol (or ML Kit misread ₹ glyph) anywhere in text (skip balance/limit/cashback offers)
  const sanitized = fullText
    .replace(/(?:avl\.?|available|closing|updated)\s*(?:a\/c\s*)?bal(?:ance)?[:\s-]*(?:rs\.?|inr\.?|₹)?\s*[0-9,]+(?:\.[0-9]{1,2})?/gi, ' ')
    .replace(/\b(?:win|upto|up\s*to|cashback|reward|scratch|limit)\s*(?:of\s*)?(?:₹|rs\.?|inr\.?)?\s*[0-9,]+(?:\.[0-9]{1,2})?/gi, ' ');

  for (const pat of CURRENCY_AMOUNT_PATTERNS) {
    const m = sanitized.match(pat);
    if (m && m[1]) {
      const val = parseAmountToken(m[1]);
      if (val) return val;
    }
  }

  // 2. Visually largest (hero font-size) numeric line passed from native ML Kit bounding boxes
  if (typeof heroAmount === 'number' && heroAmount > 0 && heroAmount < 500000) {
    return heroAmount;
  }

  // 3. Fallback for standalone hero line near UPI context (handles Z150, F150, T150, ?150, 150.00, 1,250)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (IGNORE_AMOUNT_LINE.test(line)) continue;
    const standalone = line.match(HERO_LINE_PATTERN);
    if (!standalone) continue;
    const val = parseAmountToken(standalone[1]);
    if (!val) continue;

    const prevLine = lines[i - 1] || '';
    const nextLine = lines[i + 1] || '';
    const nearContext = `${prevLine} ${nextLine}`;
    if (/\b(?:paid|to|completed|successful|received|from|debited|@|upi|bank)\b/i.test(nearContext) || standalone[1].includes('.')) {
      return val;
    }
  }

  // 4. Last resort: clean standalone hero-like numeric line anywhere on the receipt
  for (const line of lines) {
    if (IGNORE_AMOUNT_LINE.test(line)) continue;
    const standalone = line.trim().match(HERO_LINE_PATTERN);
    if (!standalone) continue;
    const val = parseAmountToken(standalone[1]);
    if (val) return val;
  }

  return null;
}

function cleanMerchantLine(raw: string): string {
  return raw
    .replace(/\([^)]*@[^)]*\)/g, ' ')
    .replace(/\b[A-Za-z0-9._-]+@[A-Za-z0-9._-]+\b/g, ' ')
    .replace(/^(?:paid\s+to|sent\s+to|paying\s+to|received\s+from|to|from)[:\s-]+/i, '')
    .replace(/\b(?:banking\s+name\s*[:=-]?|verified\s+name\s*[:=-]?|receiver\s+name\s*[:=-]?|merchant\s+name\s*[:=-]?|upi\s+id\s*[:=-]?)\b/gi, '')
    .replace(/^[•*·|\-–—:,.\s]+|[•*·|\-–—:,.\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48);
}

function toTitleCaseIfShouting(s: string): string {
  const letters = s.replace(/[^A-Za-z]/g, '');
  if (letters.length < 3 || letters !== letters.toUpperCase()) return s;
  return s
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function isGoodMerchantCandidate(c: string): boolean {
  if (!c || c.length < 3) return false;
  if (c.includes('@')) return false;
  if (/^[₹0-9?*•€£¥§]/.test(c)) return false;
  if (/\b(?:202[0-9]|203[0-5]|am|pm|a\/c|account|xx\d+|xxxx)\b/i.test(c)) return false;
  if (/^upi\s+id/i.test(c)) return false;
  if (IGNORE_MERCHANT_LINE.test(c)) return false;
  if (BANK_NAME_PATTERN.test(c)) return false;
  return c.replace(/[^A-Za-z]/g, '').length >= 3;
}

function formatVpaFallback(handle: string): string {
  const h = handle.trim().toLowerCase();
  if (h.startsWith('paytmqr') || h.startsWith('paytm.')) return 'Paytm Merchant';
  if (h.startsWith('bharatpe')) return 'BharatPe Merchant';
  if (/^q\d{6,}$/.test(h) || h.startsWith('phonepe')) return 'PhonePe Merchant';
  if (h.startsWith('gpay')) return 'Google Pay Merchant';
  if (h.startsWith('razorpay') || h.startsWith('rzp')) return 'Razorpay Merchant';
  if (h.startsWith('cashfree')) return 'Cashfree Merchant';
  if (/^\d{6,}$/.test(h)) return 'UPI Payment';

  const stem = handle
    .replace(/\d{3,}$/, '')
    .replace(/[._-]+/g, ' ')
    .replace(/\b(?:upi|pay)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (stem.length >= 3 && !/^\d+$/.test(stem)) {
    return toTitleCaseIfShouting(stem.toUpperCase());
  }
  return 'UPI Payment';
}

function extractReceiptMerchant(lines: string[], fullText: string, type: 'debit' | 'credit'): string {
  // 1. Highest priority: explicit "Banking name:", "Verified name:", "Merchant name:"
  for (let i = 0; i < lines.length; i++) {
    const bm = lines[i].trim().match(BANKING_NAME_LABEL);
    if (bm) {
      const inlineName = cleanMerchantLine(bm[1] || '');
      if (isGoodMerchantCandidate(inlineName)) return toTitleCaseIfShouting(inlineName);
      if (lines[i + 1]) {
        const nextName = cleanMerchantLine(lines[i + 1]);
        if (isGoodMerchantCandidate(nextName)) return toTitleCaseIfShouting(nextName);
      }
    }
  }

  // 2. Inline "Paid to <Name>" / "Sent to <Name>" / "To <Name>" (strictly rejects UPI IDs & banks)
  const inlinePat =
    type === 'credit'
      ? /^(?:received\s+from|from)\s*[:=-]?\s*(.+)$/i
      : /^(?:paid\s+to|sent\s+to|paying\s+to|to)\s*[:=-]?\s*(.+)$/i;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].trim().match(inlinePat);
    if (m && m[1]) {
      const cand = cleanMerchantLine(m[1]);
      if (isGoodMerchantCandidate(cand)) return toTitleCaseIfShouting(cand);
    }
  }

  // 3. Label line ("Paid to" / "To:" / "Received from") followed by name on next 1-2 lines
  for (let i = 0; i < lines.length; i++) {
    if (/^(?:paid\s+to|sent\s+to|to|paying|received\s+from|from)[:\s]*$/i.test(lines[i].trim())) {
      for (let offset = 1; offset <= 2 && i + offset < lines.length; offset++) {
        const cand = cleanMerchantLine(lines[i + offset]);
        if (isGoodMerchantCandidate(cand)) return toTitleCaseIfShouting(cand);
      }
    }
  }

  // 4. Line immediately BEFORE a UPI ID line (common on PhonePe / Paytm / GPay / BHIM receipts)
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.includes('@') || /^upi\s+id/i.test(line)) {
      for (let back = 1; back <= 2 && i - back >= 0; back++) {
        const cand = cleanMerchantLine(lines[i - back]);
        if (isGoodMerchantCandidate(cand)) return toTitleCaseIfShouting(cand);
      }
    }
  }

  // 5. Smart VPA fallback (maps QR aggregators cleanly; never emits raw @bank or phone numbers)
  const vpaMatch = fullText.match(/\b([a-zA-Z0-9._-]{2,30})@[a-zA-Z]{2,15}\b/);
  if (vpaMatch && vpaMatch[1]) {
    return formatVpaFallback(vpaMatch[1]);
  }

  return type === 'credit' ? 'Money Received' : 'UPI Payment';
}

export function parseUpiReceiptText(
  ocrText: string,
  sharedText: string = '',
  timestampMs: number = Date.now(),
  heroAmount?: number | null
): ParsedReceiptShare | null {
  const fullText = [ocrText, sharedText].filter(Boolean).join('\n').trim();
  if (!fullText && !(typeof heroAmount === 'number' && heroAmount > 0)) return null;

  const date = toLocalDateStr(new Date(timestampMs));
  const utr = extractUtrFromText(fullText);

  if (FAILED_RECEIPT_PATTERN.test(fullText)) {
    return {
      status: 'failed',
      date,
      type: 'debit',
      utr,
      receiptHash: utr ? `utr_${utr}` : hashReceipt(fullText),
      timestampMs,
      rawText: fullText,
    };
  }

  const lines = fullText
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);

  const type: 'debit' | 'credit' =
    /\b(?:received\s+from|paid\s+you|money\s+received|credited\s+to)\b/i.test(fullText) &&
    !/\bpaid\s+to\b/i.test(fullText)
      ? 'credit'
      : 'debit';

  const amount = parseReceiptAmount(lines, fullText, heroAmount);
  if (!amount) return null;

  const merchant = extractReceiptMerchant(lines, fullText, type);
  const receiptHash = utr
    ? `utr_${utr}`
    : hashReceipt(`${date}|${amount}|${type}|${merchant.toLowerCase()}|${Math.floor(timestampMs / 60000)}`);

  return {
    status: 'parsed',
    amount,
    merchant,
    date,
    type,
    utr,
    receiptHash,
    timestampMs,
    rawText: fullText,
  };
}
