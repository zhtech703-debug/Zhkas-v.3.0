package com.zhkas.notificationcapture;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.provider.Settings;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "NotificationCapture")
public class NotificationCapturePlugin extends Plugin {

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(ZhkasNotificationListener.PREFS, Context.MODE_PRIVATE);
    }

    @PluginMethod
    public void isEnabled(PluginCall call) {
        boolean enabled = isListenerEnabled(getContext());
        boolean capture = prefs().getBoolean(ZhkasNotificationListener.KEY_ENABLED, false);
        JSObject ret = new JSObject();
        ret.put("enabled", enabled);
        ret.put("captureEnabled", capture);
        call.resolve(ret);
    }

    @PluginMethod
    public void setCaptureEnabled(PluginCall call) {
        boolean value = call.getBoolean("enabled", false);
        prefs().edit().putBoolean(ZhkasNotificationListener.KEY_ENABLED, value).apply();
        if (value) {
            try {
                ZhkasNotificationListener.requestScan();
            } catch (Throwable ignored) {
            }
            try {
                ComponentName cn = new ComponentName(getContext(), ZhkasNotificationListener.class);
                ZhkasNotificationListener.requestRebind(cn);
            } catch (Throwable ignored) {
            }
        }
        JSObject ret = new JSObject();
        ret.put("captureEnabled", value);
        ret.put("enabled", isListenerEnabled(getContext()));
        call.resolve(ret);
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            try {
                Intent intent = new Intent(Settings.ACTION_SETTINGS);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
                call.resolve();
            } catch (Exception ex) {
                call.reject("Tidak bisa membuka pengaturan notifikasi: " + ex.getMessage());
            }
        }
    }

    @PluginMethod
    public void getPending(PluginCall call) {
        JSArray items = new JSArray();
        try {
            JSONArray arr = ZhkasNotificationListener.loadArray(prefs());
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                JSObject item = new JSObject();
                item.put("id", o.optString("id"));
                item.put("packageName", o.optString("packageName"));
                item.put("title", o.optString("title"));
                item.put("text", o.optString("text"));
                item.put("postedAt", o.optLong("postedAt", 0));
                items.put(item);
            }
        } catch (Throwable ignored) {}
        JSObject ret = new JSObject();
        ret.put("items", items);
        call.resolve(ret);
    }

    @PluginMethod
    public void dismiss(PluginCall call) {
        String id = call.getString("id", "");
        try {
            JSONArray arr = ZhkasNotificationListener.loadArray(prefs());
            JSONArray next = new JSONArray();
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                if (id.equals(o.optString("id"))) continue;
                next.put(o);
            }
            prefs().edit().putString(ZhkasNotificationListener.KEY_ITEMS, next.toString()).apply();
        } catch (Throwable ignored) {}
        call.resolve();
    }

    @PluginMethod
    public void clearPending(PluginCall call) {
        prefs().edit().putString(ZhkasNotificationListener.KEY_ITEMS, "[]").apply();
        call.resolve();
    }

    private static boolean isListenerEnabled(Context context) {
        try {
            String flat = Settings.Secure.getString(context.getContentResolver(), "enabled_notification_listeners");
            if (flat == null || flat.isEmpty()) return false;
            ComponentName cn = new ComponentName(context, ZhkasNotificationListener.class);
            return flat.contains(cn.flattenToString()) || flat.contains(context.getPackageName());
        } catch (Throwable e) {
            return false;
        }
    }
}
