package com.lumina.smartexpense;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.net.Uri;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import java.io.File;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 100% on-device UPI receipt OCR & parser that runs silently in the background.
 * Solves ML Kit Latin's missing ₹ glyph by:
 *  1. Sorting detected text lines spatially top-to-bottom by bounding box Y
 *  2. Tracking the tallest (largest-font) numeric line as the hero transaction amount
 *  3. Stripping common ML Kit ₹ misreads (?, €, £, ¥, §, •, *, ~, Z, R, F, T, t, I, Rs., INR)
 *  4. Safely rejecting years (2020-2035), phone numbers, UTRs, balances, and failed receipts
 */
public final class HeyPalReceiptProcessor {
    private static final Pattern FAILED_PAT = Pattern.compile(
        "(?i)\\b(payment\\s+failed|transaction\\s+failed|declined|unsuccessful|could\\s+not\\s+be\\s+completed|timed\\s+out)\\b"
    );
    private static final Pattern BALANCE_STRIP_PAT = Pattern.compile(
        "(?i)(?:avl\\.?|available|closing|updated)\\s*(?:a/c\\s*)?bal(?:ance)?[:\\s-]*(?:rs\\.?|inr\\.?|₹)?\\s*[0-9,]+(?:\\.[0-9]{1,2})?"
    );
    private static final Pattern OFFER_STRIP_PAT = Pattern.compile(
        "(?i)\\b(?:win|upto|up\\s*to|cashback|reward|scratch|limit)\\s*(?:of\\s*)?(?:₹|rs\\.?|inr\\.?)?\\s*[0-9,]+(?:\\.[0-9]{1,2})?"
    );
    private static final Pattern CURRENCY_PAT = Pattern.compile(
        "(?i)(?:₹|rs\\.?|re\\.?|inr\\.?|\\?|€|£|¥|§)\\s*([0-9][0-9,]*(?:\\.[0-9]{1,2})?)"
    );
    private static final Pattern LABEL_AMOUNT_PAT = Pattern.compile(
        "(?i)(?:you\\s+paid|paid|sent|received|amount|total|debited|credited)\\s*[:=-]?\\s*(?:₹|rs\\.?|re\\.?|inr\\.?|\\?|€|£|¥|§|•|\\*|~)?\\s*([0-9][0-9,]*(?:\\.[0-9]{1,2})?)\\b"
    );
    private static final Pattern HERO_LINE_PAT = Pattern.compile(
        "^(?:₹|rs\\.?|re\\.?|inr\\.?|\\?|€|£|¥|§|•|\\*|~|\\||[ZRFTtI])?\\s*([0-9]{1,6}(?:,[0-9]{2,3})*(?:\\.[0-9]{1,2})?)$",
        Pattern.CASE_INSENSITIVE
    );
    private static final Pattern UTR_PAT = Pattern.compile(
        "(?i)(?:upi\\s*(?:transaction|txn)\\s*id|utr(?:\\s*no\\.?)?|upi\\s*ref(?:\\s*no\\.?)?|ref(?:erence)?\\s*(?:no\\.?|id)|refno)[:\\s#-]*\\n?\\s*([0-9]{10,16}|[A-Za-z][A-Za-z0-9]{9,24})|\\bUPI[:/-]([0-9]{10,16})\\b"
    );
    private static final Pattern VPA_PAT = Pattern.compile(
        "\\b([a-zA-Z0-9._-]{2,30})@[a-zA-Z]{2,15}\\b"
    );
    private static final Pattern IGNORE_MERCHANT = Pattern.compile(
        "(?i)^(to|from|paid\\s+to|sent\\s+to|paying|received\\s+from|completed|successful|payment\\s+successful|transaction\\s+successful|paid\\s+successfully|payment\\s+complete|debited\\s+from|credited\\s+to|upi\\s+transaction\\s+id|google\\s+transaction\\s+id|transaction\\s+id|upi\\s+id|utr|ref.*|banking\\s+name.*|verified\\s+name.*|receiver\\s+name.*|merchant\\s+name.*|powered\\s+by.*|share.*|check\\s+balance|split\\s+expense|pay\\s+again|done|view\\s+details|send\\s+again|google\\s+pay|gpay|phonepe|paytm|bhim|cred|amazon\\s+pay|debited|credited|account|wallet|savings\\s+account|primary\\s+account)$"
    );
    private static final Pattern BANK_NAME_PAT = Pattern.compile(
        "(?i)^(?:hdfc|sbi|state\\s+bank|icici|axis|kotak|pnb|canara|bob|bank\\s+of\\s+baroda|idfc|indusind|yes|union|federal|bandhan|rbl|paytm\\s+payments|airtel\\s+payments)(?:\\s+bank.*)?$"
    );
    private static final Pattern BANKING_NAME_LABEL = Pattern.compile(
        "(?i)^(?:banking|verified|receiver|beneficiary|merchant)\\s+name\\s*[:=-]?\\s*(.*)$"
    );

