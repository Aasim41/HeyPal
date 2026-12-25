package com.lumina.smartexpense;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

import org.json.JSONObject;

public class HeyPalHabitsWidget extends AppWidgetProvider {

    static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        SharedPreferences prefs = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
        String koraJson = prefs.getString("kora_widget_data", null);

        String doneText = "0/0";
        String streakText = "0d streak";
        String nextText = "Tap to check habits";
        int pct = 0;

        if (koraJson != null && !koraJson.isEmpty()) {
            try {
                JSONObject obj = new JSONObject(koraJson);
                doneText = obj.optString("habitsDoneText", "0/0");
                streakText = obj.optString("habitsStreak", "0d streak");
                nextText = obj.optString("nextHabits", "All habits complete");
                pct = Math.max(0, Math.min(100, obj.optInt("habitsPct", 0)));
            } catch (Exception ignored) {
            }
        }

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.heypal_widget_habits);
        views.setTextViewText(R.id.habits_widget_done, doneText);
        views.setTextViewText(R.id.habits_widget_streak, streakText);
        views.setTextViewText(R.id.habits_widget_next, nextText);
        views.setProgressBar(R.id.habits_widget_progress, 100, pct, false);

        views.setOnClickPendingIntent(
            R.id.habits_widget_root,
            HeyPalWidgetRefresh.createDeepLinkIntent(context, "https://localhost/life/tasks/", 20)
        );
        views.setOnClickPendingIntent(
            R.id.habits_widget_open_button,
            HeyPalWidgetRefresh.createDeepLinkIntent(context, "https://localhost/life/tasks/", 21)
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
