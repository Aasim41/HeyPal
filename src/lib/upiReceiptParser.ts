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

const CURRENCY_AMOUNT_PATTERNS = [
  /(?:₹|rs\.?|re\.?|inr\.?)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i,
  /(?:you\s+paid|paid|sent|received|amount|total)\s*[:=-]?\s*(?:₹|rs\.?|re\.?|inr\.?)?\s*([0-9,]+(?:\.[0-9]{1,2})?)\b/i,
];

const IGNORE_MERCHANT_LINE = /^(?:to|from|paid\s+to|received\s+from|paying|completed|successful|payment\s+successful|transaction\s+successful|paid\s+successfully|debited\s+from|credited\s+to|upi\s+transaction\s+id|google\s+transaction\s+id|transaction\s+id|utr|ref.*|banking\s+name.*|powered\s+by.*|share.*|check\s+balance|split\s+expense|pay\s+again|done)$/i;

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

function parseReceiptAmount(lines: string[], fullText: string): number | null {
  // 1. Explicit currency symbol anywhere in text (skip balance/limit/cashback offers)
  const sanitized = fullText
    .replace(/(?:avl\.?|available|closing|updated)\s*(?:a\/c\s*)?bal(?:ance)?[:\s-]*(?:rs\.?|inr\.?|₹)?\s*[0-9,]+(?:\.[0-9]{1,2})?/gi, ' ')
    .replace(/\b(?:win|upto|up\s*to|cashback)\s*(?:₹|rs\.?)?\s*[0-9,]+/gi, ' ');

  for (const pat of CURRENCY_AMOUNT_PATTERNS) {
    const m = sanitized.match(pat);
    if (m && m[1]) {
      const val = parseFloat(m[1].replace(/,/g, ''));
      if (!isNaN(val) && val > 0 && val < 500000) {
        return val;
      }
    }
  }

  // 2. Fallback for ML Kit Latin OCR dropping or misreading ₹ as ? on the hero amount line
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const standalone = line.match(/^[₹?*•]?\s*([0-9]{1,6}(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?)$/);
    if (!standalone) continue;
    const rawNum = standalone[1].replace(/,/g, '');
    const val = parseFloat(rawNum);
    if (isNaN(val) || val <= 0 || val >= 500000) continue;
    if (/^\d{4}$/.test(rawNum) && val >= 2020 && val <= 2035) continue;

    const prevLine = lines[i - 1] || '';
    const nextLine = lines[i + 1] || '';
    const nearContext = `${prevLine} ${nextLine}`;
    if (/\b(?:paid|to|completed|successful|received|from|debited|@)\b/i.test(nearContext)) {
      return val;
    }
  }

  return null;
}

function cleanMerchantLine(raw: string): string {
  return raw
    .replace(/^to[:\s-]+/i, '')
    .replace(/^from[:\s-]+/i, '')
    .replace(/^paid\s+to[:\s-]+/i, '')
    .replace(/^received\s+from[:\s-]+/i, '')
    .replace(/\b(?:banking\s+name\s*[:=-]?|verified\s+name\s*[:=-]?)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractReceiptMerchant(lines: string[], fullText: string, type: 'debit' | 'credit'): string {
  // 1. Multi-line patterns common on GPay / PhonePe / Paytm receipts: "Paid to\nChai Point" or "To: Chai Point"
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (/^(?:paid\s+to|to|paying|received\s+from|from)[:\s]*$/i.test(line) && lines[i + 1]) {
      const candidate = cleanMerchantLine(lines[i + 1]);
      if (candidate.length >= 2 && !/^[₹0-9]/.test(candidate) && !IGNORE_MERCHANT_LINE.test(candidate) && !candidate.includes('@')) {
        return candidate.slice(0, 48);
      }
    }
    const inline = line.match(
      type === 'credit'
        ? /^(?:received\s+from|from)\s*[:=-]?\s*(.+)$/i
        : /^(?:paid\s+to|to)\s*[:=-]?\s*(.+)$/i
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

  // 2. Fallback: look for VPA handle name (e.g. "chaipoint@okicici" -> "Chaipoint")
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
  timestampMs: number = Date.now()
): ParsedReceiptShare | null {
  const fullText = [ocrText, sharedText].filter(Boolean).join('\n').trim();
  if (!fullText) return null;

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

  const amount = parseReceiptAmount(lines, fullText);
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
