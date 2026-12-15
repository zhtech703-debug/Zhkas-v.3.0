package com.zhkas.receiptpicker;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.media.ExifInterface;
import android.net.Uri;
import android.os.Build;
import android.os.Looper;
import android.provider.MediaStore;
import android.util.Base64;

import androidx.activity.result.ActivityResult;
import androidx.appcompat.app.AlertDialog;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;

/**
 * Picker foto struk khusus ZhKas.
 *
 * <p>Plugin kamera bawaan mendecode foto galeri secara penuh resolusi sebelum
 * memperkecilnya, sehingga foto besar (mis. 48 MP) atau HEIC menghasilkan
 * "Unable to process bitmap" di banyak HP. Plugin ini membaca batas gambar
 * dulu lalu decode dengan inSampleSize, menerapkan rotasi EXIF, dan
 * mengembalikan JPEG yang sudah diperkecil sebagai data URL. Semua format
 * yang didukung BitmapFactory (JPEG, PNG, WebP, HEIC pada Android 10+)
 * diubah ke JPEG di sini, jadi WebView tidak pernah menerima format yang
 * tidak bisa dibukanya.</p>
 */
@CapacitorPlugin(name = "ReceiptPicker")
public class ReceiptPickerPlugin extends Plugin {

    private static final int DEFAULT_MAX_DIMENSION = 2000;
    private static final int DEFAULT_QUALITY = 88;
    private static final int MAX_SAMPLE_SIZE = 64;

    private int maxDimension = DEFAULT_MAX_DIMENSION;
    private int quality = DEFAULT_QUALITY;
    private File pendingCameraFile;

    private interface StreamFactory {
        InputStream open() throws IOException;
    }

    @PluginMethod
    public void pick(final PluginCall call) {
        maxDimension = clamp(call.getInt("maxDimension", DEFAULT_MAX_DIMENSION), 800, 4000);
        quality = clamp(call.getInt("quality", DEFAULT_QUALITY), 50, 100);

        String source = call.getString("source", "prompt");
        if ("gallery".equals(source)) {
            launchGallery(call);
        } else if ("camera".equals(source)) {
            launchCamera(call);
        } else {
            showPrompt(call);
        }
    }

    private void showPrompt(final PluginCall call) {
        final Activity activity = getActivity();
        if (activity == null || activity.isFinishing() || activity.isDestroyed()) {
            call.reject("Aktivitas tidak tersedia", "NO_ACTIVITY");
            return;
        }
        final String title = call.getString("promptLabelHeader", "Scan struk");
        final String galleryLabel = call.getString("promptLabelPhoto", "Pilih dari galeri");
        final String cameraLabel = call.getString("promptLabelPicture", "Ambil foto");
        final String cancelLabel = call.getString("promptLabelCancel", "Batal");
        // Capacitor menjalankan @PluginMethod di thread latar "CapacitorPlugins".
        // AlertDialog.show() dari thread itu tidak pernah terpasang ke layar
        // (dan tidak melempar error), sehingga panggilan menggantung tanpa
        // dialog maupun pesan. Dialog wajib ditampilkan di UI thread.
        Runnable showDialog = () -> {
            try {
                new AlertDialog.Builder(activity)
                    .setTitle(title)
                    .setItems(new CharSequence[]{galleryLabel, cameraLabel}, (dialog, which) -> {
                        if (which == 0) {
                            launchGallery(call);
                        } else {
                            launchCamera(call);
                        }
                    })
                    .setNegativeButton(cancelLabel, (dialog, which) -> call.reject("cancelled", "CANCELLED"))
                    .setOnCancelListener(dialog -> call.reject("cancelled", "CANCELLED"))
                    .show();
            } catch (RuntimeException ex) {
                call.reject("Tidak bisa menampilkan pilihan foto: " + ex.getMessage(), "PICKER_FAILED");
            }
        };
        if (Looper.myLooper() == Looper.getMainLooper()) {
            showDialog.run();
        } else {
            activity.runOnUiThread(showDialog);
        }
    }

    private void launchGallery(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("image/*");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try {
            startActivityForResult(call, intent, "onGalleryResult");
        } catch (ActivityNotFoundException ex) {
            Intent fallback = new Intent(Intent.ACTION_PICK, MediaStore.Images.Media.EXTERNAL_CONTENT_URI);
            fallback.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            try {
                startActivityForResult(call, fallback, "onGalleryResult");
            } catch (ActivityNotFoundException ex2) {
                call.reject("Tidak ada aplikasi galeri yang tersedia", "NO_GALLERY_APP");
            }
        }
    }

