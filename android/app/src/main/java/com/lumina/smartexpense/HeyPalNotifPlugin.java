package com.lumina.smartexpense;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Schedules HeyPal notifications with silent BroadcastReceiver action buttons,
 * persists alarm specs for BootReceiver replay after phone restarts,
 * refreshes home screen widgets, and exposes battery-optimization helpers.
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
        int count = 0;

        try {
            for (int i = 0; i < list.length(); i++) {
                JSONObject item = list.getJSONObject(i);
                if (HeyPalNotifPublisher.scheduleFromJson(ctx, item, true)) {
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
                HeyPalNotifPublisher.removeSavedAlarm(ctx, id);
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

    @PluginMethod
    public void clearLaunchUrl(PluginCall call) {
        try {
            if (getActivity() != null) {
                getActivity().runOnUiThread(() -> {
                    Intent cur = getActivity().getIntent();
                    if (cur != null) {
                        cur.setData(null);
                        cur.setAction(Intent.ACTION_MAIN);
                        getActivity().setIntent(cur);
                    }
                });
            }
        } catch (Exception ignored) {}
        call.resolve();
    }

    @PluginMethod
    public void isIgnoringBatteryOptimizations(PluginCall call) {
        boolean ignoring = true;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
                ignoring = pm == null || pm.isIgnoringBatteryOptimizations(getContext().getPackageName());
            }
        } catch (Exception ignored) {}
        JSObject ret = new JSObject();
        ret.put("ignoring", ignoring);
        call.resolve(ret);
    }

    @PluginMethod
    public void openBatteryOptimizationSettings(PluginCall call) {
        Context ctx = getContext();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Intent settings = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(settings);
            }
            call.resolve();
        } catch (Exception e) {
            try {
                Intent appSettings = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                appSettings.setData(Uri.parse("package:" + ctx.getPackageName()));
                appSettings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(appSettings);
                call.resolve();
            } catch (Exception ex) {
                call.reject("Could not open battery settings: " + ex.getMessage());
            }
        }
    }
}
