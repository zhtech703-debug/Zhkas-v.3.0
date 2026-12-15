package com.zhkas.googledriveauth;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.identity.AuthorizationClient;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.common.api.Scope;
import com.google.android.gms.tasks.Tasks;

import java.util.Arrays;

/**
 * Sign-in Google native untuk ZhKas via AuthorizationClient (Play Services).
 *
 * <p>Popup OAuth GIS tidak bisa dipakai di WebView Android (Google
 * memblokir OAuth di embedded webview), jadi login dan izin Drive
 * dijalankan lewat API platform: AuthorizationClient menampilkan dialog
 * akun Google sistem dan menerbitkan access token berisi scope
 * {@code drive.appdata} (folder privat aplikasi) + profil dasar.
 * Token hanya dikembalikan ke JS untuk hidup di memori; plugin ini
 * tidak menyimpannya.</p>
 *
 * <p>Consent diluncurkan lewat startIntentSenderForResult karena
 * AuthorizationResult menyediakan PendingIntent (bukan Intent biasa yang
 * bisa dilewatkan ke ActivityResultLauncher). Hasilnya diterima lewat
 * handleOnActivityResult dengan requestCode yang TERDAFTAR di anotasi
 * plugin — tanpa pendaftaran itu Bridge membuang hasilnya (pelajaran
 * dari bug picker v1.1.x). Untuk panggilan senyap (silent), bila consent
 * belum pernah diberikan plugin menolak dengan CONSENT_REQUIRED tanpa
 * menampilkan UI apa pun.</p>
 */
@CapacitorPlugin(name = "GoogleDriveAuth", requestCodes = {GoogleDriveAuthPlugin.REQ_CONSENT})
public class GoogleDriveAuthPlugin extends Plugin {

    private static final String TAG = "GoogleDriveAuth";
    static final int REQ_CONSENT = 9911;
    private static final String SCOPE_DRIVE_APPDATA = "https://www.googleapis.com/auth/drive.appdata";

    private PluginCall pendingCall;

    @PluginMethod
    public void signIn(final PluginCall call) {
        boolean silent = Boolean.TRUE.equals(call.getBoolean("silent", false));
        requestAccessToken(call, silent);
    }

    @PluginMethod
    public void getAccessToken(final PluginCall call) {
        boolean silent = !Boolean.FALSE.equals(call.getBoolean("silent", true));
        requestAccessToken(call, silent);
    }

    @PluginMethod
    public void signOut(final PluginCall call) {
        // AuthorizationClient tidak menyimpan sesi di sisi plugin; token
        // dicabut dari JS (endpoint revoke) dan sesi memori dibersihkan.
        JSObject result = new JSObject();
        result.put("ok", true);
        call.resolve(result);
    }

    private void requestAccessToken(final PluginCall call, boolean silent) {
        AuthorizationRequest request = new AuthorizationRequest.Builder()
            .setRequestedScopes(Arrays.asList(
                new Scope(SCOPE_DRIVE_APPDATA),
                new Scope("openid"),
                new Scope("email"),
                new Scope("profile")))
            .build();

        AuthorizationResult result;
        try {
            AuthorizationClient client = Identity.getAuthorizationClient(getContext());
            result = Tasks.await(client.authorize(request));
        } catch (Throwable e) {
            Log.w(TAG, "authorize gagal", e);
            call.reject("Gagal meminta izin Google Drive.", "AUTH_FAILED");
            return;
        }

        String accessToken = result.getAccessToken();
        if (accessToken != null && !accessToken.isEmpty()) {
            call.resolve(tokenPayload(result));
            return;
        }

        if (result.hasResolution()) {
            if (silent) {
                call.reject("Izin Google Drive belum diberikan. Buka menu Sinkronisasi untuk melanjutkan.",
                    "CONSENT_REQUIRED");
                return;
            }
            if (result.getPendingIntent() == null) {
                call.reject("Izin Google Drive tidak tersedia.", "CONSENT_REQUIRED");
                return;
            }
            pendingCall = call;
            final android.content.IntentSender sender = result.getPendingIntent().getIntentSender();
            getActivity().runOnUiThread(() -> {
                try {
                    getActivity().startIntentSenderForResult(sender, REQ_CONSENT, null, 0, 0, 0, null);
                } catch (Throwable e) {
                    PluginCall target = pendingCall;
                    pendingCall = null;
                    if (target != null) {
                        target.reject("Gagal membuka izin Google.", "AUTH_FAILED");
                    }
                }
            });
            return;
        }

        call.reject("Izin Google Drive tidak diberikan.", "CONSENT_REQUIRED");
    }

    @Override
    protected void handleOnActivityResult(int requestCode, int resultCode, Intent data) {
        super.handleOnActivityResult(requestCode, resultCode, data);
        if (requestCode != REQ_CONSENT) {
            return;
        }
        PluginCall target = pendingCall;
        pendingCall = null;
        Log.d(TAG, "handleOnActivityResult consent code=" + resultCode);
        if (target == null) {
            return;
        }
        if (resultCode != Activity.RESULT_OK || data == null) {
            target.reject("Izin Google dibatalkan.", "CANCELLED");
            return;
        }
        try {
            AuthorizationResult authResult = Identity.getAuthorizationClient(getContext())
                .getAuthorizationResultFromIntent(data);
            String accessToken = authResult.getAccessToken();
            if (accessToken == null || accessToken.isEmpty()) {
                target.reject("Izin Google Drive tidak diberikan.", "CONSENT_REQUIRED");
                return;
            }
            target.resolve(tokenPayload(authResult));
        } catch (Throwable e) {
            Log.w(TAG, "handleOnActivityResult consent gagal", e);
            target.reject("Gagal menyelesaikan izin Google.", "AUTH_FAILED");
        }
    }

    private JSObject tokenPayload(AuthorizationResult result) {
        JSObject payload = new JSObject();
        payload.put("accessToken", result.getAccessToken());
        payload.put("expiresInSeconds", (Object) 3600L);

        GoogleSignInAccount account = null;
        try {
            account = result.toGoogleSignInAccount();
        } catch (Throwable ignored) {
            account = null;
        }
        if (account != null) {
            payload.put("email", nullToEmpty(account.getEmail()));
            payload.put("name", nullToEmpty(account.getDisplayName()));
            payload.put("givenName", nullToEmpty(account.getGivenName()));
            Uri photo = account.getPhotoUrl();
            payload.put("photoUrl", photo == null ? "" : photo.toString());
        }
        return payload;
    }

    private static String nullToEmpty(String value) {
        return value == null ? "" : value;
    }
}
