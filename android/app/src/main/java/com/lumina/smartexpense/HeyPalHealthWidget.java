package com.lumina.smartexpense;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

import org.json.JSONObject;

public class HeyPalHealthWidget extends AppWidgetProvider {

    static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        SharedPreferences prefs = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
        String koraJson = prefs.getString("kora_widget_data", null);

        String scoreText = "0/100";
        String stepsText = "0";
        String caloriesText = "0 kcal";
        String sleepText = "0h";
        String screenText = "0m";
        String waterText = "Water: 0 L";
        boolean pineTheme = false;

        if (koraJson != null && !koraJson.isEmpty()) {
            try {
                JSONObject obj = new JSONObject(koraJson);
                pineTheme = HeyPalWidgetRefresh.isPineTheme(obj);
                int score = obj.optInt("healthScore", 0);
                scoreText = score + "/100";
                stepsText = obj.optString("stepsText", "0");
                caloriesText = obj.optString("caloriesText", "0 kcal");
                sleepText = obj.optString("sleepText", "0h");
                screenText = obj.optString("screenTimeText", "0m");
                String waterL = obj.optString("waterMl", "0 L");
                waterText = "Water: " + waterL;
            } catch (Exception ignored) {
            }
        }

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.heypal_widget_health);
        views.setTextViewText(R.id.health_widget_score, scoreText);
        views.setTextViewText(R.id.health_widget_steps, stepsText);
        views.setTextViewText(R.id.health_widget_calories, caloriesText);
        views.setTextViewText(R.id.health_widget_sleep, sleepText);
        views.setTextViewText(R.id.health_widget_screen, screenText);
        views.setTextViewText(R.id.health_widget_water, waterText);

        HeyPalWidgetRefresh.applyRootBg(views, R.id.health_widget_root, pineTheme, R.drawable.heypal_widget_bg);
        HeyPalWidgetRefresh.applyPillBg(views, R.id.health_widget_open_button, pineTheme, R.drawable.heypal_widget_pill_soft);
        views.setTextColor(R.id.health_widget_score, pineTheme ? 0xFF7CE0B9 : 0xFF1D7A5F);
        views.setTextColor(R.id.health_widget_steps, pineTheme ? 0xFFFAF6F1 : 0xFF1D7A5F);
        views.setTextColor(R.id.health_widget_calories, pineTheme ? 0xFFF5BE98 : 0xFFB56338);
        views.setTextColor(R.id.health_widget_sleep, pineTheme ? 0xFFD9C7EE : 0xFF6B518A);
        views.setTextColor(R.id.health_widget_screen, pineTheme ? 0xFFB9D7F2 : 0xFF3B628A);
        views.setTextColor(R.id.health_widget_water, pineTheme ? 0xFF9ADBC4 : 0xFF1E7585);
        views.setTextColor(R.id.health_widget_open_button, pineTheme ? 0xFFFAF6F1 : 0xFF2A6B4F);

        views.setOnClickPendingIntent(
            R.id.health_widget_root,
            HeyPalWidgetRefresh.createDeepLinkIntent(context, "https://localhost/life/health/", 30)
        );
        views.setOnClickPendingIntent(
            R.id.health_widget_add_water_button,
            HeyPalWidgetRefresh.createSilentActionIntent(context, "water_250", "{}", 310)
        );
        views.setOnClickPendingIntent(
            R.id.health_widget_open_button,
            HeyPalWidgetRefresh.createDeepLinkIntent(context, "https://localhost/life/health/", 31)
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
