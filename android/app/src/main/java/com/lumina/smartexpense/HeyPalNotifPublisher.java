package com.lumina.smartexpense;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import java.util.Calendar;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Publishes HeyPal scheduled notifications with:
 * - Concept 3 monochrome smallIcon + full-color largeIcon
 * - BroadcastReceiver action buttons (NEVER opens the app!)
 * - Optional deepLink on notification body tap (e.g. /play/ for Games & Level nudges)
 * - Persistent alarm registry in SharedPreferences so BootReceiver replays all alarms after restart
 */
public class HeyPalNotifPublisher extends BroadcastReceiver {
    public static final String PREFS_ALARMS = "heypal_alarm_registry";
    public static final String EXTRA_ID = "id";
    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_BODY = "body";
    public static final String EXTRA_LARGE_BODY = "largeBody";
    public static final String EXTRA_CHANNEL_ID = "channelId";
    public static final String EXTRA_DEEP_LINK = "deepLink";
    public static final String EXTRA_ACTIONS_JSON = "actionsJson";
    public static final String EXTRA_PAYLOAD = "payload";
    public static final String EXTRA_REPEATS = "repeats";
    public static final String EXTRA_HOUR = "hour";
    public static final String EXTRA_MINUTE = "minute";
    public static final String EXTRA_WEEKDAY = "weekday"; // Calendar.DAY_OF_WEEK (1=Sun..7=Sat) or -1

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        int id = intent.getIntExtra(EXTRA_ID, 0);
        String title = intent.getStringExtra(EXTRA_TITLE);
        String body = intent.getStringExtra(EXTRA_BODY);
        String largeBody = intent.getStringExtra(EXTRA_LARGE_BODY);
        String channelId = intent.getStringExtra(EXTRA_CHANNEL_ID);
        String deepLink = intent.getStringExtra(EXTRA_DEEP_LINK);
        String actionsJson = intent.getStringExtra(EXTRA_ACTIONS_JSON);
        String payload = intent.getStringExtra(EXTRA_PAYLOAD);
        boolean repeats = intent.getBooleanExtra(EXTRA_REPEATS, false);
        int hour = intent.getIntExtra(EXTRA_HOUR, -1);
        int minute = intent.getIntExtra(EXTRA_MINUTE, -1);
        int weekday = intent.getIntExtra(EXTRA_WEEKDAY, -1);

