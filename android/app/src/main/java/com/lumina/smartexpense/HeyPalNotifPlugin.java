package com.lumina.smartexpense;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Schedules HeyPal notifications with silent BroadcastReceiver action buttons
 * so tapping "+0.25 L", "Great", "Taken", "Done", or "Snooze" never launches the app.
 */
@CapacitorPlugin(name = "HeyPalNotif")
public class HeyPalNotifPlugin extends Plugin {

    @PluginMethod
    public void scheduleSilent(PluginCall call) {
        JSArray list = call.getArray("notifications");
        if (list == null) {
            call.reject("Missing notifications array");
            return;
        }
        Context ctx = getContext();
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            call.reject("AlarmManager unavailable");
            return;
        }
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
        int count = 0;

        try {
            for (int i = 0; i < list.length(); i++) {
                JSONObject item = list.getJSONObject(i);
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

                HeyPalNotifPublisher.ensureChannel(ctx, channelId);

                Intent pub = new Intent(ctx, HeyPalNotifPublisher.class);
                pub.putExtra(HeyPalNotifPublisher.EXTRA_ID, id);
                pub.putExtra(HeyPalNotifPublisher.EXTRA_TITLE, title);
                pub.putExtra(HeyPalNotifPublisher.EXTRA_BODY, body);
                pub.putExtra(HeyPalNotifPublisher.EXTRA_LARGE_BODY, largeBody);
                pub.putExtra(HeyPalNotifPublisher.EXTRA_CHANNEL_ID, channelId);
                pub.putExtra(HeyPalNotifPublisher.EXTRA_DEEP_LINK, deepLink);
                pub.putExtra(HeyPalNotifPublisher.EXTRA_ACTIONS_JSON, actions != null ? actions.toString() : "[]");
                pub.putExtra(HeyPalNotifPublisher.EXTRA_PAYLOAD, extra != null ? extra.toString() : "{}");
                pub.putExtra(HeyPalNotifPublisher.EXTRA_REPEATS, repeats);
                pub.putExtra(HeyPalNotifPublisher.EXTRA_HOUR, hour);
                pub.putExtra(HeyPalNotifPublisher.EXTRA_MINUTE, minute);
                pub.putExtra(HeyPalNotifPublisher.EXTRA_WEEKDAY, weekday);

                PendingIntent pi = PendingIntent.getBroadcast(ctx, id, pub, piFlags);
                long triggerAt;
                if (atMs > System.currentTimeMillis() + 1000) {
                    triggerAt = atMs;
                } else if (hour >= 0 && minute >= 0) {
                    triggerAt = HeyPalNotifPublisher.computeNextTriggerMs(hour, minute, weekday);
                } else {
                    continue;
                }

                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !am.canScheduleExactAlarms()) {
                        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                    } else {
                        am.setExact(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                    }
                    count++;
                } catch (SecurityException ignored) {
                    am.set(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                    count++;
                }
            }
            JSObject ret = new JSObject();
            ret.put("scheduled", count);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("scheduleSilent failed: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void cancelSilent(PluginCall call) {
        JSArray ids = call.getArray("ids");
        if (ids == null) {
            call.resolve();
            return;
        }
        Context ctx = getContext();
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
        try {
            for (int i = 0; i < ids.length(); i++) {
                int id = ids.getInt(i);
                Intent pub = new Intent(ctx, HeyPalNotifPublisher.class);
                PendingIntent pi = PendingIntent.getBroadcast(ctx, id, pub, piFlags);
                if (am != null && pi != null) am.cancel(pi);
            }
        } catch (Exception ignored) {}
        call.resolve();
    }

    @PluginMethod
    public void drainPendingActions(PluginCall call) {
        JSONArray queued = NotificationSilentActionReceiver.drainQueue(getContext());
        JSArray out = new JSArray();
        for (int i = 0; i < queued.length(); i++) {
            Object item = queued.opt(i);
            if (item != null) out.put(item);
        }
        JSObject ret = new JSObject();
        ret.put("actions", out);
        call.resolve(ret);
    }

    @PluginMethod
    public void refreshWidgets(PluginCall call) {
        HeyPalWidgetRefresh.refreshAll(getContext());
        call.resolve();
    }
}