    private static final class LineItem {
        final String text;
        final int top;
        final int height;
        LineItem(String text, int top, int height) {
            this.text = text;
            this.top = top;
            this.height = height;
        }
    }

    private HeyPalReceiptProcessor() {}

    public static void processAsync(Context appContext, File cachedImage, String extraText, long timestampMs) {
        if (cachedImage != null && cachedImage.exists()) {
            try {
                InputImage image = buildSafeInputImage(appContext, cachedImage);
                if (image == null) {
                    cleanupFile(cachedImage);
                    processTextResult(appContext, "", extraText, 0.0, timestampMs);
                    return;
                }
                TextRecognizer recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
                recognizer.process(image)
                    .addOnSuccessListener(result -> {
                        try {
                            ExtractedOcr extracted = extractSortedLinesAndHero(result);
                            processTextResult(appContext, extracted.sortedText, extraText, extracted.heroAmount, timestampMs);
                        } finally {
                            cleanupFile(cachedImage);
                        }
                    })
                    .addOnFailureListener(err -> {
                        try {
                            processTextResult(appContext, "", extraText, 0.0, timestampMs);
                        } finally {
                            cleanupFile(cachedImage);
                        }
                    });
            } catch (Exception e) {
                cleanupFile(cachedImage);
                processTextResult(appContext, "", extraText, 0.0, timestampMs);
            }
        } else {
            processTextResult(appContext, "", extraText, 0.0, timestampMs);
        }
    }

    private static InputImage buildSafeInputImage(Context context, File file) {
        try {
            // Prefer decoding with downsampling so huge screenshots stay fast & OOM-safe
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(file.getAbsolutePath(), bounds);
            int maxDim = Math.max(bounds.outWidth, bounds.outHeight);
            if (maxDim > 0) {
                int sample = 1;
                while (maxDim / sample > 2048) sample *= 2;
                BitmapFactory.Options opts = new BitmapFactory.Options();
                opts.inSampleSize = sample;
                Bitmap bmp = BitmapFactory.decodeFile(file.getAbsolutePath(), opts);
                if (bmp != null) {
                    return InputImage.fromBitmap(bmp, 0);
                }
            }
            return InputImage.fromFilePath(context, Uri.fromFile(file));
        } catch (Exception e) {
            try {
                return InputImage.fromFilePath(context, Uri.fromFile(file));
            } catch (Exception ignored) {
                return null;
            }
        }
    }

    private static final class ExtractedOcr {
        final String sortedText;
        final double heroAmount;
        ExtractedOcr(String sortedText, double heroAmount) {
            this.sortedText = sortedText;
            this.heroAmount = heroAmount;
        }
    }

    private static ExtractedOcr extractSortedLinesAndHero(Text result) {
        if (result == null) return new ExtractedOcr("", 0.0);
        List<LineItem> items = new ArrayList<>();
        for (Text.TextBlock block : result.getTextBlocks()) {
            for (Text.Line line : block.getLines()) {
                String t = line.getText() != null ? line.getText().trim() : "";
                if (t.isEmpty()) continue;
                Rect r = line.getBoundingBox();
                int top = r != null ? r.top : 0;
                int height = r != null ? r.height() : 0;
                items.add(new LineItem(t, top, height));
            }
        }
        Collections.sort(items, Comparator.comparingInt(a -> a.top));

        StringBuilder sb = new StringBuilder();
        double bestHeroAmount = 0.0;
        int bestHeroHeight = 0;

        for (LineItem item : items) {
            if (sb.length() > 0) sb.append('\n');
            sb.append(item.text);

            // Largest-font numeric line on a UPI receipt is always the amount paid/received
            String cleanedLine = item.text.replaceAll("\\s+", " ").trim();
            double cand = parseHeroLineAmount(cleanedLine);
            if (cand > 0.0 && item.height > bestHeroHeight) {
                bestHeroHeight = item.height;
                bestHeroAmount = cand;
            }
        }

        // Also guard against ML Kit splitting "₹" and "250" into adjacent same-row lines
        if (bestHeroAmount == 0.0) {
            String full = sb.toString();
            bestHeroAmount = parseAmountFromText(full, 0.0);
        }

        return new ExtractedOcr(sb.toString(), bestHeroAmount);
    }

