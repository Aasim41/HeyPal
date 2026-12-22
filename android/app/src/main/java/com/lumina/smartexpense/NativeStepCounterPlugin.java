package com.lumina.smartexpense;

import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Reads today's step count directly from Android's low-power hardware TYPE_STEP_COUNTER sensor.
 * Stores a daily baseline in SharedPreferences and gracefully handles device reboots.
 */
@CapacitorPlugin(
    name = "NativeStepCounter",
    permissions = {
        @Permission(strings = { Manifest.permission.ACTIVITY_RECOGNITION }, alias = "activity")
    }
)
public class NativeStepCounterPlugin extends Plugin {
    private static final String PREFS_NAME = "heypal_steps_prefs";
    private static final String KEY_DATE = "baseline_date";
    private static final String KEY_BASELINE = "baseline_total";
    private static final String KEY_LAST_RAW = "last_raw_total";
    private static final String KEY_LAST_TODAY = "last_today_steps";

    private String todayStr() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    private boolean hasActivityPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return true;
        return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACTIVITY_RECOGNITION)
            == PackageManager.PERMISSION_GRANTED;
    }

    private Sensor getStepSensor() {
        SensorManager sm = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
        if (sm == null) return null;
        return sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
    }

    private int updateAndComputeTodaySteps(float rawTotal) {
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String today = todayStr();
        String savedDate = prefs.getString(KEY_DATE, "");
        float baseline = prefs.getFloat(KEY_BASELINE, -1f);
        float lastRaw = prefs.getFloat(KEY_LAST_RAW, -1f);
        int lastToday = prefs.getInt(KEY_LAST_TODAY, 0);

        int computed;
        if (!today.equals(savedDate) || baseline < 0f) {
            // New day or very first reading: anchor today's baseline at current hardware counter
            baseline = rawTotal;
            computed = 0;
        } else if (rawTotal < lastRaw) {
            // Device rebooted and hardware counter reset to 0: keep steps already logged today
            baseline = rawTotal - lastToday;
            computed = lastToday;
        } else {
            computed = Math.max(lastToday, Math.round(rawTotal - baseline));
        }

        prefs.edit()
            .putString(KEY_DATE, today)
            .putFloat(KEY_BASELINE, baseline)
            .putFloat(KEY_LAST_RAW, rawTotal)
            .putInt(KEY_LAST_TODAY, computed)
            .apply();

        return computed;
    }

    private int getStoredTodaySteps() {
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String today = todayStr();
        if (!today.equals(prefs.getString(KEY_DATE, ""))) {
            return 0;
        }
        return Math.max(0, prefs.getInt(KEY_LAST_TODAY, 0));
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("available", getStepSensor() != null);
        call.resolve(ret);
    }

    @PluginMethod
    public void checkPermission(PluginCall call) {
        JSObject ret = new JSObject();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            ret.put("activity", "granted");
        } else if (hasActivityPermission()) {
            ret.put("activity", "granted");
        } else {
            PermissionState state = getPermissionState("activity");
            ret.put("activity", state == PermissionState.DENIED ? "denied" : "prompt");
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || hasActivityPermission()) {
            JSObject ret = new JSObject();
            ret.put("activity", "granted");
            call.resolve(ret);
            return;
        }
        requestPermissionForAlias("activity", call, "activityPermissionCallback");
    }

    @PermissionCallback
    private void activityPermissionCallback(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("activity", hasActivityPermission() ? "granted" : "denied");
        call.resolve(ret);
    }

    @PluginMethod
    public void getTodaySteps(PluginCall call) {
        final SensorManager sm = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
        final Sensor sensor = sm != null ? sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) : null;
        if (sensor == null) {
            JSObject ret = new JSObject();
            ret.put("available", false);
            ret.put("steps", 0);
            ret.put("permission", hasActivityPermission() ? "granted" : "denied");
            call.resolve(ret);
            return;
        }

        if (!hasActivityPermission()) {
            JSObject ret = new JSObject();
            ret.put("available", true);
            ret.put("steps", getStoredTodaySteps());
            ret.put("permission", "denied");
            call.resolve(ret);
            return;
        }

        final boolean[] resolved = { false };
        final Handler handler = new Handler(Looper.getMainLooper());
        final SensorEventListener[] listenerRef = new SensorEventListener[1];

        final Runnable timeoutTask = () -> {
            if (!resolved[0]) {
                resolved[0] = true;
                try {
                    if (listenerRef[0] != null) sm.unregisterListener(listenerRef[0]);
                } catch (Exception ignored) {}
                JSObject ret = new JSObject();
                ret.put("available", true);
                ret.put("steps", getStoredTodaySteps());
                ret.put("permission", "granted");
                call.resolve(ret);
            }
        };

        listenerRef[0] = new SensorEventListener() {
            @Override
            public void onSensorChanged(SensorEvent event) {
                if (resolved[0] || event == null || event.values == null || event.values.length == 0) return;
                resolved[0] = true;
                handler.removeCallbacks(timeoutTask);
                try {
                    sm.unregisterListener(this);
                } catch (Exception ignored) {}
                int steps = updateAndComputeTodaySteps(event.values[0]);
                JSObject ret = new JSObject();
                ret.put("available", true);
                ret.put("steps", steps);
                ret.put("permission", "granted");
                call.resolve(ret);
            }

            @Override
            public void onAccuracyChanged(Sensor s, int accuracy) {}
        };

        try {
            boolean ok = sm.registerListener(listenerRef[0], sensor, SensorManager.SENSOR_DELAY_NORMAL);
            if (!ok) {
                timeoutTask.run();
                return;
            }
            handler.postDelayed(timeoutTask, 1200);
        } catch (Exception e) {
            timeoutTask.run();
        }
    }
}
