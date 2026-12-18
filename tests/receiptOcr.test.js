import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  bytesFromDataUrl,
  detectImageFormat,
  detectReceiptCrop,
  grayscalePgm,
  isUsableTrainedData,
  ocrAssetError,
  ocrEmptyImageError,
  ocrFailureMessage,
  ocrImageError,
  ocrUnreadableImageError,
  parseReceiptText,
  trainedDataCacheKey,
} from "../src/lib/receiptOcr.js";

// tesseract.js menyimpan bahasa di IndexedDB dengan kunci `${cachePath}/<lang>.traineddata`
// dan cachePath default-nya ".", jadi kunci yang harus kita isi adalah "./<lang>.traineddata".
test("OCR cache key matches the tesseract.js cache path", () => {
  assert.equal(trainedDataCacheKey("ind"), "./ind.traineddata");
  assert.equal(trainedDataCacheKey("eng"), "./eng.traineddata");
});

test("shipped traineddata passes validation", () => {
  for (const lang of ["ind", "eng"]) {
    const bytes = new Uint8Array(
      readFileSync(`public/tesseract/lang-data/${lang}.traineddata`),
    );
    assert.ok(isUsableTrainedData(bytes), `${lang}.traineddata must be usable`);
  }
});

test("empty, truncated, and gzipped traineddata is rejected", () => {
  assert.equal(isUsableTrainedData(null), false);
  assert.equal(isUsableTrainedData(new Uint8Array(0)), false);
  assert.equal(isUsableTrainedData(new Uint8Array(1024)), false);

  const gzipped = new Uint8Array(200 * 1024);
  gzipped[0] = 31;
  gzipped[1] = 139;
  assert.equal(isUsableTrainedData(gzipped), false);
});

test("asset error names the file, the cause, and the remedy", () => {
  const message = ocrAssetError("ind", "HTTP 404");
  assert.match(message, /ind\.traineddata/);
  assert.match(message, /HTTP 404/);
  assert.match(message, /Pasang ulang APK/);
});

test("network failure keeps the real cause instead of a generic hint", () => {
  const raw = new Error(
    "Network error while fetching https://localhost/tesseract/lang-data/ind.traineddata. Response code: 404",
  );
  const message = ocrFailureMessage(raw, "ind+eng");
  assert.match(message, /ind\.traineddata/);
  assert.match(message, /Response code: 404/);
  assert.match(message, /Pasang ulang APK/);
});

test("non-network failures pass through unchanged", () => {
  assert.equal(
    ocrFailureMessage(new Error("OCR lama menyiapkan engine. Coba ulang.")),
    "OCR lama menyiapkan engine. Coba ulang.",
  );
  assert.equal(ocrFailureMessage("boom"), "boom");
  assert.equal(ocrFailureMessage(null), "Gagal membaca struk.");
});

// createWorker() menelan rejection inisialisasi (`.catch(() => {})`), jadi
// kegagalan ambil .traineddata hanya tampak sebagai timeout. Dua hal ini yang
// mencegahnya: worker dibuat same-origin (bukan blob) dan error-nya ditangkap.
test("worker is created same-origin with init errors surfaced", () => {
  const src = readFileSync("src/lib/receiptOcr.js", "utf8");
  assert.match(src, /workerBlobURL:\s*false/);
  assert.doesNotMatch(src, /workerBlobURL:\s*true/);
  assert.match(src, /errorHandler/);
  assert.match(src, /Promise\.race\(\[created,\s*initFailure\]\)/);
});

test("language data is validated and cached before the worker starts", () => {
  const src = readFileSync("src/lib/receiptOcr.js", "utf8");
  const preload = src.indexOf("for (const code of OCR_LANGS)");
  const create = src.indexOf("const created = createWorker(");
  assert.ok(preload > 0, "preload loop exists");
  assert.ok(create > preload, "preload runs before createWorker");
  assert.match(src, /cacheTrainedData\(lang,\s*bytes\)/);
});

// Decoder WASM (libjpeg/libpng) memakai longjmp yang tidak didukung build
// tesseract-core, sehingga gambar yang gagal di-decode berujung
// `RuntimeError: Aborted(-1)`. Dengan PGM, Leptonica membaca piksel langsung.
test("pixels are sent as grayscale PGM, not a JPEG to decode inside wasm", () => {
  const data = new Uint8ClampedArray([
    255, 255, 255, 255,
    0, 0, 0, 255,
    128, 128, 128, 255,
  ]);
  const pgm = grayscalePgm({ data, width: 3, height: 1 });
  const header = "P5\n3 1\n255\n";

  assert.equal(pgm.length, header.length + 3);
  assert.equal(String.fromCharCode(...pgm.slice(0, header.length)), header);
  assert.deepEqual([...pgm.slice(header.length)], [255, 0, 128]);
});

