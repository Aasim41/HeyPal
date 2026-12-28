package com.lumina.smartexpense;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

/**
 * Handles Android ACTION_SEND intents (sharing UPI payment receipts from GPay/PhonePe/Paytm/BHIM)
 * and extracts text locally via on-device ML Kit OCR for instant 1-click expense logging.
 */
@CapacitorPlugin(name = "NativeReceiptShare")
public class NativeReceiptSharePlugin extends Plugin {
    private static volatile NativeReceiptSharePlugin instance;
    private static volatile JSObject pendingSharePayload = null;
    private static volatile String lastHandledSignature = "";
    private static volatile long lastHandledAtMs = 0L;

    @Override
    public void load() {
        super.load();
        instance = this;
        Intent initial = getActivity() != null ? getActivity().getIntent() : null;
        if (initial != null) {
            handleIncomingIntent(getContext(), initial);
        }
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (intent != null) {
            handleIncomingIntent(getContext(), intent);
        }
    }

    public static void handleIncomingIntent(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();
        if (!Intent.ACTION_SEND.equals(action)) return;

        String mime = intent.getType();
        String sharedText = intent.getStringExtra(Intent.EXTRA_TEXT);
        String subjectText = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        Uri streamUri = intent.getParcelableExtra(Intent.EXTRA_STREAM);

        String combinedText = ((subjectText != null ? subjectText : "") + "\n" + (sharedText != null ? sharedText : "")).trim();
        String signature = (streamUri != null ? streamUri.toString() : "") + "|" + combinedText;
        long now = System.currentTimeMillis();
        if (signature.equals(lastHandledSignature) && (now - lastHandledAtMs) < 5000L) {
            return;
        }
        lastHandledSignature = signature;
        lastHandledAtMs = now;

        // Clear action so screen rotations or Back do not re-process the same share intent
        intent.setAction(Intent.ACTION_MAIN);
        intent.removeExtra(Intent.EXTRA_STREAM);
        intent.removeExtra(Intent.EXTRA_TEXT);
        intent.removeExtra(Intent.EXTRA_SUBJECT);

        if (mime != null && mime.startsWith("image/") && streamUri != null) {
            runOnDeviceOcr(context.getApplicationContext(), streamUri, combinedText, now);
        } else if (!combinedText.isEmpty()) {
            deliverPayload("", combinedText, signature, now);
        }
    }

    private static void runOnDeviceOcr(Context context, Uri imageUri, String extraText, long timestamp) {
        try {
            InputImage image = InputImage.fromFilePath(context, imageUri);
            TextRecognizer recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
            recognizer.process(image)
                .addOnSuccessListener(result -> {
                    String ocrText = result != null && result.getText() != null ? result.getText().trim() : "";
                    String idSeed = imageUri.toString() + "|" + ocrText + "|" + extraText;
                    deliverPayload(ocrText, extraText, idSeed, timestamp);
                })
                .addOnFailureListener(err -> {
                    String idSeed = imageUri.toString() + "|" + extraText;
                    deliverPayload("", extraText, idSeed, timestamp);
                });
        } catch (Exception e) {
            deliverPayload("", extraText, imageUri.toString() + "|" + extraText, timestamp);
        }
    }

    private static synchronized void deliverPayload(String ocrText, String sharedText, String signature, long timestamp) {
        JSObject payload = new JSObject();
        payload.put("ocrText", ocrText != null ? ocrText : "");
        payload.put("sharedText", sharedText != null ? sharedText : "");
        payload.put("shareHash", Integer.toHexString(signature != null ? signature.hashCode() : 0));
        payload.put("timestamp", timestamp);

        pendingSharePayload = payload;
        if (instance != null) {
            instance.notifyListeners("receiptShared", payload);
        }
    }

    @PluginMethod
    public synchronized void drainPendingReceipt(PluginCall call) {
        JSObject out = new JSObject();
        if (pendingSharePayload != null) {
            out.put("receipt", pendingSharePayload);
            pendingSharePayload = null;
        } else {
            out.put("receipt", JSObject.NULL);
        }
        call.resolve(out);
    }
}
