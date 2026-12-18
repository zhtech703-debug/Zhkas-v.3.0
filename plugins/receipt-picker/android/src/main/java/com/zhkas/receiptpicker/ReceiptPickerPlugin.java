package com.zhkas.receiptpicker;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.ImageDecoder;
import android.graphics.Matrix;
import android.media.ExifInterface;
import android.net.Uri;
import android.os.Build;
import android.os.Looper;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Log;
import android.util.Size;

import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.FileProvider;

import com.google.mlkit.vision.documentscanner.GmsDocumentScanner;
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions;
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning;
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult;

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
 * <p>Decode+downsample+EXIF di native (hindari "Unable to process bitmap").</p>
 *
 * <p>Memakai jalur resmi Capacitor: {@link #handlePickerResult} dengan
 * {@code @ActivityCallback} + startActivityForResult(call,intent,"handlePickerResult").
 * Jalur legacy requestCode TIDAK dipakai: Bridge hanya meneruskan hasil bila
 * requestCode terdaftar di anotasi @CapacitorPlugin(requestCodes=...), dan
 * tanpa itu hasil pemilih dibuang. Launch dijalankan di UI thread.</p>
 */
@CapacitorPlugin(name = "ReceiptPicker")
public class ReceiptPickerPlugin extends Plugin {

    private static final String TAG = "ReceiptPicker";
    private static final int DEFAULT_MAX_DIMENSION = 2000;
    private static final int DEFAULT_QUALITY = 88;
    private static final int MAX_SAMPLE_SIZE = 64;

    private int maxDimension = DEFAULT_MAX_DIMENSION;
    private int quality = DEFAULT_QUALITY;
    private File pendingCameraFile;
    private PluginCall pendingCall;
    private String pendingSource;
    private ActivityResultLauncher<IntentSenderRequest> scannerLauncher;
    private PluginCall pendingScanCall;

    @Override
    public void load() {
        scannerLauncher = getActivity().registerForActivityResult(
            new ActivityResultContracts.StartIntentSenderForResult(),
            result -> {
                PluginCall call = pendingScanCall;
                pendingScanCall = null;
                if (call == null) return;
                notifyStage("result");
                if (result == null || result.getResultCode() != Activity.RESULT_OK) {
                    call.reject("Batal memindai", "CANCELLED");
                    return;
                }
                try {
                    GmsDocumentScanningResult scanResult = GmsDocumentScanningResult.fromActivityResultIntent(result.getData());
                    if (scanResult == null || scanResult.getPages() == null || scanResult.getPages().isEmpty()) {
                        call.reject("Hasil scan tidak ditemukan", "NO_IMAGE");
                        return;
                    }
                    Uri uri = scanResult.getPages().get(0).getImageUri();
                    if (uri == null) {
                        call.reject("Hasil scan tidak bisa dibaca", "NO_IMAGE");
                        return;
                    }
                    processUri(call, uri);
                } catch (Throwable ex) {
                    Log.e(TAG, "scan result failed", ex);
                    call.reject("Hasil scan tidak bisa diproses: " + ex.getMessage(), "READ_FAILED");
                }
            }
        );
    }

    @PluginMethod
    public void scanDocument(final PluginCall call) {
        Log.d(TAG, "scanDocument() entered");
        notifyStage("received");
        maxDimension = clamp(call.getInt("maxDimension", DEFAULT_MAX_DIMENSION), 800, 4000);
        quality = clamp(call.getInt("quality", DEFAULT_QUALITY), 50, 95);
        pendingScanCall = call;
        getActivity().runOnUiThread(() -> {
            try {
                GmsDocumentScannerOptions options = new GmsDocumentScannerOptions.Builder()
                    .setGalleryImportAllowed(false)
                    .setPageLimit(1)
                    .setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG)
                    .setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_FULL)
                    .build();
                GmsDocumentScanner scanner = GmsDocumentScanning.getClient(options);
                scanner.getStartScanIntent(getActivity())
                    .addOnSuccessListener(intentSender -> {
                        try {
                            scannerLauncher.launch(new IntentSenderRequest.Builder(intentSender).build());
                            notifyStage("scanner_opened");
                        } catch (Throwable ex) {
                            pendingScanCall = null;
                            call.reject("Gagal membuka scanner: " + ex.getMessage(), "LAUNCH_FAILED");
                        }
                    })
                    .addOnFailureListener(ex -> {
                        pendingScanCall = null;
                        call.reject("Scanner dokumen tidak tersedia: " + ex.getMessage(), "SCANNER_UNAVAILABLE");
                    });
            } catch (Throwable ex) {
                pendingScanCall = null;
                call.reject("Gagal membuka scanner: " + ex.getMessage(), "LAUNCH_FAILED");
            }
        });
    }

    @PluginMethod
    public void pick(final PluginCall call) {
        Log.d(TAG, "pick() entered source=" + call.getString("source"));
        notifyStage("received");
        maxDimension = clamp(call.getInt("maxDimension", DEFAULT_MAX_DIMENSION), 800, 4000);
        quality = clamp(call.getInt("quality", DEFAULT_QUALITY), 50, 95);
        final String source = call.getString("source", "gallery");

        // startActivityForResult(call,intent,"handlePickerResult") menyimpan
        // call di bridge; pendingCall hanya cadangan bila call callback null.
        pendingCall = call;

        // HARUS di UI thread agar activity pemilih benar-benar tampil.
        getActivity().runOnUiThread(() -> {
            try {
                if ("camera".equals(source)) {
                    launchCamera(call);
                } else {
                    launchGallery(call);
                }
            } catch (Throwable ex) {
                Log.e(TAG, "launch failed", ex);
                pendingSource = null;
                pendingCall = null;
                call.reject("Gagal membuka pemilih foto: " + ex.getMessage(), "LAUNCH_FAILED");
            }
        });
    }

    private void launchGallery(final PluginCall call) {
        pendingSource = "gallery";
        Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("image/*");
        try {
            startActivityForResult(call, intent, "handlePickerResult");
            notifyStage("gallery_opened");
            Log.d(TAG, "gallery launch requested");
        } catch (Exception ex) {
            Log.w(TAG, "ACTION_GET_CONTENT gagal, coba ACTION_PICK", ex);
            try {
                Intent fallback = new Intent(Intent.ACTION_PICK, MediaStore.Images.Media.EXTERNAL_CONTENT_URI);
                fallback.setType("image/*");
                startActivityForResult(call, fallback, "handlePickerResult");
                notifyStage("gallery_opened");
                Log.d(TAG, "gallery fallback launch requested");
            } catch (Exception ex2) {
                pendingSource = null;
                pendingCall = null;
                call.reject("Tidak ada aplikasi galeri yang tersedia", "NO_GALLERY_APP");
            }
        }
    }

    private void launchCamera(final PluginCall call) {
        pendingSource = "camera";
        try {
            File photoFile = File.createTempFile("zhkas_receipt_", ".jpg", getContext().getCacheDir());
            pendingCameraFile = photoFile;
            Uri uri = FileProvider.getUriForFile(
                getContext(),
                getContext().getPackageName() + ".fileprovider",
                photoFile
            );
            Intent intent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            intent.putExtra(MediaStore.EXTRA_OUTPUT, uri);
            intent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            if (intent.resolveActivity(getContext().getPackageManager()) == null) {
                cleanupPendingCameraFile();
                pendingSource = null;
                pendingCall = null;
                call.reject("Kamera tidak tersedia di HP ini", "NO_CAMERA_APP");
                return;
            }
            startActivityForResult(call, intent, "handlePickerResult");
            notifyStage("camera_opened");
            Log.d(TAG, "camera launch requested");
        } catch (Throwable ex) {
            cleanupPendingCameraFile();
            pendingSource = null;
            pendingCall = null;
            call.reject("Tidak bisa menyiapkan kamera: " + ex.getMessage(), "CAMERA_FAILED");
        }
    }

    @ActivityCallback
    private void handlePickerResult(PluginCall call, ActivityResult result) {
        Log.d(TAG, "handlePickerResult source=" + pendingSource
            + " code=" + (result == null ? "null" : result.getResultCode()));
        if (call == null) {
            call = pendingCall;
        }
        pendingCall = null;
        final String source = pendingSource;
        pendingSource = null;

        if (call == null) {
            Log.w(TAG, "call hilang pada result");
            cleanupPendingCameraFile();
            return;
        }

        if ("camera".equals(source)) {
            onCameraResult(call, result);
        } else {
            onGalleryResult(call, result);
        }
    }

    private void onGalleryResult(PluginCall call, ActivityResult result) {
        notifyStage("result");
        if (result == null || result.getResultCode() != Activity.RESULT_OK) {
            call.reject("Batal memilih foto", "CANCELLED");
            return;
        }
        Intent data = result.getData();
        Uri uri = data == null ? null : data.getData();
        if (uri == null && data != null && data.getClipData() != null && data.getClipData().getItemCount() > 0) {
            uri = data.getClipData().getItemAt(0).getUri();
        }
        if (uri == null) {
            call.reject("Foto tidak bisa dibaca", "NO_IMAGE");
            return;
        }
        processUri(call, uri);
    }

    private void onCameraResult(PluginCall call, ActivityResult result) {
        notifyStage("result");
        File file = pendingCameraFile;
        if (result == null || result.getResultCode() != Activity.RESULT_OK) {
            cleanupPendingCameraFile();
            call.reject("Batal mengambil foto", "CANCELLED");
            return;
        }
        if (file == null || !file.exists()) {
            cleanupPendingCameraFile();
            call.reject("Hasil kamera tidak ditemukan", "NO_IMAGE");
            return;
        }
        processUri(call, Uri.fromFile(file));
    }

    private void processUri(final PluginCall call, final Uri uri) {
        new Thread(() -> {
            notifyStage("processing");
            try {
                JSObject payload = readAsPayload(uri);
                resolveOnUi(call, payload);
            } catch (SecurityException ex) {
                rejectOnUi(call, "Akses foto ditolak. Coba pilih foto lain.", "PERMISSION_DENIED");
            } catch (OutOfMemoryError ex) {
                rejectOnUi(call, "Foto terlalu besar untuk diproses. Coba foto lain yang lebih kecil.", "IMAGE_TOO_LARGE");
            } catch (Throwable ex) {
                String message = ex.getMessage();
                if (message == null || message.trim().isEmpty()) {
                    message = "Foto tidak bisa diproses.";
                }
                Log.e(TAG, "processUri failed", ex);
                rejectOnUi(call, message, "READ_FAILED");
            } finally {
                cleanupPendingCameraFile();
            }
        }, "zhkas-receipt-picker").start();
    }

    private JSObject readAsPayload(Uri uri) throws IOException {
        // Salin content:// ke file lokal dulu agar decode stabil (menghindari
        // "Input was incomplete" pada URI cloud/picker yang stream-nya sementara).
        Uri decodeUri = uri;
        File tempCopy = null;
        if (uri != null && "content".equalsIgnoreCase(uri.getScheme())) {
            tempCopy = copyToTempFile(uri);
            if (tempCopy != null) decodeUri = Uri.fromFile(tempCopy);
        }
        try {
            DecodedImage decoded;
            try {
                decoded = decodeDownsampled(decodeUri, maxDimension);
            } catch (IOException firstError) {
                // Sebagian HEIC Samsung (kotak meta setelah mdat) ditolak
                // BitmapFactory/ImageDecoder AOSP, tetapi tetap bisa
                // di-decode oleh MediaProvider. Coba thumbnail sistem dulu.
                Bitmap fallback = decodeThumbnail(uri);
                if (fallback == null) throw firstError;
                decoded = new DecodedImage(fallback, "image/*", true);
                Log.d(TAG, "decode fallback thumbnail berhasil");
            }
            Log.d(TAG, "decoded " + decoded.bitmap.getWidth() + "x" + decoded.bitmap.getHeight()
                + " mime=" + decoded.mimeType + " exifApplied=" + decoded.exifApplied);
            // ImageDecoder sudah menerapkan rotasi EXIF; jangan putar dua kali.
            Bitmap bitmap = decoded.exifApplied ? decoded.bitmap : rotateByExif(decoded.bitmap, decodeUri);

            int width = bitmap.getWidth();
            int height = bitmap.getHeight();
            float scale = Math.min(1f, ((float) maxDimension) / Math.max(width, height));
            if (scale < 1f) {
                int targetWidth = Math.max(1, Math.round(width * scale));
                int targetHeight = Math.max(1, Math.round(height * scale));
                Bitmap resized = Bitmap.createScaledBitmap(bitmap, targetWidth, targetHeight, true);
                if (resized != bitmap) {
                    bitmap.recycle();
                    bitmap = resized;
                }
            }

            byte[] jpeg = compressJpeg(bitmap, quality);
            int outWidth = bitmap.getWidth();
            int outHeight = bitmap.getHeight();
            bitmap.recycle();

            JSObject payload = new JSObject();
            payload.put("dataUrl", "data:image/jpeg;base64," + Base64.encodeToString(jpeg, Base64.NO_WRAP));
            payload.put("mimeType", "image/jpeg");
            payload.put("width", outWidth);
            payload.put("height", outHeight);
            payload.put("size", jpeg.length);
            return payload;
        } finally {
            if (tempCopy != null && tempCopy.exists()) {
                //noinspection ResultOfMethodCallIgnored
                tempCopy.delete();
            }
        }
    }

    private File copyToTempFile(Uri uri) {
        InputStream input = null;
        java.io.FileOutputStream output = null;
        try {
            File dir = getContext().getCacheDir();
            File out = File.createTempFile("zhkas-pick-", ".img", dir);
            input = getContext().getContentResolver().openInputStream(uri);
            if (input == null) {
                out.delete();
                return null;
            }
            output = new java.io.FileOutputStream(out);
            byte[] buf = new byte[8192];
            int n;
            long total = 0;
            while ((n = input.read(buf)) >= 0) {
                output.write(buf, 0, n);
                total += n;
                // Jangan pernah men-decode salinan yang terpotong: file
                // parsial memicu "Input was incomplete". Pakai URI asli
                // sebagai fallback bila file terlalu besar.
                if (total > 64L * 1024L * 1024L) {
                    out.delete();
                    return null;
                }
            }
            output.flush();
            if (total <= 0) { out.delete(); return null; }
            Log.d(TAG, "temp copy " + total + " bytes");
            return out;
        } catch (Throwable ex) {
            Log.w(TAG, "copyToTempFile gagal", ex);
            return null;
        } finally {
            try { if (input != null) input.close(); } catch (Throwable ignored) {}
            try { if (output != null) output.close(); } catch (Throwable ignored) {}
        }
    }

    private DecodedImage decodeDownsampled(Uri uri, int maxDim) throws IOException {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        decodeStream(uri, bounds);

        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
            // BitmapFactory tidak mengenal format ini (mis. HEIC pada
            // beberapa perangkat Samsung menghasilkan bounds kosong dan
            // decodeStream null) -> jalur platform ImageDecoder.
            Bitmap viaDecoder = decodeWithImageDecoder(uri, maxDim);
            if (viaDecoder != null) {
                return new DecodedImage(viaDecoder, "image/*", true);
            }
            Bitmap direct = decodeStream(uri, null);
            if (direct == null) {
                throw new IOException("Format foto tidak didukung");
            }
            return new DecodedImage(direct, "image/*", false);
        }

        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inPreferredConfig = Bitmap.Config.ARGB_8888;
        options.inSampleSize = computeInSampleSize(bounds.outWidth, bounds.outHeight, maxDim);

        Bitmap bitmap = null;
        while (options.inSampleSize <= MAX_SAMPLE_SIZE) {
            try {
                bitmap = decodeStream(uri, options);
            } catch (OutOfMemoryError oom) {
                bitmap = null;
            }
            if (bitmap != null) {
                break;
            }
            options.inSampleSize *= 2;
        }

        if (bitmap == null) {
            Bitmap viaDecoder = decodeWithImageDecoder(uri, maxDim);
            if (viaDecoder != null) {
                return new DecodedImage(viaDecoder, "image/*", true);
            }
            throw new IOException("Foto terlalu besar untuk diproses. Coba foto lain yang lebih kecil.");
        }

        String mime = bounds.outMimeType == null ? "image/*" : bounds.outMimeType;
        return new DecodedImage(bitmap, mime, false);
    }

    /**
     * Fallback untuk gambar galeri yang ditolak decoder AOSP (mis. HEIC
     * Samsung dengan kotak meta setelah mdat). MediaProvider punya decoder
     * sendiri yang mengikuti dukungan galeri perangkat.
     */
    private Bitmap decodeThumbnail(Uri uri) {
        if (uri == null || !"content".equalsIgnoreCase(uri.getScheme())) return null;
        ContentResolver resolver = getContext().getContentResolver();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            try {
                Bitmap thumb = resolver.loadThumbnail(uri, new Size(maxDimension, maxDimension), null);
                if (thumb != null && thumb.getWidth() > 0 && thumb.getHeight() > 0) {
                    if (thumb.getConfig() == Bitmap.Config.HARDWARE) {
                        Bitmap copy = thumb.copy(Bitmap.Config.ARGB_8888, false);
                        thumb.recycle();
                        if (copy != null) return copy;
                    } else {
                        return thumb;
                    }
                }
            } catch (Throwable ex) {
                Log.w(TAG, "loadThumbnail gagal", ex);
            }
        }
        try {
            android.media.MediaMetadataRetriever retriever = new android.media.MediaMetadataRetriever();
            try {
                retriever.setDataSource(getContext(), uri);
                Bitmap frame = retriever.getFrameAtTime(-1);
                if (frame != null && frame.getWidth() > 0 && frame.getHeight() > 0) {
                    return frame;
                }
            } finally {
                try { retriever.release(); } catch (Throwable ignored) {}
            }
        } catch (Throwable ex) {
            Log.w(TAG, "MediaMetadataRetriever gagal", ex);
        }
        return null;
    }

    /**
     * Fallback decode untuk format yang tidak dikenal BitmapFactory di
     * perangkat ini (umumnya HEIC/HEIF dan AVIF). ImageDecoder adalah
     * jalur platform resmi Android 9+ dan otomatis menerapkan rotasi EXIF,
     * karena itu hasil decode-nya menandai exifApplied=true.
     */
    private Bitmap decodeWithImageDecoder(Uri uri, int maxDim) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
            return null;
        }
        try {
            ImageDecoder.Source source;
            if ("file".equalsIgnoreCase(uri.getScheme())) {
                source = ImageDecoder.createSource(new File(uri.getPath()));
            } else {
                source = ImageDecoder.createSource(getContext().getContentResolver(), uri);
            }
            Bitmap decoded = ImageDecoder.decodeBitmap(source, (decoder, info, src) -> {
                Size size = info.getSize();
                decoder.setTargetSampleSize(computeInSampleSize(size.getWidth(), size.getHeight(), maxDim));
            });
            // Bitmap hasil ImageDecoder bisa berconfig HARDWARE yang tidak
            // bisa di-scale/dicompress secara software. Salin ke ARGB_8888.
            if (decoded != null && decoded.getConfig() == Bitmap.Config.HARDWARE) {
                Bitmap copy = decoded.copy(Bitmap.Config.ARGB_8888, false);
                decoded.recycle();
                return copy;
            }
            return decoded;
        } catch (Throwable ex) {
            Log.w(TAG, "ImageDecoder gagal", ex);
            return null;
        }
    }

    private Bitmap decodeStream(Uri uri, BitmapFactory.Options options) throws IOException {
        InputStream input = openInputStream(uri);
        try {
            return BitmapFactory.decodeStream(input, null, options);
        } finally {
            closeQuietly(input);
        }
    }

    private InputStream openInputStream(Uri uri) throws IOException {
        if (uri == null) {
            throw new IOException("Foto tidak ditemukan");
        }
        String scheme = uri.getScheme();
        if ("file".equalsIgnoreCase(scheme)) {
            String path = uri.getPath();
            if (path == null) {
                throw new IOException("Foto tidak ditemukan");
            }
            return new FileInputStream(new File(path));
        }

        ContentResolver resolver = getContext().getContentResolver();
        InputStream input = resolver.openInputStream(uri);
        if (input == null) {
            throw new IOException("Foto tidak bisa dibuka");
        }
        return input;
    }

    private Bitmap rotateByExif(Bitmap bitmap, Uri uri) {
        int orientation = ExifInterface.ORIENTATION_NORMAL;
        InputStream input = null;
        try {
            input = openInputStream(uri);
            ExifInterface exif = new ExifInterface(input);
            orientation = exif.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
        } catch (Throwable ignored) {
            orientation = ExifInterface.ORIENTATION_NORMAL;
        } finally {
            closeQuietly(input);
        }

        Matrix matrix = new Matrix();
        switch (orientation) {
            case ExifInterface.ORIENTATION_FLIP_HORIZONTAL:
                matrix.setScale(-1, 1);
                break;
            case ExifInterface.ORIENTATION_ROTATE_180:
                matrix.setRotate(180);
                break;
            case ExifInterface.ORIENTATION_FLIP_VERTICAL:
                matrix.setRotate(180);
                matrix.postScale(-1, 1);
                break;
            case ExifInterface.ORIENTATION_TRANSPOSE:
                matrix.setRotate(90);
                matrix.postScale(-1, 1);
                break;
            case ExifInterface.ORIENTATION_ROTATE_90:
                matrix.setRotate(90);
                break;
            case ExifInterface.ORIENTATION_TRANSVERSE:
                matrix.setRotate(-90);
                matrix.postScale(-1, 1);
                break;
            case ExifInterface.ORIENTATION_ROTATE_270:
                matrix.setRotate(-90);
                break;
            default:
                return bitmap;
        }

        try {
            Bitmap rotated = Bitmap.createBitmap(bitmap, 0, 0, bitmap.getWidth(), bitmap.getHeight(), matrix, true);
            if (rotated != bitmap) {
                bitmap.recycle();
            }
            return rotated;
        } catch (Throwable ignored) {
            return bitmap;
        }
    }

    private byte[] compressJpeg(Bitmap bitmap, int qualityValue) throws IOException {
        int q = qualityValue;
        byte[] output = null;
        for (int attempt = 0; attempt < 5; attempt++) {
            ByteArrayOutputStream stream = new ByteArrayOutputStream();
            boolean ok = bitmap.compress(Bitmap.CompressFormat.JPEG, q, stream);
            if (!ok) {
                throw new IOException("Gagal mengompresi foto");
            }
            output = stream.toByteArray();
            if (output.length <= 2_500_000 || q <= 60) {
                break;
            }
            q -= 10;
        }
        if (output == null) {
            throw new IOException("Gagal mengompresi foto");
        }
        return output;
    }

    private static int computeInSampleSize(int width, int height, int maxDim) {
        int inSampleSize = 1;
        int halfHeight = height;
        int halfWidth = width;
        while ((halfHeight / inSampleSize) > maxDim * 2 || (halfWidth / inSampleSize) > maxDim * 2) {
            inSampleSize *= 2;
            if (inSampleSize >= MAX_SAMPLE_SIZE) {
                return MAX_SAMPLE_SIZE;
            }
        }
        while ((height / inSampleSize) > maxDim * 2 || (width / inSampleSize) > maxDim * 2) {
            inSampleSize *= 2;
            if (inSampleSize >= MAX_SAMPLE_SIZE) {
                return MAX_SAMPLE_SIZE;
            }
        }
        return Math.max(1, inSampleSize);
    }

    private void resolveOnUi(final PluginCall call, final JSObject payload) {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            call.resolve(payload);
            return;
        }
        getActivity().runOnUiThread(() -> call.resolve(payload));
    }

    private void rejectOnUi(final PluginCall call, final String message, final String code) {
        if (call == null) return;
        if (Looper.myLooper() == Looper.getMainLooper()) {
            call.reject(message, code);
            return;
        }
        getActivity().runOnUiThread(() -> call.reject(message, code));
    }

    private void notifyStage(String stage) {
        try {
            JSObject data = new JSObject();
            data.put("stage", stage);
            notifyListeners("pickStage", data);
        } catch (Throwable ignored) {
        }
    }

    private void cleanupPendingCameraFile() {
        File file = pendingCameraFile;
        pendingCameraFile = null;
        if (file != null && file.exists()) {
            //noinspection ResultOfMethodCallIgnored
            file.delete();
        }
    }

    private static void closeQuietly(InputStream input) {
        if (input == null) return;
        try {
            input.close();
        } catch (IOException ignored) {
        }
    }

    private static int clamp(int value, int min, int max) {
        return Math.max(min, Math.min(max, value));
    }

    private static final class DecodedImage {
        final Bitmap bitmap;
        final String mimeType;
        // true bila decoder sudah menerapkan rotasi EXIF (ImageDecoder),
        // sehingga rotateByExif tidak boleh dijalankan lagi.
        final boolean exifApplied;

        DecodedImage(Bitmap bitmap, String mimeType, boolean exifApplied) {
            this.bitmap = bitmap;
            this.mimeType = mimeType;
            this.exifApplied = exifApplied;
        }
    }
}