test("recognize() gets a PGM buffer from decoded pixels", () => {
  const src = readFileSync("src/lib/receiptOcr.js", "utf8");
  assert.match(src, /worker\.recognize\(payload\)/);
  assert.match(src, /grayscalePgm\(\{ data, width: outWidth, height: outHeight \}\)/);
  assert.doesNotMatch(src, /canvas\.toBlob/);
  assert.doesNotMatch(src, /return file;/);
});

// WebView Android bisa memberi File dengan nama/tipe/ukuran benar tetapi isi
// tak terbaca. Jalur native mengirim base64 lewat bridge, jadi ada dua bentuk
// input yang harus diterima, dan isi kosong tidak boleh diteruskan ke OCR.
test("receipt input accepts gallery files and native base64 data URLs", () => {
  const src = readFileSync("src/lib/receiptOcr.js", "utf8");
  assert.match(src, /source\.startsWith\('data:'\)/);
  assert.match(src, /bytesFromDataUrl\(source\)/);
  assert.match(src, /await source\.arrayBuffer\(\)/);
  assert.match(src, /throw (unreadableImageError|emptyImageError)\(/);
});

test("image format is read from magic bytes, not the reported MIME type", () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const webp = new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50,
  ]);
  const heic = new Uint8Array([
    0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63,
  ]);

  assert.equal(detectImageFormat(jpeg), "jpeg");
  assert.equal(detectImageFormat(png), "png");
  assert.equal(detectImageFormat(webp), "webp");
  assert.equal(detectImageFormat(heic), "heic");
  assert.equal(detectImageFormat(new Uint8Array([1, 2, 3])), "unknown");
  assert.equal(detectImageFormat(null), "unknown");
});

test("base64 data URLs round-trip back to the same bytes", () => {
  const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0x00, 0x10, 0x20, 0x30, 0x40]);
  const dataUrl = `data:image/jpeg;base64,${Buffer.from(bytes).toString("base64")}`;
  assert.deepEqual([...bytesFromDataUrl(dataUrl)], [...bytes]);
  assert.equal(bytesFromDataUrl("data:image/jpeg;base64,").length, 0);
});

test("unreadable gallery photos name the device and offer the camera path", () => {
  const message = ocrUnreadableImageError("NotReadableError: 0 dari 87323 byte terbaca");
  assert.match(message, /galeri HP ini/);
  assert.match(message, /Ambil foto/);
  assert.match(message, /NotReadableError/);
});

test("empty photo files get their own explanation", () => {
  const message = ocrEmptyImageError();
  assert.match(message, /0 byte/);
  assert.match(message, /Pilih foto lain/);
});

// Struk transfer BSI menulis label dan nama penerima di satu baris tanpa titik
// dua. Sebelumnya baris judul "Transaksi Berhasil" ikut terpilih sebagai nama.
test("transfer receipts use the recipient name, not the page header", () => {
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
  assert.equal(parsed.name, "Khalil Finanda");
  assert.equal(parsed.amount, 100000);
  assert.equal(parsed.date.getFullYear(), 2026);
  assert.equal(parsed.date.getMonth(), 11);
  assert.equal(parsed.date.getDate(), 14);
});

test("SPBU receipts use TOTAL, not the price per liter", () => {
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
  assert.equal(parsed.amount, 100000);
  assert.equal(parsed.name, "");
  assert.equal(parsed.date.getFullYear(), 2026);
  assert.equal(parsed.date.getMonth(), 11);
  assert.equal(parsed.date.getDate(), 15);
});

test("online shopping receipts use Total Bayar/Harga and US-style dates", () => {
  const text = [
    "Tokopedia",
    "Des 15, 2026 09:14",
    "Total Harga Rp157.500",
    "Ongkir Rp10.000",
    "Total Bayar Rp167.500",
  ].join("\n");

  const parsed = parseReceiptText(text);
  assert.equal(parsed.amount, 167500);
  assert.equal(parsed.name, "");
  assert.equal(parsed.date.getFullYear(), 2026);
  assert.equal(parsed.date.getMonth(), 11);
  assert.equal(parsed.date.getDate(), 15);
});

