package com.lumina.smartexpense;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.widget.RemoteViews;

import org.json.JSONObject;

public class LuminaWidget extends AppWidgetProvider {

    static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        SharedPreferences prefs = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
        String koraJson = prefs.getString("kora_widget_data", null);

        String displayBudget = "₹--";
        String displayWater = "0% water";
        String displayTask = "Open Kora to set a task";

        if (koraJson != null && !koraJson.isEmpty()) {
            try {
                JSONObject obj = new JSONObject(koraJson);
                displayBudget = obj.optString("remainingBudget", "₹--");
                displayWater = obj.optString("waterText", "0%") + " water";
                displayTask = obj.optString("topTask", "All tasks done");
            } catch (Exception ignored) {
            }
        } else {
            String remainingStr = prefs.getString("remaining_budget", "0");
            try {
                displayBudget = "₹" + Math.round(Float.parseFloat(remainingStr));
            } catch (NumberFormatException ignored) {
            }
        }

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.lumina_widget);
        views.setTextViewText(R.id.widget_budget_text, displayBudget);
        views.setTextViewText(R.id.widget_streak_text, displayWater);
        views.setTextViewText(R.id.widget_budget_label, displayTask);

        views.setOnClickPendingIntent(R.id.widget_add_button, createShortcutIntent(context, "https://localhost/?action=add", 0));
        views.setOnClickPendingIntent(R.id.widget_quick_20_button, createShortcutIntent(context, "https://localhost/?action=add&amount=20", 2));
        views.setOnClickPendingIntent(R.id.widget_quick_50_button, createShortcutIntent(context, "https://localhost/?action=add&amount=50", 3));

        Intent mainIntent = new Intent(context, MainActivity.class);
        mainIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent mainPendingIntent = PendingIntent.getActivity(
            context,
            1,
            mainIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_root, mainPendingIntent);

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }

    private static PendingIntent createShortcutIntent(Context context, String uriStr, int requestCode) {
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

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }
}
