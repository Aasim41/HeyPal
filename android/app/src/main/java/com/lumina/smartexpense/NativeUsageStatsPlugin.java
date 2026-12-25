package com.lumina.smartexpense;

import android.app.AppOpsManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStats;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Process;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Calendar;
import java.util.List;

/**
 * Passively reads today's foreground screen time and estimates last night's sleep window
 * from the longest phone-inactive gap between 21:00 yesterday and 12:00 today via UsageStatsManager.
 */
@CapacitorPlugin(name = "NativeUsageStats")
public class NativeUsageStatsPlugin extends Plugin {

    private boolean hasUsagePermission() {
        Context ctx = getContext();
        AppOpsManager appOps = (AppOpsManager) ctx.getSystemService(Context.APP_OPS_SERVICE);
        if (appOps == null) return false;
        int mode;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            mode = appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.getPackageName());
        } else {
            mode = appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.getPackageName());
        }
        return mode == AppOpsManager.MODE_ALLOWED;
    }

    @PluginMethod
    public void checkPermission(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", hasUsagePermission());
        call.resolve(ret);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Could not open Usage Access settings: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void getDailyUsage(PluginCall call) {
        JSObject ret = new JSObject();
        if (!hasUsagePermission()) {
            ret.put("granted", false);
            ret.put("screenTimeMin", 0);
            ret.put("detectedSleepHours", 0);
            call.resolve(ret);
            return;
        }

        UsageStatsManager usm = (UsageStatsManager) getContext().getSystemService(Context.USAGE_STATS_SERVICE);
        if (usm == null) {
            ret.put("granted", false);
            ret.put("screenTimeMin", 0);
            ret.put("detectedSleepHours", 0);
            call.resolve(ret);
            return;
        }

        long now = System.currentTimeMillis();

        // 1. Today's foreground screen time (minutes)
        Calendar startOfDay = Calendar.getInstance();
        startOfDay.set(Calendar.HOUR_OF_DAY, 0);
        startOfDay.set(Calendar.MINUTE, 0);
        startOfDay.set(Calendar.SECOND, 0);
        startOfDay.set(Calendar.MILLISECOND, 0);

        long totalFgMs = 0L;
        try {
            List<UsageStats> stats = usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, startOfDay.getTimeInMillis(), now);
            if (stats != null) {
                for (UsageStats s : stats) {
                    if (s.getLastTimeUsed() >= startOfDay.getTimeInMillis()) {
                        totalFgMs += Math.max(0L, s.getTotalTimeInForeground());
                    }
                }
            }
        } catch (Exception ignored) {}
        int screenTimeMin = (int) Math.min(1440L, Math.round(totalFgMs / 60000.0));

        // 2. Last night's sleep analysis via longest screen-inactive gap (21:00 yesterday -> 12:00 today)
        Calendar windowStart = Calendar.getInstance();
        windowStart.add(Calendar.DAY_OF_MONTH, -1);
        windowStart.set(Calendar.HOUR_OF_DAY, 21);
        windowStart.set(Calendar.MINUTE, 0);
        windowStart.set(Calendar.SECOND, 0);
        windowStart.set(Calendar.MILLISECOND, 0);

        Calendar windowEnd = Calendar.getInstance();
        windowEnd.set(Calendar.HOUR_OF_DAY, 12);
        windowEnd.set(Calendar.MINUTE, 0);
        windowEnd.set(Calendar.SECOND, 0);
        windowEnd.set(Calendar.MILLISECOND, 0);
        long endMs = Math.min(now, windowEnd.getTimeInMillis());

        long maxGapMs = 0L;
        long bestStart = 0L;
        long bestEnd = 0L;

        try {
            UsageEvents events = usm.queryEvents(windowStart.getTimeInMillis(), endMs);
            UsageEvents.Event ev = new UsageEvents.Event();
            long prevTs = windowStart.getTimeInMillis();
            boolean hasEvents = false;
            while (events != null && events.hasNextEvent()) {
                events.getNextEvent(ev);
                int type = ev.getEventType();
                if (type == UsageEvents.Event.SCREEN_INTERACTIVE || type == UsageEvents.Event.ACTIVITY_RESUMED) {
                    long gap = ev.getTimeStamp() - prevTs;
                    if (gap > maxGapMs) {
                        maxGapMs = gap;
                        bestStart = prevTs;
                        bestEnd = ev.getTimeStamp();
                    }
                    prevTs = ev.getTimeStamp();
                    hasEvents = true;
                } else if (type == UsageEvents.Event.SCREEN_NON_INTERACTIVE) {
                    prevTs = ev.getTimeStamp();
                    hasEvents = true;
                }
            }
            if (hasEvents) {
                long tailGap = endMs - prevTs;
                if (tailGap > maxGapMs) {
                    maxGapMs = tailGap;
                    bestStart = prevTs;
                    bestEnd = endMs;
                }
            }
        } catch (Exception ignored) {}

        double detectedHrs = 0;
        double rawHrs = maxGapMs / 3600000.0;
        if (rawHrs >= 3.0 && rawHrs <= 13.0) {
            detectedHrs = Math.round(rawHrs * 2.0) / 2.0;
        }

        ret.put("granted", true);
        ret.put("screenTimeMin", screenTimeMin);
        ret.put("detectedSleepHours", detectedHrs);
        ret.put("lastBedtimeMs", bestStart);
        ret.put("lastWakeMs", bestEnd);
        call.resolve(ret);
    }
}
