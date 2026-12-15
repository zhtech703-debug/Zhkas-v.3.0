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

// Launcher didaftarkan sekali saat plugin load (activity masih CREATED)
// lewat jalur resmi Capacitor. Mendaftarkan launcher baru pada activity
// yang sudah RESUMED tidak membuka pemilih apa pun di perangkat pengguna
// dan membuat panggilan menggantung tanpa error. Dialog native dari thread
// latar plugin juga terbukti tidak pernah tampil.
test("the picker launcher is registered at load time via the bridge", () => {
  const java = readFileSync(
    "plugins/receipt-picker/android/src/main/java/com/zhkas/receiptpicker/ReceiptPickerPlugin.java",
    "utf8",
  );
  assert.match(java, /public void load\(\)/);
  assert.match(java, /getBridge\(\)\.registerForActivityResult\(/);
  assert.match(java, /pendingSource/);
  assert.match(java, /runOnUiThread/);
  assert.match(java, /notifyListeners\("pickStage"/);
  assert.doesNotMatch(java, /\bAlertDialog\b/);
  assert.doesNotMatch(java, /import com\.getcapacitor\.annotation\.ActivityCallback/);
  assert.doesNotMatch(java, /startActivityForResult/);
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
  assert.match(src, /source === "camera" \? "camera" : "gallery"/);
  assert.match(src, /addListener\?\.\("pickStage"/);
  assert.match(src, /stageHandler\?\.\("calling_native"\)/);
  assert.match(src, /PICK_TIMEOUT_MS/);
  assert.doesNotMatch(src, /@capacitor\/camera/);
});
