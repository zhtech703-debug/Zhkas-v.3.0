import test from "node:test";
import assert from "node:assert/strict";
import { parseReceiptText } from "../src/lib/receiptOcr.js";

// Port struktur dari receipt_scanner.py (ReceiptData):
// receipt_type/category/merchant/date/time/subtotal/tax/discount/admin_fee/
// total/payment_method/reference_number/items/metadata, dengan categoryKey
// dipetakan ke kunci kategori aplikasi (src/data.js categoryMeta).

test("physical store receipt: type, category, payment, date, item name", () => {
  const text = [
    "No. : 1507507/KSR/UTM/0926 10-09-2026",
    "Kasir: LIDYA 12:22:28",
    "Pel. : SHOPEE ( RAKKIPANDA )",
    "Sales: ONLINE",
    "BRPBM4Y - BATERAI RAKKIPANDA BM4Y POCOPH",
    "1,00 PCS x 240.000,00= 240.000,00",
    "BARIS=1 QTY=1,00 240.000,00",
    "Kredit = 240.000,00",
    "Kembali = 0,00",
    "260909K98G9QCY",
    "Barang yang telah dibeli tidak dapat dikembalikan kecuali ada perjanjian",
  ].join("\n");

  const parsed = parseReceiptText(text);
  assert.equal(parsed.receiptType, "supermarket");
  assert.equal(parsed.categoryKey, "belanja");
  assert.equal(parsed.paymentMethod, "Kredit");
  assert.equal(parsed.totalAmount, 240000);
  assert.equal(parsed.amount, 240000);
  assert.equal(parsed.transactionDate, "2026-09-10");
  assert.equal(parsed.transactionTime, "12:22");
  assert.match(parsed.merchantName, /BATERAI RAKKIPANDA/);
  assert.equal(parsed.items.length, 1);
  assert.match(parsed.items[0].name, /BATERAI RAKKIPANDA/);
  assert.equal(parsed.items[0].qty, 1);
  assert.equal(parsed.items[0].totalPrice, 240000);
});

test("BSI transfer: bank type, recipient as merchant, transfer item", () => {
  const text = [
    "B by BSI",
    "Transaksi Berhasil",
    "14 Des 2026 « 16:29:26",
    "Nominal Transfer Rp 100.000",
    "Nama Penerima Khalil Finanda",
    "Bank Syariah Indonesia (BSI) » 8669215620",
    ": Zulherman",
    "Rekening Sumber Bank Syariah Indonesia",
  ].join("\n");

  const parsed = parseReceiptText(text);
  assert.equal(parsed.receiptType, "bank");
  assert.equal(parsed.categoryKey, "lainnya");
  assert.equal(parsed.merchantName, "Khalil Finanda");
  assert.equal(parsed.paymentMethod, "Transfer");
  assert.equal(parsed.totalAmount, 100000);
  assert.equal(parsed.transactionTime, "16:29");
  assert.equal(parsed.items[0].name, "Transfer");
  assert.equal(parsed.metadata.transactionKind, "Transfer");
});

test("ATM withdrawal: admin fee and reference number are extracted", () => {
  const text = [
    "BANK BCA",
    "TARIK TUNAI",
    "NO REF : 1234567890",
    "TANGGAL 15/12/2026 08:52",
    "NOMINAL RP500.000",
    "BIAYA ADMIN RP6.500",
  ].join("\n");

  const parsed = parseReceiptText(text);
  assert.equal(parsed.receiptType, "bank");
  assert.equal(parsed.adminFee, 6500);
  assert.equal(parsed.referenceNumber, "1234567890");
  assert.equal(parsed.items[0].name, "Tarik Tunai");
});

test("SPBU receipt: fuel metadata and BBM item", () => {
  const text = [
    "SPBU 34.123.45",
    "PERTAMINA RETAIL",
    "15/12/2026 08:52:10",
    "NOZZLE 1 PETUGAS BUDI",
    "PRODUK PERTALITE",
    "HARGA/LITER RP13.500",
    "VOLUME 7.407 LITER",
    "TOTAL RP100.000",
  ].join("\n");

  const parsed = parseReceiptText(text);
  assert.equal(parsed.receiptType, "spbu");
  assert.equal(parsed.categoryKey, "transport");
  assert.equal(parsed.metadata.fuelType, "Pertalite");
  assert.equal(parsed.metadata.liters, 7.407);
  assert.equal(parsed.metadata.pricePerLiter, 13500);
  assert.match(parsed.items[0].name, /BBM Pertalite/);
  assert.equal(parsed.items[0].totalPrice, 100000);
});

