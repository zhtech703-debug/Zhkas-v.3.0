import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  grayscalePgm,
  isUsableTrainedData,
  ocrAssetError,
  ocrFailureMessage,
  ocrImageError,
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

test("recognize() receives the PGM buffer and never the raw file", () => {
  const src = readFileSync("src/lib/receiptOcr.js", "utf8");
  assert.match(src, /worker\.recognize\(pgm\)/);
  assert.match(src, /grayscalePgm\(\{ data, width: w, height: h \}\)/);
  assert.doesNotMatch(src, /canvas\.toBlob/);
  assert.doesNotMatch(src, /return file;/);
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
