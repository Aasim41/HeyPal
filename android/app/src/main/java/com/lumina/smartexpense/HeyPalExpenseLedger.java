package com.lumina.smartexpense;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Single on-device ledger shared across SMS, UPI Push Notifications, and invisible Receipt Share OCR.
 * Handles:
 *  - Cross-source deduplication (SMS <-> UPI notification <-> shared UPI receipt <-> manual Dexie entries)
 *  - Live daily budget recalculation (spent today, daily safe limit, remaining safe today)
 *  - Instant widget snapshot refresh (without opening the app)
 *  - Crisp HeyPal summary notification using Concept 3 icons
 *  - Pending queue drained into Dexie whenever the user next opens HeyPal
 */
public final class HeyPalExpenseLedger {
    public static final String PREFS_LEDGER = "heypal_tx_ledger";
    private static final String KEY_DEDUP = "dedup_entries";
    private static final String KEY_PENDING_RECEIPTS = "pending_receipts";
    private static final String KEY_BUDGET_PAISE = "monthly_budget_paise";
    private static final String KEY_TODAY_SPENT_PAISE = "today_spent_paise";
    private static final String KEY_MONTH_SPENT_PAISE = "month_spent_paise";
    private static final String KEY_CURRENCY = "currency_symbol";
    private static final String KEY_SNAPSHOT_DATE = "snapshot_date";

    public static final String CHANNEL_TX = "heypal_tx_alerts_v2";
    public static final int NOTIF_ID_TX = 5001;
    private static final int MAX_DEDUP_ENTRIES = 300;
    private static final int MAX_PENDING_RECEIPTS = 100;
    private static final long DEDUP_WINDOW_MS = 15L * 60L * 1000L;
    private static final long GENERIC_WINDOW_MS = 5L * 60L * 1000L;

    private static final Pattern BANK_DEBIT_PAT = Pattern.compile(
        "(?i)\\b(debited|spent|paid|sent\\s+to|withdrawn|purchase|charged|deducted|transferred\\s+to)\\b"
    );
    private static final Pattern BANK_CREDIT_PAT = Pattern.compile(
        "(?i)\\b(credited|received|deposited|refund|cashback\\s+received|paid\\s+you)\\b"
    );
    private static final Pattern BANK_IGNORE_PAT = Pattern.compile(
        "(?i)\\b(otp|one\\s+time\\s+password|verification\\s+code|failed|declined|unsuccessful|request(?:ed)?\\s+money|collect\\s+request|due\\s+date|statement\\s+generated|bill\\s+is\\s+ready)\\b"
    );
    private static final Pattern AMOUNT_PAT = Pattern.compile(
        "(?i)(?:₹|rs\\.?|inr\\.?|re\\.?)\\s*([0-9,]+(?:\\.[0-9]{1,2})?)"
    );
    private static final Pattern UTR_PAT = Pattern.compile(
        "(?i)(?:upi\\s*(?:transaction|txn)?\\s*(?:id|ref(?:\\s*no\\.?)?)|utr(?:\\s*no\\.?)?|ref(?:erence)?\\s*(?:no\\.?|id)|refno)[:\\s#-]*([0-9]{10,16}|[A-Za-z][A-Za-z0-9]{9,24})|\\bUPI[:/-]([0-9]{10,16})\\b"
    );
    private static final Pattern MERCHANT_AFTER_PAT = Pattern.compile(
        "(?i)(?:paid\\s+to|sent\\s+to|transferred\\s+to|received\\s+from|credited\\s+from|at|to)\\s+([A-Za-z][A-Za-z0-9 &._'-]{1,36}?)(?:\\s+(?:on|via|ref|upi|utr|avl|bal|using|from|for|a/c)\\b|[.,;\\n]|$)"
    );

    private static final Set<String> STOPWORDS = new HashSet<>();
    private static final Set<String> GENERIC_MERCHANTS = new HashSet<>();