    private static double parseHeroLineAmount(String line) {
        if (line == null || line.isEmpty()) return 0.0;
        if (line.matches("(?i).*\\b(utr|ref|txn|transaction|id|bal|balance|otp|phone|mobile|time|am|pm|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|202[0-9]|203[0-5])\\b.*")) {
            return 0.0;
        }
        Matcher m = HERO_LINE_PAT.matcher(line.trim());
        if (!m.matches()) return 0.0;
        String raw = m.group(1).replace(",", "");
        // Reject phone/UTR length digit strings
        String intPart = raw.contains(".") ? raw.substring(0, raw.indexOf('.')) : raw;
        if (intPart.length() > 6) return 0.0;
        try {
            double v = Double.parseDouble(raw);
            if (v <= 0.0 || v >= 500000.0) return 0.0;
            // Reject bare 4-digit year values without decimals
            if (!raw.contains(".") && raw.length() == 4 && v >= 2020 && v <= 2035) return 0.0;
            return v;
        } catch (Exception e) {
            return 0.0;
        }
    }

    private static double parseAmountFromText(String fullText, double heroAmount) {
        String sanitized = OFFER_STRIP_PAT.matcher(
            BALANCE_STRIP_PAT.matcher(fullText).replaceAll(" ")
        ).replaceAll(" ");

        // 1. Explicit currency or misread ₹ symbol
        Matcher cm = CURRENCY_PAT.matcher(sanitized);
        while (cm.find()) {
            double v = safeParseAmount(cm.group(1));
            if (v > 0.0) return v;
        }

        // 2. Amount right after a payment verb/label
        Matcher lm = LABEL_AMOUNT_PAT.matcher(sanitized);
        while (lm.find()) {
            double v = safeParseAmount(lm.group(1));
            if (v > 0.0) return v;
        }

        // 3. Visually largest (hero font-size) numeric line from ML Kit bounding boxes!
        if (heroAmount > 0.0 && heroAmount < 500000.0) {
            return heroAmount;
        }

        // 4. Standalone decimal or hero-like numeric line anywhere in sorted OCR text
        String[] lines = sanitized.split("\\r?\\n");
        for (String line : lines) {
            double v = parseHeroLineAmount(line.trim());
            if (v > 0.0) return v;
        }
        return 0.0;
    }

    private static double safeParseAmount(String raw) {
        if (raw == null) return 0.0;
        String cleaned = raw.replace(",", "").trim();
        try {
            double v = Double.parseDouble(cleaned);
            if (v <= 0.0 || v >= 500000.0) return 0.0;
            if (!cleaned.contains(".") && cleaned.length() == 4 && v >= 2020 && v <= 2035) return 0.0;
            return v;
        } catch (Exception e) {
            return 0.0;
        }
    }

    private static String extractUtr(String text) {
        Matcher m = UTR_PAT.matcher(text);
        if (m.find()) {
            String g = m.group(1) != null ? m.group(1) : m.group(2);
            if (g != null) {
                String clean = g.trim().toUpperCase(Locale.US);
                if (clean.length() >= 8 && clean.length() <= 24) return clean;
            }
        }
        return "";
    }

