package com.lumina.smartexpense;

import android.app.Activity;
import android.content.Intent;
import android.content.IntentSender;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.os.Build;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.GoogleAuthUtil;
import com.google.android.gms.auth.api.identity.AuthorizationClient;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.Scope;

import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;

/**
 * Direct Google OAuth 2.0 plugin using Google Identity Services AuthorizationClient.
 * Works with an Android OAuth 2.0 Client ID (package com.heypal.app + SHA-1) — no client secret needed.
 */
@CapacitorPlugin(name = "HeyPalGoogleAuth")
public class HeyPalGoogleAuthPlugin extends Plugin {

    private ActivityResultLauncher<IntentSenderRequest> authLauncher;
    private PluginCall pendingAuthCall;

    @Override
    public void load() {
        super.load();
        try {
            authLauncher = getActivity().registerForActivityResult(
                new ActivityResultContracts.StartIntentSenderForResult(),
                result -> {
                    PluginCall call = pendingAuthCall;
                    pendingAuthCall = null;
                    if (call == null) return;
                    if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
                        call.reject("Google sign-in cancelled");
                        return;
                    }
                    try {
                        AuthorizationClient client = Identity.getAuthorizationClient(getActivity());
                        AuthorizationResult authResult = client.getAuthorizationResultFromIntent(result.getData());
                        resolveAuthResult(call, authResult);
                    } catch (ApiException e) {
                        call.reject("Google auth failed (code " + e.getStatusCode() + "): " + e.getMessage());
                    } catch (Exception e) {
                        call.reject("Google auth failed: " + e.getMessage());
                    }
                }
            );
        } catch (Exception ignored) {
        }
    }

    private void resolveAuthResult(PluginCall call, AuthorizationResult authResult) {
        String token = authResult.getAccessToken();
        if (token == null || token.isEmpty()) {
            call.reject("Google did not return an access token");
            return;
        }
        JSArray granted = new JSArray();
        List<String> grantedList = authResult.getGrantedScopes();
        if (grantedList != null) {
            for (String s : grantedList) {
                granted.put(s);
            }
        }
        JSObject ret = new JSObject();
        ret.put("accessToken", token);
        ret.put("grantedScopes", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void authorize(PluginCall call) {
        JSArray scopeArr = call.getArray("scopes");
        if (scopeArr == null || scopeArr.length() == 0) {
            call.reject("No Google OAuth scopes requested");
            return;
        }
        List<Scope> scopes = new ArrayList<>();
        try {
            for (int i = 0; i < scopeArr.length(); i++) {
                String s = scopeArr.getString(i);
                if (s != null && !s.trim().isEmpty()) {
                    scopes.add(new Scope(s.trim()));
                }
            }
        } catch (Exception e) {
            call.reject("Invalid scopes: " + e.getMessage());
            return;
        }
        if (scopes.isEmpty()) {
            call.reject("No valid Google OAuth scopes requested");
            return;
        }

        final Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity unavailable");
            return;
        }

        activity.runOnUiThread(() -> {
            try {
                AuthorizationRequest req = AuthorizationRequest.builder()
                    .setRequestedScopes(scopes)
                    .build();
                AuthorizationClient client = Identity.getAuthorizationClient(activity);
                client.authorize(req)
                    .addOnSuccessListener(authResult -> {
                        if (authResult.hasResolution()) {
                            if (authLauncher == null || authResult.getPendingIntent() == null) {
                                call.reject("Consent screen launcher unavailable");
                                return;
                            }
                            try {
                                pendingAuthCall = call;
                                IntentSender sender = authResult.getPendingIntent().getIntentSender();
                                IntentSenderRequest isr = new IntentSenderRequest.Builder(sender).build();
                                authLauncher.launch(isr);
                            } catch (Exception e) {
                                pendingAuthCall = null;
                                call.reject("Could not launch Google consent: " + e.getMessage());
                            }
                        } else {
                            resolveAuthResult(call, authResult);
                        }
                    })
                    .addOnFailureListener(e -> {
                        String msg = e.getMessage() != null ? e.getMessage() : "Authorization failed";
                        if (e instanceof ApiException) {
                            int code = ((ApiException) e).getStatusCode();
                            if (code == 10) {
                                msg = "OAuth Client ID / SHA-1 mismatch (code 10). Add this app's SHA-1 & package com.heypal.app in Google Cloud Console.";
                            } else {
                                msg = "Google auth error (code " + code + "): " + msg;
                            }
                        }
                        call.reject(msg);
                    });
            } catch (Exception e) {
                call.reject("Google auth failed: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void clearToken(PluginCall call) {
        String token = call.getString("token", "");
        if (token == null || token.isEmpty()) {
            call.resolve();
            return;
        }
        new Thread(() -> {
            try {
                GoogleAuthUtil.clearToken(getContext(), token);
            } catch (Exception ignored) {
            }
            call.resolve();
        }).start();
    }

    @PluginMethod
    public void getSigningInfo(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("packageName", getContext().getPackageName());
        String sha1 = "";
        try {
            PackageManager pm = getContext().getPackageManager();
            Signature[] sigs = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                PackageInfo info = pm.getPackageInfo(
                    getContext().getPackageName(),
                    PackageManager.GET_SIGNING_CERTIFICATES
                );
                if (info.signingInfo != null) {
                    sigs = info.signingInfo.hasMultipleSigners()
                        ? info.signingInfo.getApkContentsSigners()
                        : info.signingInfo.getSigningCertificateHistory();
                }
            } else {
                @SuppressWarnings("deprecation")
                PackageInfo info = pm.getPackageInfo(
                    getContext().getPackageName(),
                    PackageManager.GET_SIGNATURES
                );
                sigs = info.signatures;
            }
            if (sigs != null && sigs.length > 0) {
                MessageDigest md = MessageDigest.getInstance("SHA-1");
                byte[] digest = md.digest(sigs[0].toByteArray());
                StringBuilder sb = new StringBuilder();
                for (int i = 0; i < digest.length; i++) {
                    if (i > 0) sb.append(':');
                    sb.append(String.format("%02X", digest[i]));
                }
                sha1 = sb.toString();
            }
        } catch (Exception ignored) {
        }
        ret.put("sha1", sha1);
        call.resolve(ret);
    }
}