    static {
        String[] stops = {
            "upi", "pay", "payment", "payments", "ltd", "pvt", "private", "limited",
            "india", "store", "shop", "traders", "enterprises", "mr", "mrs", "ms",
            "the", "and", "for", "via", "bank", "order", "orders"
        };
        for (String s : stops) STOPWORDS.add(s);

        String[] generics = {
            "upi payment", "money received", "gpay", "google pay", "phonepe",
            "paytm", "bhim", "cred", "amazon pay", "bank", "quick pay",
            "expense", "income", "miscellaneous"
        };
        for (String g : generics) GENERIC_MERCHANTS.add(g);
    }

    public static final class BudgetSummary {
        public final long todaySpentPaise;
        public final long monthSpentPaise;
        public final long monthlyBudgetPaise;
        public final long dailySafePaise;
        public final long remainingTodayPaise;
        public final String currency;

        BudgetSummary(long todaySpentPaise, long monthSpentPaise, long monthlyBudgetPaise, long dailySafePaise, long remainingTodayPaise, String currency) {
            this.todaySpentPaise = todaySpentPaise;
            this.monthSpentPaise = monthSpentPaise;
            this.monthlyBudgetPaise = monthlyBudgetPaise;
            this.dailySafePaise = dailySafePaise;
            this.remainingTodayPaise = remainingTodayPaise;
            this.currency = currency;
        }

        public String formatCompactSummary() {
            String spentStr = formatMoney(currency, todaySpentPaise);
            if (dailySafePaise > 0) {
                return "Spent today: " + spentStr
                    + " · Safe left: " + formatMoney(currency, remainingTodayPaise)
                    + " (" + formatMoney(currency, dailySafePaise) + "/day)";
            }
            return "Spent today: " + spentStr + " · Set budget for daily limit";
        }
    }

    public static final class RecordResult {
        public final boolean logged;
        public final boolean duplicate;
        public final String category;
        public final BudgetSummary budget;

        RecordResult(boolean logged, boolean duplicate, String category, BudgetSummary budget) {
            this.logged = logged;
            this.duplicate = duplicate;
            this.category = category;
            this.budget = budget;
        }
    }

    private HeyPalExpenseLedger() {}