test("restaurant receipt: tax, subtotal, items, makan category", () => {
  const text = [
    "RESTO SEDERHANA",
    "Jl. Sudirman No. 8",
    "Nasi Goreng Spesial 1x 35.000 35.000",
    "Es Teh Manis 2x 5.000 10.000",
    "Subtotal 45.000",
    "PPN 10% 4.500",
    "TOTAL Rp49.500",
    "Tunai Rp50.000",
    "Kembali Rp500",
  ].join("\n");

  const parsed = parseReceiptText(text);
  assert.equal(parsed.receiptType, "restoran");
  assert.equal(parsed.categoryKey, "makan");
  assert.equal(parsed.subtotal, 45000);
  assert.equal(parsed.tax, 4500);
  assert.equal(parsed.totalAmount, 49500);
  assert.equal(parsed.paymentMethod, "Tunai");
  assert.equal(parsed.items.length, 2);
  assert.equal(parsed.items[1].name, "Es Teh Manis");
  assert.equal(parsed.items[1].qty, 2);
});

test("minimarket receipt: merchant name, discount, simple item lines", () => {
  const text = [
    "INDOMARET",
    "Jl. Merdeka Raya No. 10",
    "Kasir: BUDI",
    "Member: ANDI",
    "AQUA 600ML 5.000",
    "SUBTOTAL Rp50.000",
    "DISKON RP5.000",
    "TOTAL Rp45.000",
    "TUNAI Rp50.000",
    "KEMBALI Rp5.000",
  ].join("\n");

  const parsed = parseReceiptText(text);
  assert.equal(parsed.receiptType, "supermarket");
  assert.equal(parsed.categoryKey, "belanja");
  assert.equal(parsed.merchantName, "INDOMARET");
  assert.equal(parsed.subtotal, 50000);
  assert.equal(parsed.discount, 5000);
  assert.equal(parsed.totalAmount, 45000);
  assert.equal(parsed.paymentMethod, "Tunai");
  assert.equal(parsed.items.length, 1);
  assert.equal(parsed.items[0].name, "AQUA 600ML");
});

// Teks mentah persis dari logcat perangkat (scan galeri 15:05) setelah
// crop: ada fragmen sampah di tepi kiri ("Wa A", "Nr 1 3 LIAN 122229",
// baris coretan dari separator putus-putus). Parser harus tetap memilih
// baris item asli dan mengabaikan fragmen pendek/acak.
test("noisy OCR text with edge fragments still yields the real item", () => {
  const text = [
    ",",
    "0",
    "AN",
    "Wa A",
    "SR No. : 1507507/KSR/UTH/0926 10-09-2026",
    "Nr 1 3 LIAN 122229",
    "PR Kasir: LIOYA 12:22:28",
    "RAN 18 » AO Lp EEL A pa KANG 3",
    "SAW Pel. : SHOPEE ( RAKKIFANDA )",
    "SSE Sales: ONLINE",
    "KET Sa — sae sa sean ae out ma ae aa Gan Ge Gm G4 ama3 Sara Goat P3 Ga Pee OI0 Goo Sa SGG",
    "Sl ERFBiHAY - BATERAI RAKKIPANDA BM4Y .FOCOPH",
    "1 nn ne Ana AOD AN ~ mr",
    "’ 1,00 FCS x  240.000,00= 240.000, 00",
    ": Sea ana ema ena onar",
    "BARIS=1 ATY=1,00 240.000,00",
    "Kredit = 240,000,00",
    "Pi BARA SE CERT",
    "Kembali 7 0,00",
    "260907K28G620EY",
    "Barang yang telah dibeli tidak dapat",
    "dikembalikan kecuali ada perjanjian...",
  ].join("\n");

  const parsed = parseReceiptText(text);
  assert.equal(parsed.amount, 240000);
  assert.equal(parsed.transactionDate, "2026-09-10");
  assert.equal(parsed.paymentMethod, "Kredit");
  assert.match(parsed.merchantName, /BATERAI RAKKIPANDA/);
  assert.equal(parsed.items.length, 1);
  assert.match(parsed.items[0].name, /BATERAI RAKKIPANDA/);
  assert.equal(parsed.items[0].qty, 1);
  assert.equal(parsed.items[0].totalPrice, 240000);
});

test("structured fields fall back safely on empty/garbage text", () => {
  const parsed = parseReceiptText("garbage @#$% 12345");
  assert.equal(parsed.receiptType, "lainnya");
  assert.equal(parsed.categoryKey, "lainnya");
  assert.equal(parsed.paymentMethod, "Lainnya");
  assert.equal(parsed.subtotal, null);
  assert.equal(parsed.tax, null);
  assert.equal(parsed.discount, null);
  assert.equal(parsed.adminFee, null);
  assert.equal(parsed.referenceNumber, null);
  assert.deepEqual(parsed.items, []);
});
