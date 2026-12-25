package com.lumina.smartexpense;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;

/**
 * Shared helper for refreshing all 4 HeyPal Home Screen widgets instantly
 * and creating deep-link PendingIntents.
 */
public final class HeyPalWidgetRefresh {

    private HeyPalWidgetRefresh() {}

    static PendingIntent createDeepLinkIntent(Context context, String uriStr, int requestCode) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction(Intent.ACTION_VIEW);
        intent.setData(Uri.parse(uriStr));
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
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
        } catch (Exception ignored) {
        }
    }
}
