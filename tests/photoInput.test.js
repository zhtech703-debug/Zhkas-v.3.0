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

// Jalur lama plugin kamera yang terbukti jalan di perangkat: launcher
// didaftarkan pada activity saat dipanggil dan hasilnya diterima langsung,
// bukan lewat dialog native (dialog dari thread latar plugin tidak pernah
// tampil) atau registry savedCall/@ActivityCallback Capacitor.
test("native picker mirrors the proven legacy launch mechanism", () => {
  const java = readFileSync(
    "plugins/receipt-picker/android/src/main/java/com/zhkas/receiptpicker/ReceiptPickerPlugin.java",
    "utf8",
  );
  assert.match(java, /registerForActivityResult\(/);
  assert.match(java, /launcher\.unregister\(\)/);
  assert.match(java, /takePendingCall\(\)/);
  assert.match(java, /runOnUiThread/);
  assert.doesNotMatch(java, /AlertDialog/);
  assert.doesNotMatch(java, /import com\.getcapacitor\.annotation\.ActivityCallback/);
  assert.doesNotMatch(java, /startActivityForResult/);
});

test("photo source choice happens in the sheet, with a watchdog fallback", () => {
  const sheet = readFileSync("src/components/AddTransactionSheet.jsx", "utf8");
  assert.match(sheet, /Pilih dari galeri/);
  assert.match(sheet, /Ambil foto/);
  assert.match(sheet, /handlePickSource\("gallery"\)/);
  assert.match(sheet, /Membuka galeri\.\.\./);
  assert.match(sheet, /PICKER_TIMEOUT/);
  assert.ok(sheet.includes("fileRef.current?.click()"));
});

test("the JS side calls the local ReceiptPicker plugin with a timeout", () => {
  const src = readFileSync("src/lib/photoInput.js", "utf8");
  assert.match(src, /registerPlugin\("ReceiptPicker"\)/);
  assert.match(src, /source === "camera" \? "camera" : "gallery"/);
  assert.match(src, /PICK_TIMEOUT_MS/);
  assert.doesNotMatch(src, /@capacitor\/camera/);
});
