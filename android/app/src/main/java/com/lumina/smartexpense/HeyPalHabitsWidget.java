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
        String topHabitId = "";
        String topHabitName = "";
        int pct = 0;
        boolean pineTheme = false;

        if (koraJson != null && !koraJson.isEmpty()) {
            try {
                JSONObject obj = new JSONObject(koraJson);
                pineTheme = HeyPalWidgetRefresh.isPineTheme(obj);
                doneText = obj.optString("habitsDoneText", "0/0");
                streakText = obj.optString("habitsStreak", "0d streak");
                nextText = obj.optString("nextHabits", "All habits complete");
                topHabitId = obj.optString("topPendingHabitId", "");
                topHabitName = obj.optString("topPendingHabitName", "");
                pct = Math.max(0, Math.min(100, obj.optInt("habitsPct", 0)));
            } catch (Exception ignored) {
            }
        }

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.heypal_widget_habits);
        views.setTextViewText(R.id.habits_widget_done, doneText);
        views.setTextViewText(R.id.habits_widget_streak, streakText);
        views.setTextViewText(R.id.habits_widget_next, nextText);
        views.setProgressBar(R.id.habits_widget_progress, 100, pct, false);

        HeyPalWidgetRefresh.applyRootBg(views, R.id.habits_widget_root, pineTheme, R.drawable.heypal_widget_bg_sage);
        views.setTextColor(R.id.habits_widget_streak, pineTheme ? 0xFF7CE0B9 : 0xFF1D7A5F);
        views.setTextColor(R.id.habits_widget_done, pineTheme ? 0xFFFAF6F1 : 0xFF1A382B);
        views.setTextColor(R.id.habits_widget_next, pineTheme ? 0xFFCBE8DA : 0xFF3A5848);

        views.setOnClickPendingIntent(
            R.id.habits_widget_root,
            HeyPalWidgetRefresh.createDeepLinkIntent(context, "https://localhost/life/tasks/", 20)
        );

        if (topHabitId != null && !topHabitId.isEmpty()) {
            String btnLabel = topHabitName.isEmpty() ? "Check Top" : "Done: " + topHabitName;
            if (btnLabel.length() > 16) {
                btnLabel = btnLabel.substring(0, 15) + "…";
            }
            views.setTextViewText(R.id.habits_widget_open_button, btnLabel);
            String payloadJson = "{}";
            try {
                JSONObject p = new JSONObject();
                p.put("habitId", topHabitId);
                payloadJson = p.toString();
            } catch (Exception ignored) {}
            views.setOnClickPendingIntent(
                R.id.habits_widget_open_button,
                HeyPalWidgetRefresh.createSilentActionIntent(context, "habit_done", payloadJson, 210)
            );
        } else {
            views.setTextViewText(R.id.habits_widget_open_button, "Open Habits");
            views.setOnClickPendingIntent(
                R.id.habits_widget_open_button,
                HeyPalWidgetRefresh.createDeepLinkIntent(context, "https://localhost/life/tasks/", 21)
            );
        }

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }
}
