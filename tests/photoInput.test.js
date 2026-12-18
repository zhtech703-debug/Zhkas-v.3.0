import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isPickerCancel } from "../src/lib/photoInput.js";

test("picker cancellation is recognized by code and by message", () => {
  assert.equal(isPickerCancel({ code: "CANCELLED" }), true);
  assert.equal(isPickerCancel(new Error("cancelled")), true);
  assert.equal(isPickerCancel(new Error("Foto tidak bisa dibaca")), false);
  assert.equal(isPickerCancel(null), false);
});

// Jalur resmi Capacitor: callback beranotasi @ActivityCallback dengan
// signature (PluginCall, ActivityResult), diluncurkan lewat
// startActivityForResult(call, intent, "handlePickerResult").
// Root cause yang dibuktikan dari source Bridge.java Capacitor 8:
// jalur legacy requestCode hanya diteruskan bila requestCode terdaftar di
// @CapacitorPlugin(requestCodes=...); tanpa itu hasil pemilih dibuang dan
// handleOnActivityResult tidak pernah dipanggil. Launcher manual yang
// didaftarkan di load() juga tidak terbukti mengantarkan hasil.
test("the picker uses the official ActivityCallback result path", () => {
  const java = readFileSync(
    "plugins/receipt-picker/android/src/main/java/com/zhkas/receiptpicker/ReceiptPickerPlugin.java",
    "utf8",
  );
  assert.match(java, /import com\.getcapacitor\.annotation\.ActivityCallback/);
  assert.match(java, /@ActivityCallback\s+private void handlePickerResult\(PluginCall call, ActivityResult result\)/);
  assert.match(java, /startActivityForResult\(call, intent, "handlePickerResult"\)/);
  assert.match(java, /pendingSource/);
  assert.match(java, /runOnUiThread/);
  assert.match(java, /notifyListeners\("pickStage"/);
  assert.doesNotMatch(java, /\bAlertDialog\b/);
  assert.doesNotMatch(java, /protected void handleOnActivityResult/);
  assert.doesNotMatch(java, /REQ_GALLERY|REQ_CAMERA/);
  // Foto HEIC kamera Samsung gagal di BitmapFactory (bounds kosong,
  // decode null — terbukti di logcat perangkat: "Format foto tidak
  // didukung"). ImageDecoder adalah fallback resmi Android 9+ untuk
  // HEIC/AVIF; ia menerapkan EXIF sendiri, jadi hasil decode-nya harus
  // menandai exifApplied agar tidak diputar dua kali.
  assert.match(java, /decodeWithImageDecoder/);
  assert.match(java, /ImageDecoder\.decodeBitmap/);
  assert.match(java, /setTargetSampleSize/);
  assert.match(java, /Bitmap\.Config\.HARDWARE/);
  assert.match(java, /copy\(Bitmap\.Config\.ARGB_8888/);
  assert.match(java, /exifApplied/);
});

test("photo source choice happens in the sheet, with stage feedback and a watchdog fallback", () => {
  const sheet = readFileSync("src/components/AddTransactionSheet.jsx", "utf8");
  assert.match(sheet, /Pilih dari galeri/);
  assert.match(sheet, /Ambil foto/);
  assert.match(sheet, /handlePickSource\("gallery"\)/);
  assert.match(sheet, /Menghubungi pemilih foto\.\.\./);
  assert.match(sheet, /Pemilih foto dibuka, pilih foto struk\.\.\./);
  assert.match(sheet, /PICKER_TIMEOUT/);
  assert.match(sheet, /gagal disiapkan/);
  assert.ok(sheet.includes("fileRef.current?.click()"));
});

test("the JS side calls the local ReceiptPicker plugin with a timeout and stage events", () => {
  const src = readFileSync("src/lib/photoInput.js", "utf8");
  assert.match(src, /registerPlugin\("ReceiptPicker"\)/);
  // Proxy Capacitor tidak boleh di-return telanjang dari async function:
  // Promise adoption memanggil proxy.then() -> "ReceiptPicker.then() is
  // not implemented on android" dan pick() tidak pernah sampai ke native
  // (terbukti di logcat perangkat). Proxy harus dibungkus objek polos.
  assert.match(src, /return \{ plugin: registerPlugin\("ReceiptPicker"\) \}/);
  assert.doesNotMatch(src, /return registerPlugin\("ReceiptPicker"\)/);
  assert.match(src, /const \{ plugin: picker \} = await loadReceiptPicker\(\)/);
  assert.match(src, /source === "camera" \? "camera" : "gallery"/);
  assert.match(src, /addListener\?\.\("pickStage"/);
  assert.match(src, /stageHandler\?\.\("calling_native"\)/);
  assert.match(src, /PICK_TIMEOUT_MS/);
  assert.doesNotMatch(src, /@capacitor\/camera/);
});

test("the watchdog is cancelled by stage events for every pick, not just the first", () => {
  const src = readFileSync("src/lib/photoInput.js", "utf8");
  // Listener pickStage hanya didaftarkan sekali. Jika listener menutup variabel
  // `timer` milik panggilan pertama, panggilan kedua tidak pernah mematikan
  // timeout-nya: 20 dtk kemudian fallback <input type=file> dipicu padahal
  // galeri masih terbuka, dan hasil foto dari native dibuang (scan kosong).
  assert.match(src, /let clearActiveTimeout = null;/);
  assert.match(src, /clearActiveTimeout = cancelTimeout;/);
  assert.match(src, /clearActiveTimeout\?\.\(\);/);
  assert.doesNotMatch(src, /clearTimeout\(timer\);\s*\n\s*\}\s*\n\s*\}\);/);
});
