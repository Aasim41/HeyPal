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

const IGNORE_MERCHANT_LINE = /^(?:to|from|paid\s+to|sent\s+to|received\s+from|paying|completed|successful|payment\s+successful|transaction\s+successful|paid\s+successfully|debited\s+from|credited\s+to|upi\s+transaction\s+id|google\s+transaction\s+id|transaction\s+id|utr|ref.*|banking\s+name.*|verified\s+name.*|powered\s+by.*|share.*|check\s+balance|split\s+expense|pay\s+again|done|view\s+details|send\s+again)$/i;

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
    .replace(/^to[:\s-]+/i, '')
    .replace(/^from[:\s-]+/i, '')
    .replace(/^paid\s+to[:\s-]+/i, '')
    .replace(/^sent\s+to[:\s-]+/i, '')
    .replace(/^received\s+from[:\s-]+/i, '')
    .replace(/\b(?:banking\s+name\s*[:=-]?|verified\s+name\s*[:=-]?)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractReceiptMerchant(lines: string[], fullText: string, type: 'debit' | 'credit'): string {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (/^(?:paid\s+to|sent\s+to|to|paying|received\s+from|from)[:\s]*$/i.test(line) && lines[i + 1]) {
      const candidate = cleanMerchantLine(lines[i + 1]);
      if (candidate.length >= 2 && !/^[₹0-9]/.test(candidate) && !IGNORE_MERCHANT_LINE.test(candidate) && !candidate.includes('@')) {
        return candidate.slice(0, 48);
      }
    }
    const inline = line.match(
      type === 'credit'
        ? /^(?:received\s+from|from)\s*[:=-]?\s*(.+)$/i
        : /^(?:paid\s+to|sent\s+to|to)\s*[:=-]?\s*(.+)$/i
    );
    if (inline && inline[1]) {
      const candidate = cleanMerchantLine(inline[1]);
      if (
        candidate.length >= 2 &&
        !/^[₹0-9]/.test(candidate) &&
        !IGNORE_MERCHANT_LINE.test(candidate) &&
        !/^(?:hdfc|sbi|icici|axis|kotak)\s+bank/i.test(candidate)
      ) {
        return candidate.slice(0, 48);
      }
    }
  }

  const vpaMatch = fullText.match(/\b([a-zA-Z][a-zA-Z0-9._-]{2,30})@[a-zA-Z]{2,15}\b/);
  if (vpaMatch && vpaMatch[1]) {
    const stem = vpaMatch[1].replace(/[._-]+/g, ' ').replace(/\bupi\b|\bpay\b/gi, '').trim();
    if (stem.length >= 3) {
      return stem.replace(/\b\w/g, c => c.toUpperCase()).slice(0, 48);
    }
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