test("store receipts prefer TOTAL over TUNAI and KEMBALI", () => {
  const text = [
    "TOKO MAKMUR",
    "15/12/2026",
    "TOTAL Rp55.000",
    "TUNAI Rp100.000",
    "KEMBALI Rp45.000",
  ].join("\n");

  const parsed = parseReceiptText(text);
  assert.equal(parsed.amount, 55000);
  // Baris "TOKO MAKMUR" dibaca sebagai label toko + nama "MAKMUR".
  assert.equal(parsed.name, "MAKMUR");
});

// Foto struk fisik di atas meja: struk hanya sebagian frame. Area kertas
// (terang di atas latar gelap) harus terdeteksi untuk di-crop, supaya
// teks struk tidak tenggelam oleh latar bertekstur saat OCR.
test("receipt crop detects the paper region and ignores full-frame images", () => {
  const width = 100;
  const height = 100;
  const grays = new Uint8Array(width * height).fill(60);
  for (let y = 20; y < 80; y += 1) {
    for (let x = 30; x < 70; x += 1) grays[y * width + x] = 230;
  }
  const crop = detectReceiptCrop(grays, width, height);
  assert.ok(crop, "paper region should be detected");
  assert.ok(crop.x0 > 0.2 && crop.x0 < 0.35, `x0=${crop.x0}`);
  assert.ok(crop.x1 > 0.65 && crop.x1 < 0.8, `x1=${crop.x1}`);
  assert.ok(crop.y0 > 0.1 && crop.y0 < 0.3, `y0=${crop.y0}`);
  assert.ok(crop.y1 > 0.7 && crop.y1 < 0.95, `y1=${crop.y1}`);

  const fullWhite = new Uint8Array(width * height).fill(240);
  assert.equal(detectReceiptCrop(fullWhite, width, height), null);
  const fullDark = new Uint8Array(width * height).fill(30);
  assert.equal(detectReceiptCrop(fullDark, width, height), null);
});

// Struk toko dari foto pengguna (dipotong di bagian atas, jadi nama toko
// tidak ada di frame): nominal dari baris Kredit, tanggal dari baris No.,
// nama dari baris item — bukan "Pel." (pembeli) atau baris Sales.
test("physical store receipt uses Kredit amount, printed date, and item name", () => {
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
  assert.equal(parsed.amount, 240000);
  assert.equal(parsed.date.getFullYear(), 2026);
  assert.equal(parsed.date.getMonth(), 8);
  assert.equal(parsed.date.getDate(), 10);
  assert.match(parsed.name, /BATERAI RAKKIPANDA/);
});

// Teks persis dari ML Kit di HP (baris terpisah, bukan digabung seperti test
// di atas). Baris "1,00 PCS *" bukan nama toko; nama harus jatuh ke baris
// produk, bukan ke satuan/jumlah.
test("split-line store receipts skip quantity lines when naming the merchant", () => {
  const text = [
    "No. : 1507507/KSR/UTM/0926",
    "Kasir: LIDYA",
    "Pel. : SHOPEE ( RAKKIPANDA )",
    "Sales: ONLINE",
    "1,00 PCS *",
    "BRPBM4Y - BATERAI RAKKIPANDA BM4Y POCOPH",
    "BARIS=1",
    "Kredit",
    "Kenbali",
    "240.000,00-",
    "QTY=1,00",
    "260909KP8G90CY",
    "10-09-2026",
    "12:22:28",
    "240.000,00",
    "1240.000,00",
    "240.000,00",
    "0,00",
    "Barang yang telah dibeli tidak dapat",
    "dikenbalikan kecuali ada perjanjian",
  ].join("\n");

  const parsed = parseReceiptText(text);
  assert.equal(parsed.amount, 240000);
  assert.match(parsed.name, /BATERAI RAKKIPANDA/);
  assert.equal(parsed.transactionDate, "2026-09-10");
  assert.equal(parsed.transactionTime, "12:22");
  assert.equal(parsed.paymentMethod, "Kredit");
});