    private static String extractMerchant(String fullText, String type) {
        String[] lines = fullText.split("\\r?\\n");

        // 1. Highest priority: explicit "Banking name:", "Verified name:", "Merchant name:"
        for (int i = 0; i < lines.length; i++) {
            Matcher bm = BANKING_NAME_LABEL.matcher(lines[i].trim());
            if (bm.matches()) {
                String inlineName = cleanMerchant(bm.group(1));
                if (isGoodMerchant(inlineName)) return toTitleCaseIfShouting(inlineName);
                if (i + 1 < lines.length) {
                    String nextName = cleanMerchant(lines[i + 1]);
                    if (isGoodMerchant(nextName)) return toTitleCaseIfShouting(nextName);
                }
            }
        }

        // 2. Inline "Paid to <Name>" / "Sent to <Name>" / "To <Name>" (strictly rejects UPI IDs & banks)
        Pattern inlinePat = "credit".equals(type)
            ? Pattern.compile("(?i)^(?:received\\s+from|from)\\s*[:=-]?\\s*(.+)$")
            : Pattern.compile("(?i)^(?:paid\\s+to|sent\\s+to|paying\\s+to|to)\\s*[:=-]?\\s*(.+)$");
        for (int i = 0; i < lines.length; i++) {
            String line = lines[i].trim();
            Matcher m = inlinePat.matcher(line);
            if (m.matches() && m.group(1) != null) {
                String cand = cleanMerchant(m.group(1));
                if (isGoodMerchant(cand)) return toTitleCaseIfShouting(cand);
            }
        }

        // 3. Label line ("Paid to" / "To:" / "Received from") followed by name on next 1-2 lines
        for (int i = 0; i < lines.length; i++) {
            String line = lines[i].trim();
            if (line.matches("(?i)^(paid\\s+to|sent\\s+to|to|paying|received\\s+from|from)[:\\s]*$")) {
                for (int offset = 1; offset <= 2 && i + offset < lines.length; offset++) {
                    String cand = cleanMerchant(lines[i + offset]);
                    if (isGoodMerchant(cand)) return toTitleCaseIfShouting(cand);
                }
            }
        }

        // 4. Line immediately BEFORE a UPI ID line (common on PhonePe / Paytm / GPay / BHIM receipts)
        for (int i = 1; i < lines.length; i++) {
            String line = lines[i].trim();
            if (line.contains("@") || line.toLowerCase(Locale.US).startsWith("upi id")) {
                for (int back = 1; back <= 2 && i - back >= 0; back++) {
                    String cand = cleanMerchant(lines[i - back]);
                    if (isGoodMerchant(cand)) return toTitleCaseIfShouting(cand);
                }
            }
        }

        // 5. Smart VPA fallback (maps QR aggregators cleanly; never emits raw @bank or phone numbers)
        Matcher vpa = VPA_PAT.matcher(fullText);
        if (vpa.find() && vpa.group(1) != null) {
            return formatVpaFallback(vpa.group(1));
        }
        return "credit".equals(type) ? "Money Received" : "UPI Payment";
    }

    private static String formatVpaFallback(String handle) {
        if (handle == null) return "UPI Payment";
        String h = handle.trim().toLowerCase(Locale.US);
        if (h.startsWith("paytmqr") || h.startsWith("paytm.")) return "Paytm Merchant";
        if (h.startsWith("bharatpe")) return "BharatPe Merchant";
        if (h.matches("^q\\d{6,}$") || h.startsWith("phonepe")) return "PhonePe Merchant";
        if (h.startsWith("gpay")) return "Google Pay Merchant";
        if (h.startsWith("razorpay") || h.startsWith("rzp")) return "Razorpay Merchant";
        if (h.startsWith("cashfree")) return "Cashfree Merchant";
        if (h.matches("^\\d{6,}$")) return "UPI Payment";

        String stem = handle
            .replaceAll("\\d{3,}$", "")
            .replaceAll("[._-]+", " ")
            .replaceAll("(?i)\\b(upi|pay)\\b", "")
            .replaceAll("\\s+", " ")
            .trim();
        if (stem.length() >= 3 && !stem.matches("^\\d+$")) {
            return toTitleCaseIfShouting(stem.toUpperCase(Locale.US));
        }
        return "UPI Payment";
    }

    private static String toTitleCaseIfShouting(String s) {
        if (s == null || s.isEmpty()) return s;
        String letters = s.replaceAll("[^A-Za-z]", "");
        boolean allUpper = letters.length() >= 3 && letters.equals(letters.toUpperCase(Locale.US));
        if (!allUpper) return s;
        StringBuilder out = new StringBuilder();
        for (String w : s.split("\\s+")) {
            if (w.isEmpty()) continue;
            if (out.length() > 0) out.append(' ');
            out.append(Character.toUpperCase(w.charAt(0))).append(w.substring(1).toLowerCase(Locale.US));
        }
        return out.toString();
    }