        if (channelId == null || channelId.isEmpty()) channelId = "heypal_auto_logs_v2";
        ensureChannel(context, channelId);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, channelId)
            .setContentTitle(title != null ? title : "HeyPal")
            .setContentText(body != null ? body : "")
            .setAutoCancel(true)
            .setColor(Color.parseColor("#2A6B4F"))
            .setPriority(channelId.contains("alarm") ? NotificationCompat.PRIORITY_HIGH : NotificationCompat.PRIORITY_DEFAULT)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC);

        int smallRes = context.getResources().getIdentifier("ic_stat_heypal", "drawable", context.getPackageName());
        builder.setSmallIcon(smallRes != 0 ? smallRes : android.R.drawable.ic_dialog_info);

        int largeRes = context.getResources().getIdentifier("heypal_notif_icon", "drawable", context.getPackageName());
        if (largeRes != 0) {
            Bitmap bmp = BitmapFactory.decodeResource(context.getResources(), largeRes);
            if (bmp != null) builder.setLargeIcon(bmp);
        }

        if (largeBody != null && !largeBody.isEmpty()) {
            builder.setStyle(new NotificationCompat.BigTextStyle().bigText(largeBody));
        }

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        String routePath = extractRoutePath(deepLink);
        if (routePath != null && !routePath.isEmpty()) {
            openIntent.putExtra(HeyPalNotifPlugin.EXTRA_HEYPAL_ROUTE, routePath);
        }
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent contentPi = PendingIntent.getActivity(context, id, openIntent, piFlags);
        builder.setContentIntent(contentPi);

        // Action buttons use BroadcastReceiver -> NEVER opens the app!
        if (actionsJson != null && !actionsJson.isEmpty()) {
            try {
                JSONArray actions = new JSONArray(actionsJson);
                for (int i = 0; i < actions.length() && i < 3; i++) {
                    JSONObject act = actions.getJSONObject(i);
                    String actId = act.optString("id", "");
                    String actTitle = act.optString("title", "");
                    if (actId.isEmpty() || actTitle.isEmpty()) continue;

                    Intent actIntent = new Intent(context, NotificationSilentActionReceiver.class);
                    actIntent.putExtra(NotificationSilentActionReceiver.EXTRA_NOTIF_ID, id);
                    actIntent.putExtra(NotificationSilentActionReceiver.EXTRA_ACTION_ID, actId);
                    actIntent.putExtra(NotificationSilentActionReceiver.EXTRA_TITLE, title);
                    actIntent.putExtra(NotificationSilentActionReceiver.EXTRA_BODY, body);
                    actIntent.putExtra(NotificationSilentActionReceiver.EXTRA_CHANNEL_ID, channelId);
                    actIntent.putExtra(NotificationSilentActionReceiver.EXTRA_PAYLOAD, payload != null ? payload : "{}");

                    int actReqCode = id * 10 + i + 1;
                    PendingIntent actPi = PendingIntent.getBroadcast(context, actReqCode, actIntent, piFlags);
                    builder.addAction(0, actTitle, actPi);
                }
            } catch (Exception ignored) {}
        }

        try {
            Notification notification = builder.build();
            NotificationManagerCompat.from(context).notify(id, notification);
        } catch (SecurityException ignored) {}

        // Reschedule repeating alarm, or remove completed one-shot from registry
        if (repeats && hour >= 0 && minute >= 0) {
            scheduleNext(context, intent, id, hour, minute, weekday);
        } else {
            removeSavedAlarm(context, id);
        }
    }

    private static String extractRoutePath(String deepLink) {
        if (deepLink == null || deepLink.trim().isEmpty()) return "";
        String trimmed = deepLink.trim();
        if (trimmed.startsWith("/")) return trimmed;
        try {
            Uri uri = Uri.parse(trimmed);
            String path = uri.getPath();
            return (path != null && !path.isEmpty()) ? path : "";
        } catch (Exception ignored) {
            return "";
        }
    }

    public static void saveAlarmSpec(Context context, int id, JSONObject item) {
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_ALARMS, Context.MODE_PRIVATE);
            prefs.edit().putString(String.valueOf(id), item.toString()).apply();
        } catch (Exception ignored) {}
    }

    public static void removeSavedAlarm(Context context, int id) {
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_ALARMS, Context.MODE_PRIVATE);
            prefs.edit().remove(String.valueOf(id)).apply();
        } catch (Exception ignored) {}
    }

    public static boolean scheduleFromJson(Context context, JSONObject item, boolean persist) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null || item == null) return false;
        try {
            int id = item.getInt("id");
            String title = item.optString("title", "HeyPal");
            String body = item.optString("body", "");
            String largeBody = item.optString("largeBody", "");
            String channelId = item.optString("channelId", "heypal_auto_logs_v2");
            String deepLink = item.optString("deepLink", "");
            JSONArray actions = item.optJSONArray("actions");
            JSONObject extra = item.optJSONObject("extra");
            boolean repeats = item.optBoolean("repeats", false);
            int hour = item.optInt("hour", -1);
            int minute = item.optInt("minute", -1);
            int weekday = item.optInt("weekday", -1);
            long atMs = item.optLong("atMs", 0L);

            ensureChannel(context, channelId);

            long triggerAt;
            if (atMs > System.currentTimeMillis() + 1000) {
                triggerAt = atMs;
            } else if (repeats && hour >= 0 && minute >= 0) {
                triggerAt = computeNextTriggerMs(hour, minute, weekday);
            } else if (hour >= 0 && minute >= 0 && atMs == 0L) {
                triggerAt = computeNextTriggerMs(hour, minute, weekday);
            } else {
                // Past one-shot alarm — remove stale entry
                removeSavedAlarm(context, id);
                return false;
            }

            Intent pub = new Intent(context, HeyPalNotifPublisher.class);
            pub.putExtra(EXTRA_ID, id);
            pub.putExtra(EXTRA_TITLE, title);
            pub.putExtra(EXTRA_BODY, body);
            pub.putExtra(EXTRA_LARGE_BODY, largeBody);
            pub.putExtra(EXTRA_CHANNEL_ID, channelId);
            pub.putExtra(EXTRA_DEEP_LINK, deepLink);
            pub.putExtra(EXTRA_ACTIONS_JSON, actions != null ? actions.toString() : "[]");
            pub.putExtra(EXTRA_PAYLOAD, extra != null ? extra.toString() : "{}");
            pub.putExtra(EXTRA_REPEATS, repeats);
            pub.putExtra(EXTRA_HOUR, hour);
            pub.putExtra(EXTRA_MINUTE, minute);
            pub.putExtra(EXTRA_WEEKDAY, weekday);

            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
            PendingIntent pi = PendingIntent.getBroadcast(context, id, pub, piFlags);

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

            if (persist) {
                saveAlarmSpec(context, id, item);
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public static void ensureChannel(Context context, String channelId) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (nm.getNotificationChannel(channelId) != null) return;
        boolean isAlarm = channelId.contains("alarm");
        NotificationChannel ch = new NotificationChannel(
            channelId,
            isAlarm ? "HeyPal Alarms" : "HeyPal Daily Check-Ins",
            isAlarm ? NotificationManager.IMPORTANCE_HIGH : NotificationManager.IMPORTANCE_DEFAULT
        );
        ch.setDescription(isAlarm ? "Alarms and medicine reminders" : "Daily check-ins, games, and summary");
        ch.enableVibration(true);
        nm.createNotificationChannel(ch);
    }

    public static long computeNextTriggerMs(int hour, int minute, int weekday) {
        Calendar now = Calendar.getInstance();
        Calendar cal = Calendar.getInstance();
        cal.set(Calendar.HOUR_OF_DAY, hour);
        cal.set(Calendar.MINUTE, minute);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);

        if (weekday >= 1 && weekday <= 7) {
            cal.set(Calendar.DAY_OF_WEEK, weekday);
            if (cal.getTimeInMillis() <= now.getTimeInMillis() + 2000) {
                cal.add(Calendar.WEEK_OF_YEAR, 1);
            }
        } else {
            if (cal.getTimeInMillis() <= now.getTimeInMillis() + 2000) {
                cal.add(Calendar.DAY_OF_MONTH, 1);
            }
        }
        return cal.getTimeInMillis();
    }

    public static void scheduleNext(Context context, Intent template, int id, int hour, int minute, int weekday) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Intent nextIntent = new Intent(context, HeyPalNotifPublisher.class);
        if (template.getExtras() != null) nextIntent.putExtras(template.getExtras());
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent pi = PendingIntent.getBroadcast(context, id, nextIntent, flags);
        long triggerAt = computeNextTriggerMs(hour, minute, weekday);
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
}
