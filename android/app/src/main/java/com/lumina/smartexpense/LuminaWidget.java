package com.lumina.smartexpense;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

import org.json.JSONObject;

public class LuminaWidget extends AppWidgetProvider {

    static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        SharedPreferences prefs = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
        String koraJson = prefs.getString("kora_widget_data", null);

        String displayBudget = "₹0";
        String displaySafeSubtitle = "Safe today";
        String displayWater = "0 L";
        String displaySteps = "0";
        String displayTask = "All tasks done";
        String displayHeader = "HeyPal";
        boolean pineTheme = false;

        if (koraJson != null && !koraJson.isEmpty()) {
            try {
                JSONObject obj = new JSONObject(koraJson);
                pineTheme = HeyPalWidgetRefresh.isPineTheme(obj);
                displayBudget = obj.optString("remainingBudget", "₹0");
                String dailyLimit = obj.optString("dailySafeLimit", "");
                String todaySpent = obj.optString("todaySpent", "₹0");
                if (!dailyLimit.isEmpty() && !"₹0".equals(dailyLimit)) {
                    displaySafeSubtitle = todaySpent + " / " + dailyLimit + " day";
                } else if (!todaySpent.isEmpty() && !"₹0".equals(todaySpent)) {
                    displaySafeSubtitle = todaySpent + " spent today";
                } else {
                    displaySafeSubtitle = "Safe today";
                }
                String waterL = obj.optString("waterMl", "");
                displayWater = !waterL.isEmpty() ? waterL : obj.optString("waterText", "0%");
                displaySteps = obj.optString("stepsText", "0");
                displayTask = obj.optString("topTask", "All tasks done");
                if (obj.optBoolean("restDay", false)) {
                    displayHeader = "HeyPal • Rest Day";
                }
            } catch (Exception ignored) {
            }
        }

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.lumina_widget);
        views.setTextViewText(R.id.widget_title, displayHeader);
        views.setTextViewText(R.id.widget_budget_text, displayBudget);
        views.setTextViewText(R.id.widget_safe_subtitle, displaySafeSubtitle);
        views.setTextViewText(R.id.widget_streak_text, displayWater);
        views.setTextViewText(R.id.widget_steps_text, displaySteps);
        views.setTextViewText(R.id.widget_budget_label, displayTask);

        HeyPalWidgetRefresh.applyRootBg(views, R.id.widget_root, pineTheme, R.drawable.heypal_widget_bg);
        HeyPalWidgetRefresh.applyPillBg(views, R.id.widget_focus_button, pineTheme, R.drawable.heypal_widget_pill_soft);
        HeyPalWidgetRefresh.applyPillBg(views, R.id.widget_water_button, pineTheme, R.drawable.heypal_widget_pill_soft);
        views.setTextColor(R.id.widget_title, pineTheme ? 0xFF7CE0B9 : 0xFF2A6B4F);
        views.setTextColor(R.id.widget_streak_text, pineTheme ? 0xFF9ADBC4 : 0xFF1E7585);
        views.setTextColor(R.id.widget_budget_text, pineTheme ? 0xFFFAF6F1 : 0xFF1A382B);
        views.setTextColor(R.id.widget_safe_subtitle, pineTheme ? 0xFFCBE8DA : 0xFF5D7466);
        views.setTextColor(R.id.widget_steps_text, pineTheme ? 0xFF7CE0B9 : 0xFF1D7A5F);
        views.setTextColor(R.id.widget_budget_label, pineTheme ? 0xFFD9EAE2 : 0xFF5C4434);
        views.setTextColor(R.id.widget_focus_button, pineTheme ? 0xFFFAF6F1 : 0xFF2A6B4F);
        views.setTextColor(R.id.widget_water_button, pineTheme ? 0xFFFAF6F1 : 0xFF2A6B4F);

        views.setOnClickPendingIntent(R.id.widget_focus_button, HeyPalWidgetRefresh.createDeepLinkIntent(context, "https://localhost/life/focus/", 10));
        views.setOnClickPendingIntent(R.id.widget_water_button, HeyPalWidgetRefresh.createSilentActionIntent(context, "water_250", "{}", 110));
        views.setOnClickPendingIntent(R.id.widget_chat_button, HeyPalWidgetRefresh.createDeepLinkIntent(context, "https://localhost/chat/", 12));

        Intent mainIntent = new Intent(context, MainActivity.class);
        mainIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent mainPendingIntent = PendingIntent.getActivity(
            context,
            1,
            mainIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_root, mainPendingIntent);

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }
}
