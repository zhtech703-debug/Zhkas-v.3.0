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

// Capacitor menjalankan @PluginMethod di thread latar "CapacitorPlugins".
// AlertDialog.show() dari thread itu tidak pernah muncul di layar dan tidak
// melempar error, jadi panggilan menggantung: tidak ada dialog, tidak ada
// pesan. Dialog pilihan wajib dibuat di UI thread.
test("the native prompt dialog is shown on the UI thread", () => {
  const java = readFileSync(
    "plugins/receipt-picker/android/src/main/java/com/zhkas/receiptpicker/ReceiptPickerPlugin.java",
    "utf8",
  );
  assert.match(java, /Looper\.myLooper\(\) == Looper\.getMainLooper\(\)/);
  assert.match(java, /activity\.runOnUiThread\(showDialog\)/);
  assert.match(java, /androidx\.appcompat\.app\.AlertDialog/);
});

test("scan button gives immediate feedback and falls back to the file input", () => {
  const sheet = readFileSync("src/components/AddTransactionSheet.jsx", "utf8");
  assert.match(sheet, /Membuka pilihan foto\.\.\./);
  assert.match(sheet, /not implemented\|unable to find plugin\|No method found/);
  assert.ok(sheet.includes("fileRef.current?.click()"));
});

test("the JS side calls the local ReceiptPicker plugin, not the camera plugin", () => {
  const src = readFileSync("src/lib/photoInput.js", "utf8");
  assert.match(src, /registerPlugin\("ReceiptPicker"\)/);
  assert.match(src, /source: "prompt"/);
  assert.doesNotMatch(src, /@capacitor\/camera/);
});
