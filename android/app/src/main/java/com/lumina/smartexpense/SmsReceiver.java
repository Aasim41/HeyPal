package com.lumina.smartexpense;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.provider.Telephony;
import android.telephony.SmsMessage;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

public class SmsReceiver extends BroadcastReceiver {
    private static final String CHANNEL_ID = "lumina_transaction_alerts";
    public static final int TRANSACTION_NOTIFICATION_ID = 5001;
    private static final Pattern TRANSACTION_PATTERN = Pattern.compile("(?i)(debited|spent|credited|INR|rs\\.?\\s*\\d+)");

    // In-memory deduplication cache: hash -> timestamp (60-second window)
    private static final Map<Integer, Long> RECENT_SMS_HASHES = new ConcurrentHashMap<>();
    private static final long DEDUPLICATION_WINDOW_MS = 60_000L;

    private static boolean isDuplicate(String sender, String body) {
        long now = System.currentTimeMillis();
        // Prune stale hashes older than window
        RECENT_SMS_HASHES.entrySet().removeIf(entry -> (now - entry.getValue()) > DEDUPLICATION_WINDOW_MS);

        int hash = (sender != null ? sender.trim() : "").hashCode() * 31 + (body != null ? body.trim() : "").hashCode();
        Long previous = RECENT_SMS_HASHES.putIfAbsent(hash, now);
        if (previous != null && (now - previous) < DEDUPLICATION_WINDOW_MS) {
            return true; // Duplicate detected within 60-second window
        }
        RECENT_SMS_HASHES.put(hash, now);
        return false;
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if ("android.provider.Telephony.SMS_RECEIVED".equals(intent.getAction())) {
            try {
                SmsMessage[] messages = Telephony.Sms.Intents.getMessagesFromIntent(intent);
                if (messages != null && messages.length > 0) {
                    StringBuilder fullBody = new StringBuilder();
                    String sender = messages[0].getOriginatingAddress();
                    for (SmsMessage msg : messages) {
                        if (msg != null && msg.getMessageBody() != null) {
                            fullBody.append(msg.getMessageBody());
                        }
                    }
                    String messageBody = fullBody.toString();
                    if (TRANSACTION_PATTERN.matcher(messageBody).find()) {
                        // Prevent multi-part or duplicate broadcast triggers
                        if (isDuplicate(sender, messageBody)) {
                            return;
                        }

                        NativeSmsPlugin.onSmsReceived(messageBody, sender);

                        // Parse, deduplicate cross-source, update daily safe-to-spend & widgets, and notify cleanly
                        if (!NativeSmsPlugin.isForeground()) {
                            HeyPalExpenseLedger.RecordResult rec = HeyPalExpenseLedger.recordBankMessage(
                                context,
                                "auto_sms",
                                messageBody,
                                System.currentTimeMillis()
                            );
                            if (rec == null) {
                                sendNotification(context);
                            }
                        }
                    }
                }
            } catch (Exception e) {
                // Fallback for older legacy devices
                Bundle bundle = intent.getExtras();
                if (bundle != null) {
                    Object[] pdus = (Object[]) bundle.get("pdus");
                    if (pdus != null) {
                        for (Object pdu : pdus) {
                            SmsMessage smsMessage = SmsMessage.createFromPdu((byte[]) pdu);
                            if (smsMessage != null && smsMessage.getMessageBody() != null) {
                                String body = smsMessage.getMessageBody();
                                String sender = smsMessage.getOriginatingAddress();
                                if (TRANSACTION_PATTERN.matcher(body).find()) {
                                    if (isDuplicate(sender, body)) {
                                        return;
                                    }

                                    NativeSmsPlugin.onSmsReceived(body, sender);

                                    if (!NativeSmsPlugin.isForeground()) {
                                        HeyPalExpenseLedger.RecordResult rec = HeyPalExpenseLedger.recordBankMessage(
                                            context,
                                            "auto_sms",
                                            body,
                                            System.currentTimeMillis()
                                        );
                                        if (rec == null) {
                                            sendNotification(context);
                                        }
                                    }
                                    break;
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    private void sendNotification(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            return;
        }
        NotificationManager notificationManager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (notificationManager == null) return;
        
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Transaction Alerts",
                NotificationManager.IMPORTANCE_DEFAULT
            );
            channel.setDescription("Alerts for new transactions detected from SMS");
            notificationManager.createNotificationChannel(channel);
        }

        Intent openAppIntent = new Intent(context, MainActivity.class);
        openAppIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        openAppIntent.putExtra(HeyPalNotifPlugin.EXTRA_HEYPAL_ROUTE, "/money/");
        PendingIntent pendingIntent = PendingIntent.getActivity(
            context,
            TRANSACTION_NOTIFICATION_ID,
            openAppIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        int smallRes = context.getResources().getIdentifier("ic_stat_heypal", "drawable", context.getPackageName());
        int largeRes = context.getResources().getIdentifier("heypal_notif_icon", "drawable", context.getPackageName());
        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(smallRes != 0 ? smallRes : android.R.drawable.ic_dialog_info)
                .setColor(Color.parseColor("#2A6B4F"))
                .setContentTitle("HeyPal — Expense Tracked")
                .setContentText("A new transaction was detected from your SMS.")
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setContentIntent(pendingIntent)
                .setAutoCancel(true);
        if (largeRes != 0) {
            Bitmap bmp = BitmapFactory.decodeResource(context.getResources(), largeRes);
            if (bmp != null) builder.setLargeIcon(bmp);
        }

        // Deterministic ID so multiple transactions update smoothly rather than stacking duplicate banners
        try {
            notificationManager.notify(TRANSACTION_NOTIFICATION_ID, builder.build());
        } catch (SecurityException ignored) {
            // Ignore if POST_NOTIFICATIONS is revoked at runtime
        }
    }
}
