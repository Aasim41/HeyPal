package com.lumina.smartexpense;

import android.content.ComponentName;
import android.content.Intent;
import android.provider.Settings;
import android.text.TextUtils;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;

@CapacitorPlugin(name = "NativeNotification")
public class NativeNotificationPlugin extends Plugin {
    private static NativeNotificationPlugin instance;

    @Override
    public void load() {
        super.load();
        instance = this;
        if (isListenerEnabled()) {
            LuminaNotificationListener.requestRebindIfNeeded(getContext());
        }
    }

    private boolean isListenerEnabled() {
        String flat = Settings.Secure.getString(
            getContext().getContentResolver(),
            "enabled_notification_listeners"
        );
        if (TextUtils.isEmpty(flat)) return false;
        String selfComponent = new ComponentName(
            getContext().getPackageName(),
            LuminaNotificationListener.class.getName()
        ).flattenToString();
        for (String name : flat.split(":")) {
            ComponentName cn = ComponentName.unflattenFromString(name);
            if (cn != null && cn.flattenToString().equals(selfComponent)) {
                return true;
            }
            if (name.contains(getContext().getPackageName())) {
                return true;
            }
        }
        return false;
    }

    public static void onNotificationCaptured(String packageName, String title, String text, long timestamp) {
        if (instance != null) {
            JSObject ret = new JSObject();
            ret.put("packageName", packageName != null ? packageName : "");
            ret.put("title", title != null ? title : "");
            ret.put("text", text != null ? text : "");
            ret.put("timestamp", timestamp);
            instance.notifyListeners("upiNotificationReceived", ret);
        }
    }

    @PluginMethod
    public void isEnabled(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("enabled", isListenerEnabled());
        call.resolve(ret);
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Could not open Notification Access settings: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void drainPendingNotifications(PluginCall call) {
        JSONArray pending = LuminaNotificationListener.drainPendingNotifications(getContext());
        JSArray out = new JSArray();
        for (int i = 0; i < pending.length(); i++) {
            Object item = pending.opt(i);
            if (item != null) {
                out.put(item);
            }
        }
        JSObject ret = new JSObject();
        ret.put("notifications", out);
        call.resolve(ret);
    }
}
