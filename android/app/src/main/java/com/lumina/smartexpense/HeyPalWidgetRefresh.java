package com.lumina.smartexpense;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.widget.RemoteViews;

import org.json.JSONObject;

/**
 * Shared helper for refreshing all 5 HeyPal Home Screen widgets instantly,
 * creating deep-link PendingIntents, and creating silent BroadcastReceiver actions
 * that NEVER launch the app.
 */
public final class HeyPalWidgetRefresh {

    private HeyPalWidgetRefresh() {}

    static boolean isPineTheme(JSONObject obj) {
        return obj != null && "pine".equals(obj.optString("widgetTheme", "cream"));
    }

    static void applyRootBg(RemoteViews views, int rootId, boolean pine, int defaultDrawableRes) {
        views.setInt(rootId, "setBackgroundResource", pine ? R.drawable.heypal_widget_bg_pine : defaultDrawableRes);
    }

    static void applyPillBg(RemoteViews views, int pillId, boolean pine, int defaultDrawableRes) {
        views.setInt(pillId, "setBackgroundResource", pine ? R.drawable.heypal_widget_pill_pine_soft : defaultDrawableRes);
    }

    static PendingIntent createDeepLinkIntent(Context context, String uriStr, int requestCode) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        String routePath = uriStr;
        if (routePath != null && routePath.startsWith("http")) {
            try {
                String p = Uri.parse(routePath).getPath();
                routePath = (p != null && !p.isEmpty()) ? p : "/";
            } catch (Exception ignored) {
                routePath = "/";
            }
        }
        if (routePath != null && !routePath.isEmpty() && !"/".equals(routePath)) {
            intent.putExtra(HeyPalNotifPlugin.EXTRA_HEYPAL_ROUTE, routePath);
        }
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getActivity(context, requestCode, intent, flags);
    }

    static PendingIntent createSilentActionIntent(
        Context context,
        String actionId,
        String payloadJson,
        int requestCode
    ) {
        Intent intent = new Intent(context, NotificationSilentActionReceiver.class);
        intent.setAction("com.vektorlabs.heypal.WIDGET_ACTION_" + actionId + "_" + requestCode);
        intent.putExtra(NotificationSilentActionReceiver.EXTRA_NOTIF_ID, -1);
        intent.putExtra(NotificationSilentActionReceiver.EXTRA_ACTION_ID, actionId);
        intent.putExtra(NotificationSilentActionReceiver.EXTRA_PAYLOAD, payloadJson != null ? payloadJson : "{}");
        intent.putExtra(NotificationSilentActionReceiver.EXTRA_FROM_WIDGET, true);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getBroadcast(context, requestCode, intent, flags);
    }

    public static void refreshAll(Context context) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            if (mgr == null) return;

            int[] dailyIds = mgr.getAppWidgetIds(new ComponentName(context, LuminaWidget.class));
            for (int id : dailyIds) {
                LuminaWidget.updateAppWidget(context, mgr, id);
            }

            int[] habitsIds = mgr.getAppWidgetIds(new ComponentName(context, HeyPalHabitsWidget.class));
            for (int id : habitsIds) {
                HeyPalHabitsWidget.updateAppWidget(context, mgr, id);
            }

            int[] healthIds = mgr.getAppWidgetIds(new ComponentName(context, HeyPalHealthWidget.class));
            for (int id : healthIds) {
                HeyPalHealthWidget.updateAppWidget(context, mgr, id);
            }

            int[] companionIds = mgr.getAppWidgetIds(new ComponentName(context, HeyPalCompanionWidget.class));
            for (int id : companionIds) {
                HeyPalCompanionWidget.updateAppWidget(context, mgr, id);
            }

            int[] workoutIds = mgr.getAppWidgetIds(new ComponentName(context, HeyPalWorkoutWidget.class));
            for (int id : workoutIds) {
                HeyPalWorkoutWidget.updateAppWidget(context, mgr, id);
            }
        } catch (Exception ignored) {
        }
    }
}
