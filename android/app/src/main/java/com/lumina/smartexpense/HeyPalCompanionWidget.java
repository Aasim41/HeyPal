package com.lumina.smartexpense;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

import org.json.JSONObject;

public class HeyPalCompanionWidget extends AppWidgetProvider {

    static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        SharedPreferences prefs = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
        String koraJson = prefs.getString("kora_widget_data", null);

        String buddyName = "HeyPal";
        String levelText = "Lv.1";
        String hintText = "Ready for a calm session?";
        String focusText = "Focus: 0m";
        String bondText = "Bond: 50%";
        int xpPct = 0;

        if (koraJson != null && !koraJson.isEmpty()) {
            try {
                JSONObject obj = new JSONObject(koraJson);
                buddyName = obj.optString("buddyName", "HeyPal");
                levelText = obj.optString("levelText", "Lv.1");
                hintText = obj.optString("companionHint", "Ready for a calm session?");
                focusText = obj.optString("focusTodayText", "Focus: 0m");
                bondText = obj.optString("bondText", "Bond: 50%");
                xpPct = Math.max(0, Math.min(100, obj.optInt("xpPct", 0)));
            } catch (Exception ignored) {
            }
        }

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.heypal_widget_companion);
        views.setTextViewText(R.id.companion_widget_name, buddyName);
        views.setTextViewText(R.id.companion_widget_level, levelText);
        views.setTextViewText(R.id.companion_widget_hint, hintText);
        views.setTextViewText(R.id.companion_widget_focus, focusText);
        views.setTextViewText(R.id.companion_widget_bond, bondText);
        views.setProgressBar(R.id.companion_widget_progress, 100, xpPct, false);

        views.setOnClickPendingIntent(
            R.id.companion_widget_root,
            HeyPalWidgetRefresh.createDeepLinkIntent(context, "https://localhost/chat/", 40)
        );
        views.setOnClickPendingIntent(
            R.id.companion_widget_focus_btn,
            HeyPalWidgetRefresh.createDeepLinkIntent(context, "https://localhost/life/focus/", 41)
        );
        views.setOnClickPendingIntent(
            R.id.companion_widget_chat_btn,
            HeyPalWidgetRefresh.createDeepLinkIntent(context, "https://localhost/chat/", 42)
        );

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }
}
