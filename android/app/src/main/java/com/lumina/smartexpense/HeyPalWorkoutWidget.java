package com.lumina.smartexpense;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

import org.json.JSONObject;

public class HeyPalWorkoutWidget extends AppWidgetProvider {

    static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        SharedPreferences prefs = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
        String koraJson = prefs.getString("kora_widget_data", null);

        String daysText = "0/4";
        String streakText = "0d streak";
        String todayText = "Tap to log workout";
        boolean enabled = true;
        int pct = 0;
        boolean pineTheme = false;

        if (koraJson != null && !koraJson.isEmpty()) {
            try {
                JSONObject obj = new JSONObject(koraJson);
                pineTheme = HeyPalWidgetRefresh.isPineTheme(obj);
                enabled = obj.optBoolean("workoutsEnabled", false);
                daysText = obj.optString("workoutWeekText", "0/4");
                streakText = obj.optString("workoutStreak", "0d streak");
                todayText = obj.optString("workoutTodayText", "Tap to log workout");
                pct = Math.max(0, Math.min(100, obj.optInt("workoutWeekPct", 0)));
            } catch (Exception ignored) {
            }
        }

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.heypal_widget_workout);
        views.setTextViewText(R.id.workout_widget_days, enabled ? daysText : "Off");
        views.setTextViewText(R.id.workout_widget_streak, enabled ? streakText : "Opt-in");
        views.setTextViewText(R.id.workout_widget_today, enabled ? todayText : "Enable Workout in Account");
        views.setProgressBar(R.id.workout_widget_progress, 100, enabled ? pct : 0, false);

        HeyPalWidgetRefresh.applyRootBg(views, R.id.workout_widget_root, pineTheme, R.drawable.heypal_widget_bg_sage);
        views.setTextColor(R.id.workout_widget_streak, pineTheme ? 0xFFF5BE98 : 0xFFB56338);
        views.setTextColor(R.id.workout_widget_days, pineTheme ? 0xFFFAF6F1 : 0xFF154C3D);
        views.setTextColor(R.id.workout_widget_today, pineTheme ? 0xFFCBE8DA : 0xFF3A5848);

        views.setOnClickPendingIntent(
            R.id.workout_widget_root,
            HeyPalWidgetRefresh.createDeepLinkIntent(context, "/life/workout/", 50)
        );
        views.setOnClickPendingIntent(
            R.id.workout_widget_log_btn,
            HeyPalWidgetRefresh.createDeepLinkIntent(context, "/life/workout/", 51)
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
