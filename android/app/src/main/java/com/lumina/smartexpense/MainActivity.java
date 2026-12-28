package com.lumina.smartexpense;

import android.content.Intent;
import android.os.Bundle;
import android.view.WindowManager;
import android.Manifest;
import android.content.pm.PackageManager;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;

import androidx.work.WorkManager;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Prevent recent-apps task switcher snapshot leaks and enforce financial privacy
        getWindow().setFlags(
            WindowManager.LayoutParams.FLAG_SECURE,
            WindowManager.LayoutParams.FLAG_SECURE
        );

        registerPlugin(NativeSmsPlugin.class);
        registerPlugin(NativeQrScannerPlugin.class);
        registerPlugin(NativeNotificationPlugin.class);
        registerPlugin(NativeStepCounterPlugin.class);
        registerPlugin(HeyPalNotifPlugin.class);
        registerPlugin(NativeUsageStatsPlugin.class);
        registerPlugin(HeyPalBiometricPlugin.class);
        registerPlugin(NativeReceiptSharePlugin.class);
        super.onCreate(savedInstanceState);

        HeyPalNotifPlugin.captureRouteIntent(getIntent());

        // Allow video playback without a user gesture (needed for live camera preview)
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);
        }

        // Remove legacy Lumina background notification worker so only HeyPal's own alarms & check-ins fire
        WorkManager.getInstance(this).cancelUniqueWork("LuminaEngagementWorker");
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        HeyPalNotifPlugin.captureRouteIntent(intent);
    }
}
