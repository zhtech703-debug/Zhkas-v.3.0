package com.zhkas.notificationcapture;

import android.app.Notification;
import android.content.ComponentName;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.Set;

public class ZhkasNotificationListener extends NotificationListenerService {
    static final String PREFS = "zhkas_notif_capture";
    static final String KEY_ITEMS = "pending_items";
    static final String KEY_ENABLED = "capture_enabled";
    private static final int MAX_ITEMS = 80;
    private static final int MAX_TEXT = 500;

    // Sistem & aplikasi sendiri tidak pernah berisi notifikasi transaksi pengguna.
    private static final Set<String> IGNORED_PACKAGES = new HashSet<>(Arrays.asList(
            "android",
            "com.android.systemui",
            "com.android.settings",
            "com.zhkas.app"
    ));

    private static ZhkasNotificationListener instance;

    @Override
    public void onListenerConnected() {
        super.onListenerConnected();
        instance = this;
        scanActiveNotifications();
    }

    @Override
    public void onListenerDisconnected() {
        super.onListenerDisconnected();
        if (instance == this) instance = null;
        try {
            final ComponentName cn = new ComponentName(this, ZhkasNotificationListener.class);
            new Handler(Looper.getMainLooper()).postDelayed(new Runnable() {
                @Override
                public void run() {
                    try {
                        requestRebind(cn);
                    } catch (Throwable ignored) {
                    }
                }
            }, 2000L);
        } catch (Throwable ignored) {
        }
    }

    @Override
    public void onDestroy() {
        if (instance == this) instance = null;
        super.onDestroy();
    }

    /** Dipanggil plugin saat capture baru diaktifkan agar notifikasi aktif ikut terbaca. */
    public static void requestScan() {
        ZhkasNotificationListener current = instance;
        if (current != null) {
            try {
                current.scanActiveNotifications();
            } catch (Throwable ignored) {
            }
        }
    }

    private void scanActiveNotifications() {
        try {
            StatusBarNotification[] active = getActiveNotifications();
            if (active == null) return;
            for (StatusBarNotification sbn : active) {
                if (sbn != null) processNotification(sbn);
            }
        } catch (Throwable ignored) {
        }
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        processNotification(sbn);
    }

    private void processNotification(StatusBarNotification sbn) {
        try {
            if (sbn == null) return;
            SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
            if (!prefs.getBoolean(KEY_ENABLED, false)) return;

            String pkg = sbn.getPackageName() == null ? "" : sbn.getPackageName();
            if (pkg.isEmpty() || IGNORED_PACKAGES.contains(pkg)) return;

            Notification n = sbn.getNotification();
            if (n == null) return;
            // Notifikasi ringkasan grup hanya berisi "2 pesan baru" dsb.
            if ((n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;

            Bundle extras = n.extras;
            if (extras == null) return;

            String title = firstNonEmpty(
                    charSeq(extras, Notification.EXTRA_TITLE),
                    charSeq(extras, Notification.EXTRA_TITLE_BIG)
            );
            Set<String> lines = new LinkedHashSet<>();
            addLine(lines, charSeq(extras, Notification.EXTRA_TEXT));
            addLine(lines, charSeq(extras, Notification.EXTRA_BIG_TEXT));
            addLine(lines, charSeq(extras, Notification.EXTRA_SUB_TEXT));
            addLine(lines, charSeq(extras, Notification.EXTRA_SUMMARY_TEXT));
            CharSequence[] textLines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES);
            if (textLines != null) {
                for (CharSequence line : textLines) {
                    addLine(lines, line == null ? "" : line.toString());
                }
            }
            String body = joinLines(lines, title);
            if (title.isEmpty() && body.isEmpty()) return;

            long postedAt = sbn.getPostTime();
            String id = pkg + "|" + sbn.getKey() + "|" + postedAt;

            JSONObject obj = new JSONObject();
            obj.put("id", id);
            obj.put("packageName", pkg);
            obj.put("title", safe(title));
            obj.put("text", safe(body));
            obj.put("postedAt", postedAt);

            JSONArray arr = loadArray(prefs);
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

    private static String charSeq(Bundle extras, String key) {
        try {
            CharSequence cs = extras.getCharSequence(key);
            return cs == null ? "" : cs.toString();
        } catch (Throwable e) {
            return "";
        }
    }

    private static void addLine(Set<String> lines, String value) {
        String s = safe(value);
        if (s.isEmpty()) return;
        lines.add(s);
    }

    private static String joinLines(Set<String> lines, String title) {
        String cleanTitle = safe(title);
        StringBuilder sb = new StringBuilder();
        for (String line : lines) {
            String s = safe(line);
            if (s.isEmpty()) continue;
            // Hindari mengulang judul di dalam isi notifikasi.
            if (!cleanTitle.isEmpty() && s.equalsIgnoreCase(cleanTitle)) continue;
            if (sb.indexOf(s) >= 0) continue;
            if (sb.length() > 0) sb.append(" • ");
            sb.append(s);
        }
        return sb.toString();
    }

    private static String firstNonEmpty(String a, String b) {
        String sa = safe(a);
        if (!sa.isEmpty()) return sa;
        return safe(b);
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
        return s.length() > MAX_TEXT ? s.substring(0, MAX_TEXT) : s;
    }
}
