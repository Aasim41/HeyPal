package com.lumina.smartexpense;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Handles HeyPal notification action button taps SILENTLY in the background.
 * Uses BroadcastReceiver instead of Activity so tapping "+0.25 L", "Great", "Taken",
 * "Done", or "Snooze" NEVER opens or foregrounds the app.
 */
public class NotificationSilentActionReceiver extends BroadcastReceiver {
    public static final String PREFS_NAME = "heypal_silent_actions";
    public static final String KEY_QUEUE = "queued_actions";

    public static final String EXTRA_NOTIF_ID = "heypal_notif_id";
    public static final String EXTRA_ACTION_ID = "heypal_action_id";
    public static final String EXTRA_TITLE = "heypal_title";
    public static final String EXTRA_BODY = "heypal_body";
    public static final String EXTRA_CHANNEL_ID = "heypal_channel_id";
    public static final String EXTRA_PAYLOAD = "heypal_payload";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        int notifId = intent.getIntExtra(EXTRA_NOTIF_ID, -1);
        String actionId = intent.getStringExtra(EXTRA_ACTION_ID);
        String title = intent.getStringExtra(EXTRA_TITLE);
        String body = intent.getStringExtra(EXTRA_BODY);
        String channelId = intent.getStringExtra(EXTRA_CHANNEL_ID);
        String payload = intent.getStringExtra(EXTRA_PAYLOAD);

        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null && notifId != -1) {
            nm.cancel(notifId);
        }

        if (actionId == null || actionId.isEmpty()) return;

        // Ignore pure dismiss actions
        if ("morn_later".equals(actionId) || "night_later".equals(actionId)) {
            return;
        }

        // Handle Snooze natively via AlarmManager without opening the app
        if ("rem_snooze".equals(actionId) || "med_snooze".equals(actionId)) {
            long delayMs = "med_snooze".equals(actionId) ? 15L * 60_000L : 10L * 60_000L;
            long triggerAt = System.currentTimeMillis() + delayMs;
            int snoozeId = (int) (System.currentTimeMillis() & 0x0FFFFFFF);
            Intent pub = new Intent(context, HeyPalNotifPublisher.class);
            pub.putExtra(HeyPalNotifPublisher.EXTRA_ID, snoozeId);
            pub.putExtra(HeyPalNotifPublisher.EXTRA_TITLE, title != null ? title : "HeyPal Alarm");
            pub.putExtra(HeyPalNotifPublisher.EXTRA_BODY, body != null ? body + " (snoozed)" : "Snoozed alarm");
            pub.putExtra(HeyPalNotifPublisher.EXTRA_CHANNEL_ID, channelId != null ? channelId : "heypal_alarms_v2");
            pub.putExtra(HeyPalNotifPublisher.EXTRA_REPEATS, false);
            pub.putExtra(HeyPalNotifPublisher.EXTRA_PAYLOAD, payload != null ? payload : "{}");
            pub.putExtra(
                HeyPalNotifPublisher.EXTRA_ACTIONS_JSON,
                "med_snooze".equals(actionId)
                    ? "[{\"id\":\"med_taken\",\"title\":\"Taken\"},{\"id\":\"med_snooze\",\"title\":\"Snooze 15m\"}]"
                    : "[{\"id\":\"rem_done\",\"title\":\"Done\"},{\"id\":\"rem_snooze\",\"title\":\"Snooze 10m\"}]"
            );
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
            PendingIntent pi = PendingIntent.getBroadcast(context, snoozeId, pub, flags);
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            if (am != null) {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !am.canScheduleExactAlarms()) {
                        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                    } else {
                        am.setExact(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                    }
                } catch (SecurityException ignored) {
                    am.set(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                }
            }
            return;
        }

        // Queue action silently for IndexedDB sync next time user opens the app
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String raw = prefs.getString(KEY_QUEUE, "[]");
            JSONArray arr = new JSONArray(raw);
            JSONObject entry = new JSONObject();
            entry.put("actionId", actionId);
            entry.put("ts", System.currentTimeMillis());
            if (payload != null && !payload.isEmpty()) {
                entry.put("extra", new JSONObject(payload));
            } else {
                entry.put("extra", new JSONObject());
            }
            arr.put(entry);
            prefs.edit().putString(KEY_QUEUE, arr.toString()).apply();
        } catch (Exception ignored) {}

        // Update quick confirmation notification silently? Simply cancel cleanly — zero interruption!
        // Optional subtle update for water/mood is avoided so notification shade stays clean.
    }

    public static JSONArray drainQueue(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_QUEUE, "[]");
        prefs.edit().putString(KEY_QUEUE, "[]").apply();
        try {
            return new JSONArray(raw);
        } catch (Exception e) {
            return new JSONArray();
        }
    }
}
