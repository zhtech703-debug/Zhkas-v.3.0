package com.zhkas.notificationcapture;

import android.app.Notification;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

public class ZhkasNotificationListener extends NotificationListenerService {
    static final String PREFS = "zhkas_notif_capture";
    static final String KEY_ITEMS = "pending_items";
    static final String KEY_ENABLED = "capture_enabled";
    private static final int MAX_ITEMS = 80;

    // Allowlist paket finance (konservatif) - parsing final tetap di JS.
    private static final Set<String> ALLOWED = new HashSet<>(Arrays.asList(
            "com.bca",
            "com.bca.mobile",
            "id.co.bri.brimo",
            "com.bri.brimo",
            "com.bri.mobile",
            "com.bni",
            "com.bankmandiri.mandirionline",
            "com.bankmandiri.livin",
            "co.id.bankbsi.superapp",
            "id.co.cimbniaga.mobile.android",
            "com.permatamobile.permataone",
            "com.jago.digitalbanking",
            "com.seabank.id",
            "com.gojek.gopay",
            "com.gojek.gopaymerchant",
            "ovo.id",
            "id.dana",
            "com.shopee.id"
    ));

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        try {
            if (sbn == null) return;
            SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
            if (!prefs.getBoolean(KEY_ENABLED, false)) return;

            String pkg = sbn.getPackageName() == null ? "" : sbn.getPackageName();
            if (!isAllowedPackage(pkg)) return;

            Notification n = sbn.getNotification();
            if (n == null) return;
            Bundle extras = n.extras;
            String title = extras == null ? "" : String.valueOf(extras.getCharSequence(Notification.EXTRA_TITLE, ""));
            String text = extras == null ? "" : String.valueOf(extras.getCharSequence(Notification.EXTRA_TEXT, ""));
            String big = extras == null ? "" : String.valueOf(extras.getCharSequence(Notification.EXTRA_BIG_TEXT, ""));
            String body = big != null && big.length() > text.length() ? big : text;
            if ((title == null || title.trim().isEmpty()) && (body == null || body.trim().isEmpty())) return;

            String postedAt = String.valueOf(sbn.getPostTime());
            String id = pkg + "|" + sbn.getKey() + "|" + postedAt;

            JSONObject obj = new JSONObject();
            obj.put("id", id);
            obj.put("packageName", pkg);
            obj.put("title", safe(title));
            obj.put("text", safe(body));
            obj.put("postedAt", sbn.getPostTime());

            JSONArray arr = loadArray(prefs);
            // dedupe by id
            for (int i = 0; i < arr.length(); i++) {
                JSONObject e = arr.optJSONObject(i);
                if (e != null && id.equals(e.optString("id"))) return;
            }
            JSONArray next = new JSONArray();
            next.put(obj);
            for (int i = 0; i < arr.length() && next.length() < MAX_ITEMS; i++) {
                next.put(arr.opt(i));
            }
            prefs.edit().putString(KEY_ITEMS, next.toString()).apply();
        } catch (Throwable ignored) {
            // Never crash listener service.
        }
    }

    static JSONArray loadArray(SharedPreferences prefs) {
        try {
            return new JSONArray(prefs.getString(KEY_ITEMS, "[]"));
        } catch (Throwable e) {
            return new JSONArray();
        }
    }

    private static String safe(String v) {
        if (v == null || "null".equals(v)) return "";
        String s = v.trim();
        return s.length() > 500 ? s.substring(0, 500) : s;
    }

    private static boolean isAllowedPackage(String pkg) {
        if (pkg == null) return false;
        for (String a : ALLOWED) {
            if (pkg.equals(a) || pkg.startsWith(a + ".") || pkg.contains(a)) return true;
        }
        return false;
    }
}
