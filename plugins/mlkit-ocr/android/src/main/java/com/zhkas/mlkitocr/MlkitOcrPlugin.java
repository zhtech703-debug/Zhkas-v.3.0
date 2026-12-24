package com.zhkas.mlkitocr;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.ColorMatrix;
import android.graphics.ColorMatrixColorFilter;
import android.graphics.Paint;
import android.util.Base64;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

/**
 * On-device ML Kit text recognition for receipt photos with contrast and grayscale preprocessing.
 */
@CapacitorPlugin(name = "MlkitOcr")
public class MlkitOcrPlugin extends Plugin {

    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("available", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void recognize(PluginCall call) {
        String imageBase64 = call.getString("imageBase64");
        if (imageBase64 == null || imageBase64.isEmpty()) {
            call.reject("imageBase64 is required");
            return;
        }

        int comma = imageBase64.indexOf(',');
        String raw = comma >= 0 ? imageBase64.substring(comma + 1) : imageBase64;

        byte[] bytes;
        try {
            bytes = Base64.decode(raw, Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            call.reject("imageBase64 is not valid base64", e);
            return;
        }

        Bitmap bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
        if (bitmap == null) {
            call.reject("Image could not be decoded", "DECODE_FAILED");
            return;
        }

        // Apply preprocessing: Grayscale + Increased contrast for thermal receipt clarity
        Bitmap processed = enhanceBitmapForOcr(bitmap);

        InputImage image = InputImage.fromBitmap(processed, 0);
        TextRecognizer recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        recognizer.process(image)
            .addOnSuccessListener(result -> {
                try {
                    call.resolve(toResult(result));
                } finally {
                    recognizer.close();
                    if (processed != bitmap) {
                        processed.recycle();
                    }
                    bitmap.recycle();
                }
            })
            .addOnFailureListener(e -> {
                recognizer.close();
                if (processed != bitmap) {
                    processed.recycle();
                }
                bitmap.recycle();
                call.reject("ML Kit recognition failed", "OCR_FAILED", e);
            });
    }

    private Bitmap enhanceBitmapForOcr(Bitmap src) {
        try {
            int w = src.getWidth();
            int h = src.getHeight();
            Bitmap dest = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(dest);
            Paint paint = new Paint();

            ColorMatrix cm = new ColorMatrix();
            cm.setSaturation(0); // Grayscale

            // Increase contrast: scale factor 1.35, offset -35
            float scale = 1.35f;
            float translate = -35f;
            ColorMatrix contrast = new ColorMatrix(new float[] {
                scale, 0, 0, 0, translate,
                0, scale, 0, 0, translate,
                0, 0, scale, 0, translate,
                0, 0, 0, 1, 0
            });
            cm.postConcat(contrast);
            paint.setColorFilter(new ColorMatrixColorFilter(cm));
            canvas.drawBitmap(src, 0, 0, paint);
            return dest;
        } catch (Throwable t) {
            return src; // Fallback to original if enhancement fails
        }
    }

    private JSObject toResult(Text result) {
        JSObject ret = new JSObject();
        ret.put("text", result.getText() == null ? "" : result.getText());

        JSArray blocks = new JSArray();
        for (Text.TextBlock block : result.getTextBlocks()) {
            JSObject b = new JSObject();
            b.put("text", block.getText());
            JSArray lines = new JSArray();
            for (Text.Line line : block.getLines()) {
                JSObject l = new JSObject();
                l.put("text", line.getText());
                JSArray elements = new JSArray();
                for (Text.Element el : line.getElements()) {
                    elements.put(el.getText());
                }
                l.put("elements", elements);
                lines.put(l);
            }
            b.put("lines", lines);
            blocks.put(b);
        }
        ret.put("blocks", blocks);
        ret.put("blockCount", result.getTextBlocks().size());
        return ret;
    }
}