    private static String cleanMerchant(String raw) {
        if (raw == null) return "";
        String c = raw
            // Strip any parenthesized or inline UPI ID from the same line
            .replaceAll("\\([^)]*@[^)]*\\)", " ")
            .replaceAll("\\b[A-Za-z0-9._-]+@[A-Za-z0-9._-]+\\b", " ")
            .replaceAll("(?i)^(paid\\s+to|sent\\s+to|paying\\s+to|received\\s+from|to|from)[:\\s-]+", "")
            .replaceAll("(?i)\\b(banking\\s+name\\s*[:=-]?|verified\\s+name\\s*[:=-]?|receiver\\s+name\\s*[:=-]?|merchant\\s+name\\s*[:=-]?|upi\\s+id\\s*[:=-]?)\\b", "")
            .replaceAll("^[•*·|\\-–—:,.\\s]+|[•*·|\\-–—:,.\\s]+$", "")
            .replaceAll("\\s+", " ")
            .trim();
        return c.length() > 48 ? c.substring(0, 48).trim() : c;
    }

    private static boolean isGoodMerchant(String c) {
        if (c == null || c.length() < 3) return false;
        if (c.contains("@")) return false;
        if (c.matches("^[₹0-9?*•€£¥§].*")) return false;
        if (c.matches(".*\\b(202[0-9]|203[0-5]|am|pm|a/c|account|xx\\d+|xxxx)\\b.*")) return false;
        if (c.toLowerCase(Locale.US).startsWith("upi id")) return false;
        if (IGNORE_MERCHANT.matcher(c).matches()) return false;
        if (BANK_NAME_PAT.matcher(c).matches()) return false;
        String letters = c.replaceAll("[^A-Za-z]", "");
        return letters.length() >= 3;
    }

    private static void processTextResult(Context context, String ocrText, String extraText, double heroAmount, long timestampMs) {
        String fullText = ((ocrText != null ? ocrText : "") + "\n" + (extraText != null ? extraText : "")).trim();
        if (fullText.isEmpty()) {
            HeyPalExpenseLedger.showTransactionNotification(
                context,
                "Could not read receipt",
                "Try sharing a clearer screenshot with the payment amount visible."
            );
            return;
        }

        if (FAILED_PAT.matcher(fullText).find()) {
            HeyPalExpenseLedger.showTransactionNotification(
                context,
                "Skipped failed payment",
                "Declined or failed transactions are not logged."
            );
            return;
        }

        double amount = parseAmountFromText(fullText, heroAmount);
        if (amount <= 0.0) {
            HeyPalExpenseLedger.showTransactionNotification(
                context,
                "Amount not detected",
                "Could not read the amount on that receipt. Try sharing the full payment screen."
            );
            return;
        }

        String lower = fullText.toLowerCase(Locale.US);
        String type = (lower.matches("(?s).*\\b(received\\s+from|paid\\s+you|money\\s+received|credited\\s+to)\\b.*")
            && !lower.matches("(?s).*\\bpaid\\s+to\\b.*")) ? "credit" : "debit";

        String merchant = extractMerchant(fullText, type);
        String utr = extractUtr(fullText);
        String date = HeyPalExpenseLedger.todayDateStr(timestampMs);
        long amountPaise = Math.round(amount * 100.0);

        String hash = !utr.isEmpty()
            ? "utr_" + utr
            : "rcpt_" + Integer.toHexString((date + "|" + amountPaise + "|" + type + "|" + merchant.toLowerCase(Locale.US) + "|" + (timestampMs / 60000L)).hashCode());

        HeyPalExpenseLedger.RecordResult res = HeyPalExpenseLedger.recordTransaction(
            context,
            "receipt_share",
            hash,
            utr,
            amountPaise,
            type,
            merchant,
            date,
            timestampMs,
            fullText,
            true,  // queue for Dexie commit when user next opens HeyPal
            true   // notify user clearly if it was already logged via SMS / notification
        );

        // Also notify live JS bridge if HeyPal happens to be alive in background
        if (res.logged) {
            NativeReceiptSharePlugin.notifyReceiptLogged(amount, merchant, date, type, hash, utr, fullText, timestampMs, res.category);
        }
    }

    private static void cleanupFile(File f) {
        try {
            if (f != null && f.exists()) f.delete();
        } catch (Exception ignored) {}
    }
}
