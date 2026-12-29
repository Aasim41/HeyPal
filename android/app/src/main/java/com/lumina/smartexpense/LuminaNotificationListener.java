package com.lumina.smartexpense;

import android.app.Notification;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

/**
 * Privacy-first local NotificationListenerService that captures payment alerts strictly from
 * whitelisted Indian UPI & mobile banking apps (even for small < ₹500 payments where bank SMS
 * may be disabled). Buffers events locally so nothing is missed while the app is closed.
 */
public class LuminaNotificationListener extends NotificationListenerService {
    public static final String PREFS_NAME = "LuminaNotifBuffer";
    public static final String KEY_PENDING_JSON = "pending_notifications";
    private static final int MAX_BUFFERED_ITEMS = 100;

    private static final Set<String> ALLOWED_PACKAGES = new HashSet<>(Arrays.asList(
        // UPI Apps
        "com.phonepe.app",
        "com.phonepe.app.business",
        "com.google.android.apps.nbu.paisa.user",
        "com.google.android.apps.nbu.paisa.merchant",
        "net.one97.paytm",
        "com.paytm.merchants",
        "in.org.npci.upiapp",
        "com.dreamplug.androidapp", // CRED
        "in.amazon.mShop.android.shopping", // Amazon Pay
        "com.naviapp",
        "com.mobikwik_new",
        "com.fampay.in",
        "money.jupiter",
        "com.epifi.paisa",
        "indwin.c3.shareapp", // Slice
        "money.super.payments",
        // Major Indian Banking Apps
        "com.sbi.lotusintouch",
        "com.sbi.SBIFreedomPlus",
        "com.snapwork.hdfc",
        "com.hdfc.payzapp",
        "com.csam.icici.bank.imobile",
        "com.axis.mobile",
        "com.msf.kbank.mobile",
        "com.kotak811mobilebankingapp",
        "com.idfcfirstbank.optimus",
        "com.bankofbaroda.mconnect",
        "com.Version1", // PNB One
        "com.canarabank.mobility",
        "com.infrasoft.uboi",
        "com.fss.indus",
        "com.indusind.indie",
        "in.yesbank"
    ));

    private static final Pattern HAS_DIGIT_PATTERN = Pattern.compile(".*\\d+.*");
    private static final Map<Integer, Long> RECENT_HASHES = new ConcurrentHashMap<>();
    private static final long DEDUP_WINDOW_MS = 60_000L;

    private static boolean isDuplicateRecent(String pkg, String title, String text) {
        long now = System.currentTimeMillis();
        RECENT_HASHES.entrySet().removeIf(entry -> (now - entry.getValue()) > DEDUP_WINDOW_MS);
        int hash = (pkg + "|" + title + "|" + text).hashCode();
        Long prev = RECENT_HASHES.putIfAbsent(hash, now);
        if (prev != null && (now - prev) < DEDUP_WINDOW_MS) {
            return true;
        }
        RECENT_HASHES.put(hash, now);
        return false;
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null) return;
        String pkg = sbn.getPackageName();
        if (pkg == null || !ALLOWED_PACKAGES.contains(pkg)) return;

        Notification notification = sbn.getNotification();
        if (notification == null || notification.extras == null) return;

        // Skip ongoing silent progress notifications
        if ((notification.flags & Notification.FLAG_ONGOING_EVENT) != 0) return;

        Bundle extras = notification.extras;
        CharSequence titleSeq = extras.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence textSeq = extras.getCharSequence(Notification.EXTRA_TEXT);
        CharSequence bigTextSeq = extras.getCharSequence(Notification.EXTRA_BIG_TEXT);

        String title = titleSeq != null ? titleSeq.toString().trim() : "";
        String body = bigTextSeq != null && bigTextSeq.length() > (textSeq != null ? textSeq.length() : 0)
            ? bigTextSeq.toString().trim()
            : (textSeq != null ? textSeq.toString().trim() : "");

        String combined = (title + " " + body).trim();
        if (combined.isEmpty() || !HAS_DIGIT_PATTERN.matcher(combined).matches()) {
            return;
        }

        if (isDuplicateRecent(pkg, title, body)) {
            return;
        }

        long postTime = sbn.getPostTime() > 0 ? sbn.getPostTime() : System.currentTimeMillis();

        try {
            JSONObject payload = new JSONObject();
            payload.put("packageName", pkg);
            payload.put("title", title);
            payload.put("text", body);
            payload.put("timestamp", postTime);

            // Buffer natively in case WebView is closed/killed
            persistPendingNotification(getApplicationContext(), payload);

            // Update shared cross-source dedup ledger, daily safe-to-spend & widgets immediately in background
            HeyPalExpenseLedger.recordBankMessage(
                getApplicationContext(),
                "auto_notification",
                combined,
                postTime
            );

            // Notify active Capacitor JS bridge if running
            NativeNotificationPlugin.onNotificationCaptured(pkg, title, body, postTime);
        } catch (Exception ignored) {
        }
    }

    public static synchronized void persistPendingNotification(Context context, JSONObject item) {
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String raw = prefs.getString(KEY_PENDING_JSON, "[]");
            JSONArray arr = new JSONArray(raw);
            arr.put(item);

            // Cap buffer length to prevent unbounded SharedPreferences growth
            if (arr.length() > MAX_BUFFERED_ITEMS) {
                JSONArray trimmed = new JSONArray();
                for (int i = arr.length() - MAX_BUFFERED_ITEMS; i < arr.length(); i++) {
                    trimmed.put(arr.get(i));
                }
                arr = trimmed;
            }
            prefs.edit().putString(KEY_PENDING_JSON, arr.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    public static synchronized JSONArray drainPendingNotifications(Context context) {
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String raw = prefs.getString(KEY_PENDING_JSON, "[]");
            prefs.edit().remove(KEY_PENDING_JSON).apply();
            return new JSONArray(raw);
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    public static void requestRebindIfNeeded(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            try {
                NotificationListenerService.requestRebind(
                    new ComponentName(context, LuminaNotificationListener.class)
                );
            } catch (Exception ignored) {
            }
        }
    }
}