    public static String todayDateStr(long tsMs) {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(tsMs));
    }

    public static String formatMoney(String currency, long paise) {
        double val = Math.max(0L, paise) / 100.0;
        String sym = (currency == null || currency.isEmpty()) ? "₹" : currency;
        if (Math.abs(val - Math.round(val)) < 0.005) {
            return sym + String.format(Locale.forLanguageTag("en-IN"), "%,d", Math.round(val));
        }
        return sym + String.format(Locale.forLanguageTag("en-IN"), "%,.2f", val);
    }

    private static String normalizeMerchant(String s) {
        if (s == null) return "";
        return s.toLowerCase(Locale.US).replaceAll("[^a-z0-9\\s]", " ").replaceAll("\\s+", " ").trim();
    }

    private static boolean isGenericMerchant(String name) {
        String n = normalizeMerchant(name);
        return n.isEmpty() || GENERIC_MERCHANTS.contains(n) || n.endsWith("payment");
    }

    private static boolean merchantsMatch(String a, String b) {
        String na = normalizeMerchant(a);
        String nb = normalizeMerchant(b);
        if (na.isEmpty() || nb.isEmpty()) return false;
        if (na.equals(nb)) return true;
        if (na.length() >= 4 && nb.length() >= 4 && (na.contains(nb) || nb.contains(na))) return true;
        Set<String> tokensB = new HashSet<>();
        for (String t : nb.split(" ")) {
            if (t.length() >= 3 && !STOPWORDS.contains(t)) tokensB.add(t);
        }
        for (String t : na.split(" ")) {
            if (t.length() >= 3 && !STOPWORDS.contains(t) && tokensB.contains(t)) return true;
        }
        return false;
    }

    public static String guessCategory(String merchant, String rawText, String type) {
        if ("credit".equals(type)) return "Income";
        String hay = ((merchant != null ? merchant : "") + " " + (rawText != null ? rawText : "")).toLowerCase(Locale.US);
        if (hay.matches(".*\\b(swiggy|zomato|chai|cafe|coffee|tea|restaurant|food|burger|pizza|biryani|bakery|starbucks|dominos|kfc|mcdonald|blinkit|zepto|instamart|bigbasket|dmart|grocery|groceries|milk|supermarket)\\b.*")) {
            return "Food";
        }
        if (hay.matches(".*\\b(uber|ola|rapido|metro|irctc|train|flight|indigo|air\\s*india|petrol|diesel|fuel|hpcl|bpcl|iocl|shell|fastag|toll|bus|redbus|parking|auto)\\b.*")) {
            return "Travel";
        }
        if (hay.matches(".*\\b(amazon|flipkart|myntra|ajio|meesho|nykaa|croma|reliance\\s*digital|zudio|h&m|zara|mall|store|mart|decathlon)\\b.*")) {
            return "Shopping";
        }
        if (hay.matches(".*\\b(jio|airtel|vi\\b|bsnl|wifi|broadband|electricity|bescom|tata\\s*power|adani|gas|rent|maintenance|water\\s*bill|recharge|postpaid|bill|insurance|lic|emi)\\b.*")) {
            return "Bills";
        }
        if (hay.matches(".*\\b(netflix|spotify|hotstar|prime\\s*video|youtube|bookmyshow|pvr|inox|cinema|movie|game|steam|playstation)\\b.*")) {
            return "Entertainment";
        }
        if (hay.matches(".*\\b(pharmacy|apollo|1mg|pharmeasy|medplus|hospital|clinic|doctor|lab|health|gym|cult|fitness|protein)\\b.*")) {
            return "Health";
        }
        if (hay.matches(".*\\b(college|school|tuition|course|udemy|coursera|books|stationery|exam|fee)\\b.*")) {
            return "Education";
        }
        return "Other";
    }

    /**
     * Called by JS (koraWidgetBridge.ts) whenever Dexie transactions or budget change so
     * native background logging stays 100% aligned with Dexie's exact math & dedup state.
     */
    public static synchronized void syncFromJs(
        Context context,
        long todaySpentPaise,
        long monthSpentPaise,
        long monthlyBudgetPaise,
        String currency,
        JSONArray recentEntries
    ) {
        if (context == null) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS_LEDGER, Context.MODE_PRIVATE);
        String today = todayDateStr(System.currentTimeMillis());

        SharedPreferences.Editor ed = prefs.edit()
            .putLong(KEY_TODAY_SPENT_PAISE, Math.max(0L, todaySpentPaise))
            .putLong(KEY_MONTH_SPENT_PAISE, Math.max(0L, monthSpentPaise))
            .putLong(KEY_BUDGET_PAISE, Math.max(0L, monthlyBudgetPaise))
            .putString(KEY_CURRENCY, (currency == null || currency.isEmpty()) ? "₹" : currency)
            .putString(KEY_SNAPSHOT_DATE, today);

        if (recentEntries != null) {
            try {
                // Keep any natively-captured entries that aren't in JS yet (within last 24h)
                JSONArray existing = new JSONArray(prefs.getString(KEY_DEDUP, "[]"));
                JSONArray merged = new JSONArray();
                Set<String> seenHashes = new HashSet<>();
                for (int i = 0; i < recentEntries.length() && merged.length() < MAX_DEDUP_ENTRIES; i++) {
                    JSONObject item = recentEntries.optJSONObject(i);
                    if (item == null) continue;
                    String h = item.optString("hash", "");
                    if (!h.isEmpty()) seenHashes.add(h);
                    merged.put(item);
                }
                long cutoff = System.currentTimeMillis() - (24L * 60L * 60L * 1000L);
                for (int i = 0; i < existing.length() && merged.length() < MAX_DEDUP_ENTRIES; i++) {
                    JSONObject item = existing.optJSONObject(i);
                    if (item == null) continue;
                    String h = item.optString("hash", "");
                    long ts = item.optLong("tsMs", 0L);
                    if (ts >= cutoff && (h.isEmpty() || !seenHashes.contains(h))) {
                        merged.put(item);
                        if (!h.isEmpty()) seenHashes.add(h);
                    }
                }
                ed.putString(KEY_DEDUP, merged.toString());
            } catch (Exception ignored) {}
        }
        ed.apply();
    }

    private static BudgetSummary computeBudget(SharedPreferences prefs, long addDebitPaise, String txDate, long nowMs) {
        String today = todayDateStr(nowMs);
        String monthPrefix = today.substring(0, 7);
        String snapDate = prefs.getString(KEY_SNAPSHOT_DATE, today);

        long budgetPaise = prefs.getLong(KEY_BUDGET_PAISE, 0L);
        long todaySpentPaise = prefs.getLong(KEY_TODAY_SPENT_PAISE, 0L);
        long monthSpentPaise = prefs.getLong(KEY_MONTH_SPENT_PAISE, 0L);
        String currency = prefs.getString(KEY_CURRENCY, "₹");

        // Fallback to widget snapshot if ledger hasn't been synced yet
        if (budgetPaise == 0L && monthSpentPaise == 0L && todaySpentPaise == 0L) {
            // Keep 0 safely; JS will seed on next open
        }

        if (!today.equals(snapDate)) {
            todaySpentPaise = 0L;
            if (snapDate == null || !snapDate.startsWith(monthPrefix)) {
                monthSpentPaise = 0L;
            }
        }

        if (addDebitPaise > 0L) {
            if (today.equals(txDate)) {
                todaySpentPaise += addDebitPaise;
            }
            if (txDate != null && txDate.startsWith(monthPrefix)) {
                monthSpentPaise += addDebitPaise;
            }
            prefs.edit()
                .putLong(KEY_TODAY_SPENT_PAISE, todaySpentPaise)
                .putLong(KEY_MONTH_SPENT_PAISE, monthSpentPaise)
                .putString(KEY_SNAPSHOT_DATE, today)
                .apply();
        }

        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(nowMs);
        int daysInMonth = cal.getActualMaximum(Calendar.DAY_OF_MONTH);
        int daysLeftIncludingToday = Math.max(1, daysInMonth - cal.get(Calendar.DAY_OF_MONTH) + 1);
        long spentBeforeTodayPaise = Math.max(0L, monthSpentPaise - todaySpentPaise);
        long dailySafePaise = budgetPaise > 0L
            ? Math.max(0L, Math.round((budgetPaise - spentBeforeTodayPaise) / (double) daysLeftIncludingToday))
            : 0L;
        long remainingTodayPaise = dailySafePaise > 0L
            ? Math.max(0L, dailySafePaise - todaySpentPaise)
            : 0L;

        return new BudgetSummary(todaySpentPaise, monthSpentPaise, budgetPaise, dailySafePaise, remainingTodayPaise, currency);
    }

    private static boolean isDuplicateInList(
        JSONArray list,
        String hash,
        String utr,
        long amountPaise,
        String type,
        String merchant,
        String date,
        long tsMs
    ) {
        if (list == null || amountPaise <= 0L) return false;
        boolean candGeneric = isGenericMerchant(merchant);

        for (int i = 0; i < list.length(); i++) {
            JSONObject ex = list.optJSONObject(i);
            if (ex == null) continue;

            String exHash = ex.optString("hash", "");
            if (hash != null && !hash.isEmpty() && hash.equals(exHash)) {
                return true;
            }
            String exUtr = ex.optString("utr", "");
            if (utr != null && !utr.isEmpty() && utr.equals(exUtr)) {
                return true;
            }

            long exPaise = ex.optLong("amountPaise", 0L);
            String exType = ex.optString("type", "debit");
            if (exPaise != amountPaise || !exType.equals(type)) continue;

            String exMerchant = ex.optString("merchant", "");
            boolean exGeneric = isGenericMerchant(exMerchant);
            long exTs = ex.optLong("tsMs", 0L);
            String exDate = ex.optString("date", "");

            if (exTs > 0L && tsMs > 0L) {
                long delta = Math.abs(tsMs - exTs);
                if (delta <= DEDUP_WINDOW_MS) {
                    if (merchantsMatch(exMerchant, merchant)) return true;
                    if ((candGeneric || exGeneric) && delta <= GENERIC_WINDOW_MS) return true;
                }
            }
            if (date != null && date.equals(exDate) && !candGeneric && !exGeneric && merchantsMatch(exMerchant, merchant)) {
                return true;
            }
        }
        return false;
    }

    /**
     * Records a transaction captured natively (receipt_share, auto_sms, or auto_notification).
     * Deduplicates cross-source, recalculates live daily safe spend, updates widgets, and optionally notifies.
     */
    public static synchronized RecordResult recordTransaction(
        Context context,
        String source,
        String hash,
        String utr,
        long amountPaise,
        String type,
        String merchant,
        String date,
        long tsMs,
        String rawText,
        boolean enqueueForDexie,
        boolean notifyOnDuplicate
    ) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_LEDGER, Context.MODE_PRIVATE);
        String safeType = "credit".equals(type) ? "credit" : "debit";
        String safeMerchant = (merchant == null || merchant.trim().isEmpty())
            ? ("credit".equals(safeType) ? "Money Received" : "UPI Payment")
            : merchant.trim();
        String safeDate = (date == null || date.isEmpty()) ? todayDateStr(tsMs) : date;
        String category = guessCategory(safeMerchant, rawText, safeType);

        try {
            JSONArray dedup = new JSONArray(prefs.getString(KEY_DEDUP, "[]"));
            boolean dup = isDuplicateInList(dedup, hash, utr, amountPaise, safeType, safeMerchant, safeDate, tsMs);
            if (dup) {
                BudgetSummary budget = computeBudget(prefs, 0L, safeDate, tsMs);
                if (notifyOnDuplicate) {
                    showTransactionNotification(
                        context,
                        "Already logged · " + formatMoney(budget.currency, amountPaise),
                        safeMerchant + " skipped · " + budget.formatCompactSummary()
                    );
                }
                return new RecordResult(false, true, category, budget);
            }

            JSONObject entry = new JSONObject();
            entry.put("hash", hash != null ? hash : "");
            entry.put("utr", utr != null ? utr : "");
            entry.put("amountPaise", amountPaise);
            entry.put("type", safeType);
            entry.put("merchant", safeMerchant);
            entry.put("date", safeDate);
            entry.put("tsMs", tsMs);
            entry.put("source", source != null ? source : "receipt_share");
            entry.put("category", category);

            JSONArray nextDedup = new JSONArray();
            nextDedup.put(entry);
            for (int i = 0; i < dedup.length() && nextDedup.length() < MAX_DEDUP_ENTRIES; i++) {
                nextDedup.put(dedup.opt(i));
            }
            prefs.edit().putString(KEY_DEDUP, nextDedup.toString()).apply();

            if (enqueueForDexie) {
                JSONArray queue = new JSONArray(prefs.getString(KEY_PENDING_RECEIPTS, "[]"));
                JSONObject qItem = new JSONObject();
                qItem.put("amount", amountPaise / 100.0);
                qItem.put("merchant", safeMerchant);
                qItem.put("date", safeDate);
                qItem.put("type", safeType);
                qItem.put("hash", hash != null ? hash : "");
                qItem.put("utr", utr != null ? utr : "");
                qItem.put("rawText", rawText != null ? rawText : "");
                qItem.put("source", source != null ? source : "receipt_share");
                qItem.put("timestamp", tsMs);
                qItem.put("category", category);
                queue.put(qItem);
                if (queue.length() > MAX_PENDING_RECEIPTS) {
                    JSONArray trimmed = new JSONArray();
                    for (int i = queue.length() - MAX_PENDING_RECEIPTS; i < queue.length(); i++) {
                        trimmed.put(queue.opt(i));
                    }
                    queue = trimmed;
                }
                prefs.edit().putString(KEY_PENDING_RECEIPTS, queue.toString()).apply();
            }

            BudgetSummary budget = computeBudget(prefs, "debit".equals(safeType) ? amountPaise : 0L, safeDate, tsMs);
            updateWidgetSnapshotLive(context, budget);

            String dir = "credit".equals(safeType) ? "from " : "to ";
            String verb = "credit".equals(safeType) ? "Received " : "Logged ";
            String notifTitle = verb + formatMoney(budget.currency, amountPaise) + " " + dir + safeMerchant
                + ("credit".equals(safeType) ? "" : " (" + category + ")");
            showTransactionNotification(context, notifTitle, budget.formatCompactSummary());

            return new RecordResult(true, false, category, budget);
        } catch (Exception e) {
            BudgetSummary budget = computeBudget(prefs, 0L, safeDate, tsMs);
            return new RecordResult(false, false, category, budget);
        }
    }

    /**
     * Lightweight native parser for incoming bank SMS / UPI push notifications so background
     * alerts immediately recalculate Spent Today + Safe-to-Spend AND block duplicate receipt logs.
     */
    public static RecordResult recordBankMessage(Context context, String source, String rawText, long tsMs) {
        if (context == null || rawText == null || rawText.trim().isEmpty()) return null;
        if (BANK_IGNORE_PAT.matcher(rawText).find()) return null;

        boolean isCredit = BANK_CREDIT_PAT.matcher(rawText).find();
        boolean isDebit = BANK_DEBIT_PAT.matcher(rawText).find();
        if (!isCredit && !isDebit) return null;
        String type = (isCredit && !isDebit) ? "credit" : "debit";

        // Ignore balance-only text by stripping available balance before reading amount
        String cleaned = rawText.replaceAll("(?i)(?:avl\\.?|available|closing|updated)\\s*(?:a/c\\s*)?bal(?:ance)?[:\\s-]*(?:rs\\.?|inr\\.?|₹)?\\s*[0-9,]+(?:\\.[0-9]{1,2})?", " ");
        Matcher am = AMOUNT_PAT.matcher(cleaned);
        if (!am.find()) return null;
        double amount = 0.0;
        try {
            amount = Double.parseDouble(am.group(1).replace(",", ""));
        } catch (Exception ignored) {}
        if (amount <= 0.0 || amount >= 500000.0) return null;
        long amountPaise = Math.round(amount * 100.0);

        String utr = "";
        Matcher um = UTR_PAT.matcher(rawText);
        if (um.find()) {
            utr = um.group(1) != null ? um.group(1).trim().toUpperCase(Locale.US)
                : (um.group(2) != null ? um.group(2).trim().toUpperCase(Locale.US) : "");
        }

        String merchant = "credit".equals(type) ? "Money Received" : "UPI Payment";
        // Prefer parenthesized real name if bank SMS prints e.g. "to 9876543210@ybl (RAHUL SHARMA)"
        Matcher parenName = Pattern.compile("\\(([A-Za-z][A-Za-z .'-]{2,40})\\)").matcher(rawText);
        if (parenName.find() && parenName.group(1) != null) {
            String pc = parenName.group(1).trim();
            if (!pc.contains("@") && !pc.matches("(?i).*(?:upi|ref|utr|avl|bal|a/c).*")) {
                merchant = pc;
            }
        } else {
            Matcher mm = MERCHANT_AFTER_PAT.matcher(rawText);
            if (mm.find() && mm.group(1) != null) {
                String cand = mm.group(1)
                    .replaceAll("\\b[A-Za-z0-9._-]+@[A-Za-z0-9._-]+\\b", "")
                    .trim();
                if (cand.length() >= 3 && !cand.contains("@") && !cand.matches("(?i)(?:a/c|account|card|your|my|upi|vpa).*")) {
                    merchant = cand;
                }
            }
        }

        String date = todayDateStr(tsMs);
        String hash = !utr.isEmpty()
            ? "utr_" + utr
            : source + "_" + Math.abs((date + "|" + amountPaise + "|" + type + "|" + normalizeMerchant(merchant) + "|" + (tsMs / 60000L)).hashCode());

        // SMS and Notifications are already drained by NativeSms / LuminaNotificationListener -> enqueueForDexie=false
        return recordTransaction(context, source, hash, utr, amountPaise, type, merchant, date, tsMs, rawText, false, false);
    }

    public static synchronized JSONArray drainPendingReceipts(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_LEDGER, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_PENDING_RECEIPTS, "[]");
        prefs.edit().putString(KEY_PENDING_RECEIPTS, "[]").apply();
        try {
            return new JSONArray(raw);
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    private static void updateWidgetSnapshotLive(Context context, BudgetSummary budget) {
        try {
            SharedPreferences capPrefs = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
            String raw = capPrefs.getString("kora_widget_data", null);
            JSONObject obj = (raw != null && !raw.isEmpty()) ? new JSONObject(raw) : new JSONObject();
            obj.put("remainingBudget", formatMoney(budget.currency, budget.remainingTodayPaise));
            obj.put("todaySpent", formatMoney(budget.currency, budget.todaySpentPaise));
            obj.put("dailySafeLimit", formatMoney(budget.currency, budget.dailySafePaise));
            obj.put("monthSpent", formatMoney(budget.currency, budget.monthSpentPaise));
            obj.put("updatedAt", new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).format(new Date()));
            capPrefs.edit().putString("kora_widget_data", obj.toString()).apply();
            HeyPalWidgetRefresh.refreshAll(context);
        } catch (Exception ignored) {}
    }

    public static void showTransactionNotification(Context context, String title, String body) {
        if (context == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            return;
        }
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm.getNotificationChannel(CHANNEL_TX) == null) {
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_TX,
                "HeyPal Expense Alerts",
                NotificationManager.IMPORTANCE_HIGH
            );
            ch.setDescription("Instant confirmation for SMS, UPI notifications, and shared receipts");
            nm.createNotificationChannel(ch);
        }

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        openIntent.putExtra(HeyPalNotifPlugin.EXTRA_HEYPAL_ROUTE, "/money/");
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent pi = PendingIntent.getActivity(context, NOTIF_ID_TX, openIntent, flags);

        int smallRes = context.getResources().getIdentifier("ic_stat_heypal", "drawable", context.getPackageName());
        int largeRes = context.getResources().getIdentifier("heypal_notif_icon", "drawable", context.getPackageName());
        NotificationCompat.Builder b = new NotificationCompat.Builder(context, CHANNEL_TX)
            .setSmallIcon(smallRes != 0 ? smallRes : android.R.drawable.ic_dialog_info)
            .setColor(Color.parseColor("#2A6B4F"))
            .setContentTitle(title != null ? title : "HeyPal — Expense Logged")
            .setContentText(body != null ? body : "")
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body != null ? body : ""))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(pi);
        if (largeRes != 0) {
            Bitmap bmp = BitmapFactory.decodeResource(context.getResources(), largeRes);
            if (bmp != null) b.setLargeIcon(bmp);
        }
        try {
            nm.notify(NOTIF_ID_TX, b.build());
        } catch (SecurityException ignored) {}
    }
}