    private void launchCamera(PluginCall call) {
        try {
            File dir = new File(getContext().getCacheDir(), "receipt-picker");
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
            pendingCameraFile = File.createTempFile("scan_", ".jpg", dir);
            Uri uri = FileProvider.getUriForFile(
                getContext(),
                // Memakai FileProvider bawaan template Capacitor aplikasi ini
                // (authority "<applicationId>.fileprovider", cache-path ".").
                getContext().getPackageName() + ".fileprovider",
                pendingCameraFile
            );
            Intent intent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            intent.putExtra(MediaStore.EXTRA_OUTPUT, uri);
            intent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            if (intent.resolveActivity(getContext().getPackageManager()) == null) {
                cleanupPendingCameraFile();
                call.reject("Kamera tidak tersedia di HP ini", "NO_CAMERA_APP");
                return;
            }
            startActivityForResult(call, intent, "onCameraResult");
        } catch (IOException ex) {
            cleanupPendingCameraFile();
            call.reject("Tidak bisa menyiapkan kamera: " + ex.getMessage(), "CAMERA_FAILED");
        } catch (RuntimeException ex) {
            cleanupPendingCameraFile();
            call.reject("Tidak bisa membuka kamera: " + ex.getMessage(), "CAMERA_FAILED");
        }
    }

