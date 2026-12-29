package com.lumina.smartexpense;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * Invisible, zero-UI Share target for GPay / PhonePe / Paytm / BHIM receipts.
 * Copies the shared image stream to cache, kicks off on-device ML Kit OCR in the background,
 * and finishes IMMEDIATELY so HeyPal NEVER opens or interrupts what the user is doing.
 */
public class ReceiptShareActivity extends Activity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        try {
            Intent intent = getIntent();
            if (intent != null && Intent.ACTION_SEND.equals(intent.getAction())) {
                String sharedText = intent.getStringExtra(Intent.EXTRA_TEXT);
                String subjectText = intent.getStringExtra(Intent.EXTRA_SUBJECT);
                String combinedText = ((subjectText != null ? subjectText : "") + "\n" + (sharedText != null ? sharedText : "")).trim();

                Uri streamUri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
                if (streamUri == null && intent.getClipData() != null && intent.getClipData().getItemCount() > 0) {
                    ClipData.Item item = intent.getClipData().getItemAt(0);
                    if (item != null) {
                        streamUri = item.getUri();
                        if (combinedText.isEmpty() && item.getText() != null) {
                            combinedText = item.getText().toString().trim();
                        }
                    }
                }

                long now = System.currentTimeMillis();
                pruneStaleShareCache(now);
                File cachedFile = (streamUri != null) ? copyUriToCache(streamUri, now) : null;
                HeyPalReceiptProcessor.processAsync(getApplicationContext(), cachedFile, combinedText, now);
            }
        } catch (Exception ignored) {
        } finally {
            finish();
            overridePendingTransition(0, 0);
        }
    }

    private void pruneStaleShareCache(long nowMs) {
        try {
            File[] files = getCacheDir().listFiles();
            if (files == null) return;
            long cutoff = nowMs - (60L * 60L * 1000L);
            for (File f : files) {
                if (f.getName().startsWith("heypal_share_") && f.lastModified() < cutoff) {
                    f.delete();
                }
            }
        } catch (Exception ignored) {}
    }

    private File copyUriToCache(Uri uri, long ts) {
        InputStream in = null;
        OutputStream out = null;
        File dst = new File(getCacheDir(), "heypal_share_" + ts + ".img");
        try {
            in = getContentResolver().openInputStream(uri);
            if (in == null) return null;
            out = new FileOutputStream(dst);
            byte[] buf = new byte[16 * 1024];
            int n;
            long total = 0L;
            long maxBytes = 15L * 1024L * 1024L;
            while ((n = in.read(buf)) > 0) {
                total += n;
                if (total > maxBytes) break;
                out.write(buf, 0, n);
            }
            out.flush();
            return dst.length() > 0 ? dst : null;
        } catch (Exception e) {
            try { if (dst.exists()) dst.delete(); } catch (Exception ignored) {}
            return null;
        } finally {
            try { if (in != null) in.close(); } catch (Exception ignored) {}
            try { if (out != null) out.close(); } catch (Exception ignored) {}
        }
    }
}
