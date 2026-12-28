package com.lumina.smartexpense;

import android.Manifest;
import android.database.Cursor;
import android.net.Uri;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(
    name = "NativeSms",
    permissions = {
        @Permission(
            alias = "sms",
            strings = { Manifest.permission.READ_SMS }
        )
    }
)
public class NativeSmsPlugin extends Plugin {
    private static NativeSmsPlugin instance;
    private static volatile boolean isAppForeground = false;

    @Override
    public void load() {
        super.load();
        instance = this;
        isAppForeground = true;
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        isAppForeground = true;
    }

    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        isAppForeground = false;
    }

    public static boolean isForeground() {
        return isAppForeground;
    }

    public static void onSmsReceived(String body, String address) {
        if (instance != null) {
            JSObject ret = new JSObject();
            ret.put("body", body != null ? body : "");
            ret.put("address", address != null ? address : "");
            instance.notifyListeners("smsReceived", ret);
        }
    }

    @PluginMethod
    public void checkPermission(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", getPermissionState("sms") == PermissionState.GRANTED);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        if (getPermissionState("sms") == PermissionState.GRANTED) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
        } else {
            requestPermissionForAlias("sms", call, "smsPermissionOnlyCallback");
        }
    }

    @PermissionCallback
    private void smsPermissionOnlyCallback(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", getPermissionState("sms") == PermissionState.GRANTED);
        call.resolve(ret);
    }

    @PluginMethod
    public void getSms(PluginCall call) {
        if (getPermissionState("sms") != PermissionState.GRANTED) {
            requestPermissionForAlias("sms", call, "smsPermsCallback");
        } else {
            readSmsAndResolve(call);
        }
    }

    @PermissionCallback
    private void smsPermsCallback(PluginCall call) {
        if (getPermissionState("sms") == PermissionState.GRANTED) {
            readSmsAndResolve(call);
        } else {
            call.reject("Permission is required to read SMS");
        }
    }

    private void readSmsAndResolve(PluginCall call) {
        JSArray smsList = new JSArray();
        Cursor cursor = null;
        long sinceTimestamp = call.getData() != null ? call.getData().optLong("sinceTimestamp", 0L) : 0L;
        try {
            Uri uri = Uri.parse("content://sms/inbox");
            String[] projection = new String[]{ "body", "address", "date" };
            String selection = sinceTimestamp > 0 ? "date >= ?" : null;
            String[] selectionArgs = sinceTimestamp > 0 ? new String[]{ String.valueOf(sinceTimestamp) } : null;
            cursor = getContext().getContentResolver().query(uri, projection, selection, selectionArgs, "date DESC");
            
            if (cursor != null) {
                int indexBody = cursor.getColumnIndex("body");
                int indexAddress = cursor.getColumnIndex("address");
                int indexDate = cursor.getColumnIndex("date");
                int count = 0;
                
                while (cursor.moveToNext() && count < 500) {
                    String body = indexBody != -1 ? cursor.getString(indexBody) : "";
                    String address = indexAddress != -1 ? cursor.getString(indexAddress) : "";
                    String date = indexDate != -1 ? cursor.getString(indexDate) : "";
                    
                    if (body != null && !body.trim().isEmpty()) {
                        JSObject sms = new JSObject();
                        sms.put("body", body);
                        sms.put("address", address != null ? address : "");
                        sms.put("date", date != null ? date : "");
                        smsList.put(sms);
                        count++;
                    }
                }
            }
        } catch (Exception e) {
            call.reject("Failed to read SMS: " + e.getMessage(), e);
            return;
        } finally {
            if (cursor != null) {
                try {
                    cursor.close();
                } catch (Exception ignored) {}
            }
        }
        
        JSObject ret = new JSObject();
        ret.put("smsList", smsList);
        call.resolve(ret);
    }
}