    @ActivityCallback
    public void onGalleryResult(PluginCall call, ActivityResult result) {
        Uri uri = null;
        if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
            uri = result.getData().getData();
            if (uri == null && result.getData().getClipData() != null && result.getData().getClipData().getItemCount() > 0) {
                uri = result.getData().getClipData().getItemAt(0).getUri();
            }
        }
        if (uri == null) {
            call.reject("cancelled", "CANCELLED");
            return;
        }
        final Uri pickedUri = uri;
        processAsync(call, () -> getContext().getContentResolver().openInputStream(pickedUri), pickedUri);
    }

    @ActivityCallback
    public void onCameraResult(PluginCall call, ActivityResult result) {
        if (result.getResultCode() != Activity.RESULT_OK) {
            cleanupPendingCameraFile();
            call.reject("cancelled", "CANCELLED");
            return;
        }
        final File file = pendingCameraFile;
        if (file != null && file.exists() && file.length() > 0) {
            processAsync(call, () -> new FileInputStream(file), null);
            return;
        }
        // Sebagian aplikasi kamera mengabaikan EXTRA_OUTPUT dan hanya
        // mengembalikan thumbnail lewat Intent.
        Bitmap thumbnail = null;
        try {
            if (result.getData() != null && result.getData().getExtras() != null) {
                Object data = result.getData().getExtras().get("data");
                if (data instanceof Bitmap) {
                    thumbnail = (Bitmap) data;
                }
            }
        } catch (RuntimeException ignored) {
        }
        cleanupPendingCameraFile();
        if (thumbnail != null) {
            final Bitmap bmp = thumbnail;
            new Thread(() -> compressAndResolve(call, bmp, null)).start();
        } else {
            call.reject("Foto dari kamera kosong. Coba lagi.", "EMPTY_PHOTO");
        }
    }

    private void processAsync(final PluginCall call, final StreamFactory factory, final Uri sourceUri) {
        new Thread(() -> {
            try {
                Bitmap bitmap = decodeDownsampled(factory);
                if (bitmap == null) {
                    String mime = sourceUri != null ? safeMimeType(sourceUri) : null;
                    call.reject(unsupportedMessage(mime), "UNSUPPORTED_IMAGE");
                    return;
                }
                bitmap = applyExifRotation(factory, bitmap);
                compressAndResolve(call, bitmap, null);
            } catch (OutOfMemoryError err) {
                call.reject("Foto terlalu besar untuk diproses HP ini. Coba foto dengan resolusi lebih kecil.", "IMAGE_TOO_LARGE");
            } catch (Exception ex) {
                call.reject("Foto tidak bisa dibaca: " + readableMessage(ex), "READ_FAILED");
            } finally {
                cleanupPendingCameraFile();
            }
        }).start();
    }

    private void compressAndResolve(PluginCall call, Bitmap bitmap, String ignoredMime) {
        try {
            int width = bitmap.getWidth();
            int height = bitmap.getHeight();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            boolean ok = bitmap.compress(Bitmap.CompressFormat.JPEG, quality, out);
            bitmap.recycle();
            if (!ok || out.size() == 0) {
                call.reject("Foto gagal diproses. Coba foto lain.", "PROCESS_FAILED");
                return;
            }
            JSObject ret = new JSObject();
            ret.put("dataUrl", "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
            ret.put("format", "jpeg");
            ret.put("width", width);
            ret.put("height", height);
            call.resolve(ret);
        } catch (OutOfMemoryError err) {
            call.reject("Foto terlalu besar untuk diproses HP ini. Coba foto dengan resolusi lebih kecil.", "IMAGE_TOO_LARGE");
        } catch (RuntimeException ex) {
            call.reject("Foto gagal diproses: " + readableMessage(ex), "PROCESS_FAILED");
        }
    }

    private Bitmap decodeDownsampled(StreamFactory factory) throws IOException {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        try (InputStream in = factory.open()) {
            if (in == null) {
                return null;
            }
            BitmapFactory.decodeStream(in, null, bounds);
        }
        int width = bounds.outWidth;
        int height = bounds.outHeight;
        if (width <= 0 || height <= 0) {
            return decodeWithSample(factory, MAX_SAMPLE_SIZE);
        }
        int sample = 1;
        while (Math.max(width, height) / sample > maxDimension && sample < MAX_SAMPLE_SIZE) {
            sample *= 2;
        }
        // BitmapFactory.decodeStream mengembalikan null (bukan exception)
        // saat memori tidak cukup; naikkan sampling sampai berhasil.
        while (true) {
            Bitmap bitmap = decodeWithSample(factory, sample);
            if (bitmap != null || sample >= MAX_SAMPLE_SIZE) {
                return bitmap;
            }
            sample *= 2;
        }
    }

    private Bitmap decodeWithSample(StreamFactory factory, int sampleSize) throws IOException {
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inSampleSize = sampleSize;
        try (InputStream in = factory.open()) {
            if (in == null) {
                return null;
            }
            return BitmapFactory.decodeStream(in, null, options);
        }
    }

    private Bitmap applyExifRotation(StreamFactory factory, Bitmap bitmap) {
        try (InputStream in = factory.open()) {
            if (in == null) {
                return bitmap;
            }
            ExifInterface exif = new ExifInterface(in);
            int orientation = exif.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
            Matrix matrix = new Matrix();
            switch (orientation) {
                case ExifInterface.ORIENTATION_ROTATE_90:
                    matrix.postRotate(90);
                    break;
                case ExifInterface.ORIENTATION_ROTATE_180:
                    matrix.postRotate(180);
                    break;
                case ExifInterface.ORIENTATION_ROTATE_270:
                    matrix.postRotate(270);
                    break;
                case ExifInterface.ORIENTATION_FLIP_HORIZONTAL:
                    matrix.postScale(-1, 1);
                    break;
                case ExifInterface.ORIENTATION_FLIP_VERTICAL:
                    matrix.postScale(1, -1);
                    break;
                case ExifInterface.ORIENTATION_TRANSPOSE:
                    matrix.postRotate(90);
                    matrix.postScale(-1, 1);
                    break;
                case ExifInterface.ORIENTATION_TRANSVERSE:
                    matrix.postRotate(270);
                    matrix.postScale(-1, 1);
                    break;
                default:
                    return bitmap;
            }
            Bitmap rotated = Bitmap.createBitmap(bitmap, 0, 0, bitmap.getWidth(), bitmap.getHeight(), matrix, true);
            if (rotated != bitmap) {
                bitmap.recycle();
            }
            return rotated;
        } catch (IOException | RuntimeException ex) {
            return bitmap;
        }
    }

    private String safeMimeType(Uri uri) {
        try {
            ContentResolver resolver = getContext().getContentResolver();
            String mime = resolver.getType(uri);
            if (mime != null) {
                return mime;
            }
            String path = uri.getPath();
            if (path != null) {
                int dot = path.lastIndexOf('.');
                if (dot >= 0 && dot + 1 < path.length()) {
                    return path.substring(dot + 1).toLowerCase();
                }
            }
        } catch (RuntimeException ignored) {
        }
        return null;
    }

    private String unsupportedMessage(String mime) {
        String value = mime == null ? "" : mime.toLowerCase();
        if (value.contains("heic") || value.contains("heif") || value.contains("avif")) {
            return "Format foto " + mime + " tidak bisa dibuka Android ini. Ubah ke JPG dulu (mis. screenshot foto itu, atau simpan ulang sebagai JPG) lalu coba lagi.";
        }
        return "Format foto tidak didukung (" + (mime == null ? "tidak diketahui" : mime) + "). Coba foto JPG/PNG lain.";
    }

    private String readableMessage(Exception ex) {
        String message = ex.getMessage();
        return message == null || message.isEmpty() ? ex.getClass().getSimpleName() : message;
    }

    private void cleanupPendingCameraFile() {
        File file = pendingCameraFile;
        pendingCameraFile = null;
        if (file != null && file.exists()) {
            //noinspection ResultOfMethodCallIgnored
            file.delete();
        }
    }

    private static int clamp(int value, int min, int max) {
        return Math.max(min, Math.min(max, value));
    }
}
