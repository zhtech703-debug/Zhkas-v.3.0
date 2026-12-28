package com.zhkas.speechinput;

import android.Manifest;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.ArrayList;

/**
 * Native Android speech recognition bridge for the voice transaction sheet.
 *
 * <p>Android WebView does not expose Web Speech API's SpeechRecognition, so the
 * web layer talks to the device SpeechRecognizer through this plugin. Audio is
 * handled by the device speech service configured by the user; nothing is
 * uploaded by ZhKas itself.</p>
 */
@CapacitorPlugin(
    name = "SpeechInput",
    permissions = {
        @Permission(
            alias = "microphone",
            strings = { Manifest.permission.RECORD_AUDIO }
        )
    }
)
public class SpeechInputPlugin extends Plugin implements RecognitionListener {

    private static final String TAG = "SpeechInput";

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private SpeechRecognizer recognizer;
    private PluginCall pendingCall;
    private boolean finished = false;

    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject ret = new JSObject();
        boolean available;
        try {
            available = SpeechRecognizer.isRecognitionAvailable(getContext());
        } catch (Throwable error) {
            Log.w(TAG, "isRecognitionAvailable failed", error);
            available = false;
        }
        ret.put("available", available);
        call.resolve(ret);
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "microphonePermissionCallback");
            return;
        }
        beginListening(call);
    }

    @PermissionCallback
    private void microphonePermissionCallback(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) {
            beginListening(call);
        } else {
            call.reject(
                "Izin mikrofon ditolak. Izinkan akses mikrofon di Pengaturan aplikasi, atau ketik manual.",
                "PERMISSION_DENIED"
            );
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        mainHandler.post(() -> {
            if (recognizer != null) {
                try {
                    recognizer.stopListening();
                } catch (Throwable error) {
                    Log.w(TAG, "stopListening failed", error);
                }
            }
        });
        call.resolve();
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        mainHandler.post(() -> finishWithError("Perekaman suara dibatalkan.", "CANCELLED"));
        call.resolve();
    }

    private void beginListening(PluginCall call) {
        mainHandler.post(() -> {
            if (pendingCall != null) {
                finishWithError("Perekaman suara sebelumnya dibatalkan.", "CANCELLED");
            }
            try {
                if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
                    call.reject(
                        "Layanan pengenalan suara tidak tersedia di perangkat ini. Ketik manual untuk mencatat.",
                        "NOT_AVAILABLE"
                    );
                    return;
                }
                pendingCall = call;
                finished = false;
                speechEnded = false;
                endOfSpeechTime = 0;
                recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
                recognizer.setRecognitionListener(this);

                String lang = call.getString("lang", "id-ID");
                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, lang);
                intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
                intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getContext().getPackageName());
                recognizer.startListening(intent);
            } catch (Throwable error) {
                Log.e(TAG, "Failed to start speech recognition", error);
                finishWithError(
                    "Gagal memulai pengenalan suara. Coba lagi atau ketik manual.",
                    "START_FAILED"
                );
            }
        });
    }

    private void destroyRecognizer() {
        SpeechRecognizer current = recognizer;
        recognizer = null;
        if (current != null) {
            try {
                current.cancel();
            } catch (Throwable ignored) {
                // Ignore cleanup failures
            }
            try {
                current.destroy();
            } catch (Throwable ignored) {
                // Ignore cleanup failures
            }
        }
    }

    private void finishWithError(String message, String code) {
        if (finished) {
            return;
        }
        finished = true;
        PluginCall call = pendingCall;
        pendingCall = null;
        destroyRecognizer();
        if (call != null) {
            call.reject(message, code);
        }
    }

    private void finishWithText(String text) {
        if (finished) {
            return;
        }
        finished = true;
        PluginCall call = pendingCall;
        pendingCall = null;
        destroyRecognizer();
        if (call != null) {
            JSObject ret = new JSObject();
            ret.put("text", text);
            call.resolve(ret);
        }
    }

    private void emitPartial(Bundle params) {
        if (params == null) {
            return;
        }
        ArrayList<String> matches = params.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        if (matches == null || matches.isEmpty()) {
            return;
        }
        String text = matches.get(0);
        if (text == null || text.trim().isEmpty()) {
            return;
        }
        JSObject data = new JSObject();
        data.put("text", text);
        notifyListeners("partial", data);
    }

    @Override
    public void onReadyForSpeech(Bundle params) {}

    @Override
    public void onBeginningOfSpeech() {}

    @Override
    public void onRmsChanged(float rmsdB) {}

    @Override
    public void onBufferReceived(byte[] buffer) {}

    @Override
    public void onEndOfSpeech() {
        // Jangan segera reject di sini. onResults (sukses) atau onError (gagal)
        // masih akan dipanggil sistem setelah bicara berakhir. Reject di sini
        // akan membersihkan pendingCall sebelum onResults terkirim, sehingga
        // hasil suara selalu hilang ("tidak ada suara yang dikenali").
        speechEnded = true;
        startEndOfSpeechWatchdog();
    }

    private boolean speechEnded = false;
    private long endOfSpeechTime = 0;

    private void startEndOfSpeechWatchdog() {
        endOfSpeechTime = System.currentTimeMillis();
        mainHandler.removeCallbacks(endOfSpeechWatchdog);
        mainHandler.postDelayed(endOfSpeechWatchdog, 2500);
    }

    private final Runnable endOfSpeechWatchdog = new Runnable() {
        @Override
        public void run() {
            if (finished) return;
            if (!speechEnded) return;
            long elapsed = System.currentTimeMillis() - endOfSpeechTime;
            if (elapsed >= 2500) {
                // Tidak ada onResults/onError setelah bicara berakhir → anggap tidak ada suara
                finishWithError(
                    "Tidak ada suara yang dikenali. Coba lagi atau ketik manual.",
                    "NO_SPEECH"
                );
            }
        }
    };

    @Override
    public void onPartialResults(Bundle partialResults) {
        emitPartial(partialResults);
    }

    @Override
    public void onEvent(int eventType, Bundle params) {}

    @Override
    public void onError(int error) {
        String message;
        String code = "SPEECH_ERROR";
        switch (error) {
            case SpeechRecognizer.ERROR_AUDIO:
                message = "Masalah audio. Coba lagi atau ketik manual.";
                code = "AUDIO_ERROR";
                break;
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                message = "Izin mikrofon ditolak. Izinkan mikrofon di Pengaturan aplikasi, atau ketik manual.";
                code = "PERMISSION_DENIED";
                break;
            case SpeechRecognizer.ERROR_NETWORK:
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
                message = "Layanan suara butuh koneksi internet. Coba lagi saat online atau ketik manual.";
                code = "NETWORK";
                break;
            case SpeechRecognizer.ERROR_NO_MATCH:
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                message = "Suara tidak terdengar. Coba bicara lebih dekat lalu ulangi, atau ketik manual.";
                code = "NO_SPEECH";
                break;
            case SpeechRecognizer.ERROR_RECOGNIZER_BUSY:
                message = "Pengenalan suara sedang sibuk. Coba lagi sebentar.";
                code = "BUSY";
                break;
            case SpeechRecognizer.ERROR_SERVER:
                message = "Layanan suara sedang bermasalah. Coba lagi atau ketik manual.";
                code = "SERVER";
                break;
            default:
                message = "Pengenalan suara gagal (kode " + error + "). Coba lagi atau ketik manual.";
                break;
        }
        finishWithError(message, code);
    }

    @Override
    public void onResults(Bundle results) {
        ArrayList<String> matches = results != null
            ? results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
            : null;
        String text = matches != null && !matches.isEmpty() ? matches.get(0) : "";
        if (text != null && !text.trim().isEmpty()) {
            finishWithText(text.trim());
        } else {
            finishWithError(
                "Suara tidak terdengar. Coba lagi atau ketik manual.",
                "NO_SPEECH"
            );
        }
    }

    @Override
    protected void handleOnDestroy() {
        finished = true;
        PluginCall call = pendingCall;
        pendingCall = null;
        destroyRecognizer();
        if (call != null) {
            call.reject("Halaman ditutup saat merekam.", "CANCELLED");
        }
        super.handleOnDestroy();
    }
}
