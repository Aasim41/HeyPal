package com.lumina.smartexpense;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.util.Map;
import org.json.JSONObject;

/**
 * Replays every persisted HeyPal alarm after device reboot, app update,
 * clock change, or timezone change — and refreshes all 4 home screen widgets.
 */
public class HeyPalBootReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();
        if (action == null) return;

        if (!Intent.ACTION_BOOT_COMPLETED.equals(action)
            && !Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
            && !Intent.ACTION_TIME_CHANGED.equals(action)
            && !Intent.ACTION_TIMEZONE_CHANGED.equals(action)
            && !"android.intent.action.QUICKBOOT_POWERON".equals(action)) {
            return;
        }

        try {
            SharedPreferences prefs = context.getSharedPreferences(
                HeyPalNotifPublisher.PREFS_ALARMS,
                Context.MODE_PRIVATE
            );
            Map<String, ?> all = prefs.getAll();
            for (Map.Entry<String, ?> entry : all.entrySet()) {
                Object val = entry.getValue();
                if (!(val instanceof String)) continue;
                try {
                    JSONObject item = new JSONObject((String) val);
                    HeyPalNotifPublisher.scheduleFromJson(context, item, false);
                } catch (Exception ignored) {
                }
            }
        } catch (Exception ignored) {
        }

        HeyPalWidgetRefresh.refreshAll(context);
    }
}