// Teks nyata ML Kit dari foto struk (beberapa baris nominal terbaca beda
// satu digit, mis. 240.003 di salah satu baris) dan nama item diawali kode.
test("repeat OCR totals with a misread digit pick the repeated amount and strip item code", () => {
  const text = [
    "No. : 1507507/KSR/UTH/0926",
    "Kasir: LIDYA",
    "Pel. : SHOPEE ( RAKKIPANDA )",
    "Sales: ONLINE",
    "BRPBi4Y - BATERAI RAKKIPANDA BH4Y FOCOPH.",
    "1,00 PCS *",
    "BARIS=1:",
    "Kredit",
    "Kembali",
    "240.000,00=",
    "QTY=1,00",
    "260909K9869QCY",
    "10-09-2026",
    "12:22:2B",
    "240.000,00",
    "240.000, 00",
    "240.003, 00",
    "0,00",
    "Barang yang telah dibeli tidak dapat",
    "dikembalikan kecuali ada perjanjian",
  ].join("\n");

  const parsed = parseReceiptText(text);
  assert.equal(parsed.amount, 240000);
  assert.equal(parsed.name, "BATERAI RAKKIPANDA BH4Y FOCOPH.");
  assert.equal(parsed.transactionDate, "2026-09-10");
  assert.equal(parsed.paymentMethod, "Kredit");
});

test("minimarket receipts name the merchant, not the buyer or cashier", () => {
  const text = [
    "INDOMARET",
    "Jl. Merdeka Raya No. 10",
    "Kasir: BUDI",
    "Member: ANDI",
    "AQUA 600ML 5.000",
    "TOTAL Rp55.000",
    "TUNAI Rp100.000",
    "KEMBALI Rp45.000",
  ].join("\n");

  const parsed = parseReceiptText(text);
  assert.equal(parsed.name, "INDOMARET");
  assert.equal(parsed.amount, 55000);
});

test("dark screenshots are inverted before OCR", () => {
  // Latar gelap dengan teks putih di tengah (gaya aplikasi bank/belanja).
  const grays = [0, 0, 0, 0, 255, 0, 0, 0, 0];
  const data = new Uint8ClampedArray(grays.length * 4);
  grays.forEach((gray, index) => {
    data[index * 4] = gray;
    data[index * 4 + 1] = gray;
    data[index * 4 + 2] = gray;
    data[index * 4 + 3] = 255;
  });

  const pgm = grayscalePgm({ data, width: 3, height: 3 });
  const header = "P5\n3 3\n255\n";
  const body = [...pgm.slice(header.length)];
  assert.equal(body[4], 0, "teks terang menjadi gelap");
  assert.equal(body[0], 255, "latar gelap menjadi terang");
});

test("faded thermal receipts get their contrast stretched", () => {
  const width = 10;
  const height = 10;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    const gray = i < 10 ? 120 : 200;
    data[i * 4] = gray;
    data[i * 4 + 1] = gray;
    data[i * 4 + 2] = gray;
    data[i * 4 + 3] = 255;
  }

  const pgm = grayscalePgm({ data, width, height });
  const header = `P5\n${width} ${height}\n255\n`;
  const body = pgm.slice(header.length);
  assert.equal(body[0], 0);
  assert.equal(body[width * height - 1], 255);
});

test("scan retries rotated upright when the first read finds nothing", () => {
  const src = readFileSync("src/lib/receiptOcr.js", "utf8");
  assert.match(src, /imageOrientation: 'from-image'/);
  assert.match(src, /rotate: 180/);
  assert.match(src, /rotate: 90/);
  assert.match(src, /imageToPgm\(decoded, plan\.maxDim, plan\.rotate/);
  // Nama dari rotasi yang salah bisa berupa kata sampah; lanjutkan rotasi
  // selama nominal belum ditemukan.
  assert.match(src, /if \(!parsed\.amount\) \{/);
});

test("wasm aborts get a memory hint plus the original cause", () => {
  const raw = new Error("RuntimeError: Aborted(-1). Build with -sASSERTIONS for more info.");
  const reading = ocrFailureMessage(raw, "ind+eng", "read");
  assert.match(reading, /foto terlalu besar\/berat/);
  assert.match(reading, /Aborted\(-1\)/);

  const starting = ocrFailureMessage(raw, "ind+eng", "init");
  assert.match(starting, /gagal disiapkan di HP ini/);
  assert.match(starting, /Aborted\(-1\)/);
});

test("unreadable photos fail fast with a save-as-JPG hint", () => {
  const message = ocrImageError("format tidak dikenali");
  assert.match(message, /Simpan ulang sebagai JPG\/PNG/);
});
