package com.lumina.smartexpense;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;

/**
 * Bridge between JS (Dexie) and the invisible background receipt share / expense ledger.
 * Drains natively-logged receipts into Dexie and keeps native daily budget math & cross-source
 * deduplication synced with Dexie.
 */
@CapacitorPlugin(name = "NativeReceiptShare")
public class NativeReceiptSharePlugin extends Plugin {
    private static volatile NativeReceiptSharePlugin instance;

    @Override
    public void load() {
        super.load();
        instance = this;
    }

    public static void notifyReceiptLogged(
        double amount,
        String merchant,
        String date,
        String type,
        String hash,
        String utr,
        String rawText,
        long timestampMs,
        String category
    ) {
        if (instance == null) return;
        JSObject payload = new JSObject();
        payload.put("amount", amount);
        payload.put("merchant", merchant != null ? merchant : "");
        payload.put("date", date != null ? date : "");
        payload.put("type", type != null ? type : "debit");
        payload.put("hash", hash != null ? hash : "");
        payload.put("utr", utr != null ? utr : "");
        payload.put("rawText", rawText != null ? rawText : "");
        payload.put("source", "receipt_share");
        payload.put("timestamp", timestampMs);
        payload.put("category", category != null ? category : "");
        instance.notifyListeners("receiptShared", payload);
    }

    @PluginMethod
    public void drainPendingReceipts(PluginCall call) {
        JSONArray queued = HeyPalExpenseLedger.drainPendingReceipts(getContext());
        JSArray out = new JSArray();
        for (int i = 0; i < queued.length(); i++) {
            Object item = queued.opt(i);
            if (item != null) out.put(item);
        }
        JSObject ret = new JSObject();
        ret.put("receipts", out);
        call.resolve(ret);
    }

    @PluginMethod
    public void syncBudgetState(PluginCall call) {
        try {
            long todaySpentPaise = call.getData() != null ? call.getData().optLong("todaySpentPaise", 0L) : 0L;
            long monthSpentPaise = call.getData() != null ? call.getData().optLong("monthSpentPaise", 0L) : 0L;
            long monthlyBudgetPaise = call.getData() != null ? call.getData().optLong("monthlyBudgetPaise", 0L) : 0L;
            String currency = call.getString("currency", "₹");
            JSArray recentEntries = call.getArray("recentEntries");
            HeyPalExpenseLedger.syncFromJs(
                getContext(),
                todaySpentPaise,
                monthSpentPaise,
                monthlyBudgetPaise,
                currency,
                recentEntries
            );
            call.resolve();
        } catch (Exception e) {
            call.reject("syncBudgetState failed: " + e.getMessage(), e);
        }
    }
}
