let workerPromise = null;
let workerLang = '';
let workerCore = '';
let preloadedRoot = '';

/** Tesseract.js memakai `./<lang>.traineddata` sebagai kunci cache IndexedDB. */
const OCR_CACHE_DB = 'keyval-store';
const OCR_CACHE_STORE = 'keyval';
const TRAINED_DATA_MIN_BYTES = 100 * 1024;
const OCR_LANGS = ['ind', 'eng'];
const OCR_CORE = 'tesseract-core-lstm.wasm.js';
const INIT_SLOW = 'OCR lama menyiapkan engine. Coba ulang.';
const READ_SLOW = 'OCR terlalu lama. Coba foto lebih jelas/terang.';
const MAX_IMAGE_DIM = 1800;
const RETRY_IMAGE_DIM = 1100;

export function trainedDataCacheKey(lang) {
  return `./${lang}.traineddata`;
}

/**
 * Data bahasa harus utuh dan tidak ter-gzip. Pengemasan APK otomatis meng-gunzip
 * `*.gz` lalu membuang sufiksnya, jadi file mentah adalah satu-satunya bentuk
 * yang berperilaku sama di web dan Android.
 */
export function isUsableTrainedData(bytes) {
  if (!bytes || typeof bytes.length !== 'number' || bytes.length < TRAINED_DATA_MIN_BYTES) {
    return false;
  }
  const gzipMagic =
    (bytes[0] === 31 && bytes[1] === 139) || (bytes[1] === 31 && bytes[0] === 139);
  return !gzipMagic;
}

/**
 * Piksel RGBA -> PGM grayscale (P5). Leptonica membaca PGM dengan parser
 * sederhana tanpa libjpeg/libpng, jadi foto tidak lagi melewati decoder WASM
 * yang memanggil longjmp dan berujung `RuntimeError: Aborted(-1)` di WebView
 * Android (biasanya karena gambar besar atau memori terbatas).
 */
export function grayscalePgm({ data, width, height }) {
  const header = `P5\n${width} ${height}\n255\n`;
  const out = new Uint8Array(header.length + width * height);
  for (let i = 0; i < header.length; i += 1) out[i] = header.charCodeAt(i);
  for (let source = 0, target = header.length; source < data.length; source += 4, target += 1) {
    const gray = data[source] * 0.299 + data[source + 1] * 0.587 + data[source + 2] * 0.114;
    // Sedikit kontras supaya teks tipis di struk tetap terbaca.
    const contrast = Math.min(255, Math.max(0, (gray - 128) * 1.2 + 128));
    out[target] = Math.round(contrast);
  }
  return out;
}

/** Pesan untuk aset yang tidak bisa dibaca: sebut berkas dan penyebabnya. */
export function ocrAssetError(lang, detail) {
  return `Aset OCR (${lang}.traineddata) bermasalah: ${detail}. Pasang ulang APK terbaru.`;
}

/** Foto yang tidak bisa dibuka di perangkat ini. */
export function ocrImageError(detail) {
  return `Foto tidak bisa dibuka (${detail}). Simpan ulang sebagai JPG/PNG lalu coba lagi.`;
}

/** Ubah kegagalan mentah jadi pesan yang bisa ditindaklanjuti pengguna. */
export function ocrFailureMessage(err, lang = 'ind+eng', stage = '') {
  const raw = String(err?.message ?? err ?? '').trim();
  if (/network error while fetching|failed to fetch|404/i.test(raw)) {
    return `Aset OCR (${lang}) tidak bisa dibuka aplikasi. ${raw}. Pasang ulang APK terbaru.`;
  }
  if (/Aborted|RuntimeError|out of memory|WebAssembly/i.test(raw)) {
    if (stage === 'init') {
      return `Engine OCR gagal disiapkan di HP ini (memori WebView terbatas). Tutup aplikasi lain lalu ulangi. (${raw})`;
    }
    return `Engine OCR berhenti saat membaca foto (foto terlalu besar/berat). Coba foto lebih kecil atau lebih terang. (${raw})`;
  }
  if (raw) return raw;
  return 'Gagal membaca struk.';
}

function assetError(lang, detail) {
  const error = new Error(ocrAssetError(lang, detail));
  error.code = 'OCR_ASSET';
  return error;
}

function imageError(detail) {
  const error = new Error(ocrImageError(detail));
  error.code = 'OCR_IMAGE';
  return error;
}

function assetRoot() {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
  return `${window.location.origin}${base}`;
}

/**
 * Titipkan data bahasa ke cache IndexedDB milik tesseract.js. Worker lalu
 * memakai cache ini dan tidak perlu fetch sendiri — jalur yang gagal di WebView
 * Android. Best effort: kalau IndexedDB ditolak, worker tetap fetch seperti biasa.
 */
function cacheTrainedData(lang, bytes) {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB tidak tersedia'));
      return;
    }
    const open = indexedDB.open(OCR_CACHE_DB);
    open.onupgradeneeded = () => {
      try {
        open.result.createObjectStore(OCR_CACHE_STORE);
      } catch {}
    };
    open.onerror = () => reject(open.error || new Error('IndexedDB gagal dibuka'));
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction(OCR_CACHE_STORE, 'readwrite');
        tx.objectStore(OCR_CACHE_STORE).put(bytes, trainedDataCacheKey(lang));
        tx.oncomplete = () => {
          db.close();
          resolve(true);
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error || new Error('Cache OCR gagal ditulis'));
        };
        tx.onabort = () => {
          db.close();
          reject(tx.error || new Error('Cache OCR dibatalkan'));
        };
      } catch (error) {
        db.close();
        reject(error);
      }
    };
  });
}

/**
 * Ambil dan validasi .traineddata dari aset aplikasi di thread utama, supaya
 * aset yang rusak/hilang muncul sebagai pesan jelas, bukan timeout panjang.
 */
async function loadTrainedData(lang, root, onProgress) {
  const url = `${root}tesseract/lang-data/${lang}.traineddata`;
  onProgress?.(`Memuat data bahasa ${lang}...`);
  let response;
  try {
    response = await fetch(url);
  } catch (error) {
    throw assetError(lang, `tidak bisa diunduh (${error?.message || error})`);
  }
  if (!response.ok) throw assetError(lang, `HTTP ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!isUsableTrainedData(bytes)) {
    throw assetError(lang, `isi file tidak valid (${bytes.length} byte)`);
  }
  await cacheTrainedData(lang, bytes).catch(() => {});
  return bytes.length;
}

function clearWorkerCache() {
  const pending = workerPromise;
  workerPromise = null;
  workerLang = '';
  workerCore = '';
  if (pending) {
    Promise.resolve(pending)
      .then((worker) => {
        try { worker?.terminate?.(); } catch {}
      })
      .catch(() => {});
  }
}

/**
 * Versi async dari `clearWorkerCache`: tunggu worker benar-benar berhenti
 * sebelum membuat worker baru, supaya dua mesin WASM tidak hidup bersamaan
 * di HP dengan memori sempit.
 */
async function disposeWorker() {
  const pending = workerPromise;
  workerPromise = null;
  workerLang = '';
  workerCore = '';
  if (!pending) return;
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(null), 1500);
  });
  try {
    const worker = await Promise.race([pending, timeout]);
    if (worker) {
      worker.terminate?.();
    } else {
      // Inisialisasi masih menggantung; bereskan begitu selesai agar tidak bocor.
      Promise.resolve(pending)
        .then((late) => late?.terminate?.())
        .catch(() => {});
    }
  } catch {
  } finally {
    clearTimeout(timer);
  }
}

async function getWorker(onProgress, lang = 'ind+eng') {
  if (workerPromise && workerLang === lang && workerCore === OCR_CORE) return workerPromise;
  if (workerPromise) clearWorkerCache();
  const root = assetRoot();
  workerPromise = (async () => {
    const { createWorker } = await import('tesseract.js');
    if (preloadedRoot !== root) {
      // Dimuat sekali per sesi; percobaan core berikutnya memakai cache.
      for (const code of OCR_LANGS) {
        await loadTrainedData(code, root, onProgress);
      }
      preloadedRoot = root;
    }
    onProgress?.(`Menyiapkan OCR (${lang})...`);
    let rejectInit;
    const initFailure = new Promise((_, reject) => {
      rejectInit = reject;
    });
    // Selalu ada handler, supaya kegagalan sesudah init tidak jadi unhandled.
    initFailure.catch(() => {});
    const created = createWorker(lang, 1, {
      workerPath: `${root}tesseract/worker.min.js`,
      corePath: `${root}tesseract/${OCR_CORE}`,
      // Uncompressed .traineddata: Android packaging auto-gunzips *.gz assets
      // (and strips the .gz suffix), which breaks OCR only in the APK. Raw files
      // work identically on web and Android.
      langPath: `${root}tesseract/lang-data`,
      gzip: false,
      // Worker langsung dari URL aplikasi, bukan blob. Di WebView Android worker
      // blob bisa berorigin opaque sehingga pengambilan aset aplikasi gagal.
      workerBlobURL: false,
      // createWorker membuang error inisialisasi (`.catch(() => {})`), jadi tanpa
      // hook ini kegagalan ambil .traineddata hanya terlihat sebagai timeout.
      errorHandler: (data) => {
        const detail = data?.message ?? data;
        rejectInit(new Error(String(detail || 'OCR gagal disiapkan')));
      },
      logger: (m) => {
        if (onProgress && m?.status) {
          const pct = typeof m.progress === 'number' ? Math.round(m.progress * 100) : null;
          onProgress(pct != null ? `${m.status} ${pct}%` : m.status);
        }
      },
    });
    created.catch(() => {});
    const worker = await Promise.race([created, initFailure]);
    workerLang = lang;
    workerCore = OCR_CORE;
    return worker;
  })().catch((err) => {
    workerPromise = null;
    workerLang = '';
    workerCore = '';
    throw err;
  });
  return workerPromise;
}

function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(label || 'OCR timeout')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Buka foto sekali, lalu pakai ulang untuk percobaan berikutnya. Kalau format
 * tidak dikenali perangkat, berhenti dengan pesan jelas — jangan pernah
 * melewatkan file mentah ke mesin OCR.
 */
async function decodeReceiptImage(file) {
  if (file && typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      if (bitmap.width > 0 && bitmap.height > 0) {
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          close: () => bitmap.close?.(),
        };
      }
      bitmap.close?.();
    } catch {}
  }

  let url = '';
  try {
    url = URL.createObjectURL(file);
    const image = await new Promise((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('gagal dimuat'));
      element.src = url;
    });
    if (!(image.naturalWidth > 0) || !(image.naturalHeight > 0)) {
      throw new Error('ukuran kosong');
    }
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      close: () => URL.revokeObjectURL(url),
    };
  } catch {
    if (url) URL.revokeObjectURL(url);
    throw imageError('format tidak dikenali');
  }
}

/** Gambar ulang foto ke ukuran kerja lalu ubah jadi PGM abu-abu. */
function imageToPgm(decoded, maxDim) {
  const { source, width, height } = decoded;
  const scale = Math.min(1, maxDim / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw imageError('kanvas tidak tersedia');
  ctx.drawImage(source, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  return grayscalePgm({ data, width: w, height: h });
}

export async function recognizeReceipt(file, onProgress) {
  onProgress?.('Menyiapkan gambar...');
  const decoded = await decodeReceiptImage(file);
  let lastErr;
  let lastStage = 'init';
  try {
    // Percobaan 1 pakai resolusi penuh. Kalau gagal saat membaca (bukan saat
    // menyiapkan engine), ulangi dengan gambar lebih kecil. Kalau gagal saat
    // menyiapkan engine, lompat ke satu bahasa saja agar memori lebih ringan.
    let queue = [
      { lang: 'ind+eng', maxDim: MAX_IMAGE_DIM },
      { lang: 'ind+eng', maxDim: RETRY_IMAGE_DIM },
    ];
    const lightPlan = { lang: 'ind', maxDim: RETRY_IMAGE_DIM };
    let usedLight = false;

    while (queue.length > 0) {
      const plan = queue.shift();
      let stage = 'init';
      try {
        const pgm = imageToPgm(decoded, plan.maxDim);
        const worker = await withTimeout(getWorker(onProgress, plan.lang), 60000, INIT_SLOW);
        stage = 'read';
        onProgress?.('Membaca teks struk...');
        const { data } = await withTimeout(worker.recognize(pgm), 90000, READ_SLOW);
        const text = String(data?.text || '');
        const parsed = parseReceiptText(text);

        // Struk tertentu gagal total dengan data Indonesia. Data `eng` sudah ikut
        // dimuat bersama `ind`, jadi engine bisa dipakai ulang tanpa muat ulang.
        if (!parsed.amount && !parsed.name && text.trim().length < 8) {
          try {
            await withTimeout(worker.reinitialize('eng'), 45000, INIT_SLOW);
            const retry = await withTimeout(worker.recognize(pgm), 90000, READ_SLOW);
            const retryText = String(retry.data?.text || '');
            const retryParsed = parseReceiptText(retryText);
            // Engine kini hanya memuat `eng`; buang agar scan berikutnya memakai ind+eng.
            await disposeWorker();
            if (
              retryParsed.amount ||
              retryParsed.name ||
              retryText.trim().length > text.trim().length
            ) {
              return { text: retryText, parsed: retryParsed };
            }
          } catch (error) {
            clearWorkerCache();
            console.warn('OCR fallback eng gagal', error);
          }
        }
        return { text, parsed };
      } catch (err) {
        lastErr = err instanceof Error ? err : new Error(String(err));
        lastStage = stage;
        await disposeWorker();
        console.warn('OCR attempt failed', { plan, stage }, err);
        if (lastErr.code === 'OCR_ASSET' || lastErr.code === 'OCR_IMAGE') throw lastErr;
        // Timeout tidak akan membaik dengan mengulang core yang sama.
        if (/lama menyiapkan engine|terlalu lama/i.test(lastErr.message || '')) break;
        if (stage === 'init' && !usedLight) {
          usedLight = true;
          queue = [lightPlan];
        }
      }
    }
  } finally {
    decoded.close?.();
  }
  throw new Error(ocrFailureMessage(lastErr, 'ind+eng', lastStage));
}

function normalizeNumber(raw) {
  if (!raw) return 0;
  let s = String(raw).trim().toLowerCase();
  s = s.replace(/rp/g, '').replace(/\s/g, '');
  if (/,(\d{2})$/.test(s) && /\./.test(s)) {
    s = s.replace(/\./g, '').replace(/,\d{2}$/, '');
  } else {
    s = s.replace(/[.,](?=\d{3}(\D|$))/g, '');
    s = s.replace(/[.,]\d{2}$/, '');
  }
  const digits = s.replace(/[^\d]/g, '');
  if (!digits) return 0;
  return Number(digits);
}

function parseDate(text) {
  const patterns = [
    /\b(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})\b/,
    /\b(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})\b/,
    /\b(\d{1,2})\s+(jan|feb|mar|apr|mei|may|jun|jul|agu|aug|sep|okt|oct|nov|des|dec)\w*[\s,]+(\d{2,4})\b/i,
  ];
  const months = {jan:1,feb:2,mar:3,apr:4,mei:5,may:5,jun:6,jul:7,agu:8,aug:8,sep:9,okt:10,oct:10,nov:11,des:12,dec:12};
  for (const re of patterns) {
    const m = text.match(re);
    if (!m) continue;
    let y, mo, d;
    if (m[1].length === 4) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if (isNaN(Number(m[2]))) { d = +m[1]; mo = months[String(m[2]).slice(0,3).toLowerCase()] || 0; y = +m[3]; if (y < 100) y += 2000; }
    else { d = +m[1]; mo = +m[2]; y = +m[3]; if (y < 100) y += 2000; }
    if (y >= 2000 && y <= 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      const dt = new Date(y, mo - 1, d, 12, 0, 0);
      if (!Number.isNaN(dt.getTime())) return dt;
    }
  }
  return null;
}

function parseAmount(text) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const candidates = [];
  const totalRe = /(total\s*bayar|total|jumlah|grand\s*total|bayar|amount|tagihan|nominal|tunai|cash|debit|subtotal|sub\s*total)\s*[:=]?\s*(rp\s*)?([0-9][0-9.,\s]{2,})/i;
  for (const line of lines) {
    const m = line.match(totalRe);
    if (m) {
      const n = normalizeNumber(m[3]);
      if (n >= 100 && n <= 1000000000) candidates.push({ n, score: 120 + (/(grand\s*total|total\s*bayar|jumlah|nominal|bayar)/i.test(m[1]) ? 20 : 0) });
    }
  }
  const moneyRe = /(rp\s*)?([0-9]{1,3}(?:[.,\s][0-9]{3})+(?:[.,]\d{2})?|[0-9]{4,})/gi;
  let m;
  const allText = String(text || '');
  while ((m = moneyRe.exec(allText))) {
    const n = normalizeNumber(m[2]);
    if (n >= 500 && n <= 1000000000) candidates.push({ n, score: n > 100000 ? 8 : 2 });
  }
  if (!candidates.length) return 0;
  candidates.sort((a, b) => b.score - a.score || b.n - a.n);
  return candidates[0].n;
}

function parseMerchant(text) {
  const rawLines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const lines = rawLines.map((l) => l.replace(/[^\p{L}\p{N}\s&.'\-]/gu, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const skip = /^(struk|receipt|nota|invoice|bon|kasir|cashier|no\.|telp|phone|alamat|jl\.|jalan|tanggal|date|waktu|time|npwp|www\.|http|terima kasih|thank|bukti|transfer|berhasil|sukses|bank|bsi|bca|bri|bni|mandiri|cimb|muamalat|permata|danamon|ocbc|btpn)/i;
  const labelRe = /^(nama\s*penerima|penerima|nama\s*tujuan|tujuan|ke|kepada|nama|merchant|toko|nama\s*toko)\s*[:\-]\s*(.+)$/i;
  const labelOnlyRe = /^(nama\s*penerima|penerima|nama\s*tujuan|tujuan|ke|kepada|merchant|toko|nama\s*toko)$/i;
  const labelStartRe = /^(nama\s*penerima|penerima|nama\s*tujuan|tujuan)\b/i;

  // 1) "Label: value" on same line.
  for (const line of lines) {
    const m = line.match(labelRe);
    if (!m) continue;
    const val = m[2].trim();
    const letters = (val.match(/\p{L}/gu) || []).length;
    if (letters >= 3 && val.length <= 60 && !/^\d+$/.test(val) && !/bank|indonesia|rekening|nomor/i.test(val)) return val;
  }

  // 2) Label line then value line.
  for (let i = 0; i < lines.length - 1; i++) {
    if (labelOnlyRe.test(lines[i])) {
      const val = lines[i + 1].trim();
      const letters = (val.match(/\p{L}/gu) || []).length;
      if (letters >= 3 && val.length <= 60 && !/^\d+$/.test(val)) return val;
    }
  }

  // 3) BYOND/BSI style: value line then "Nama Penerima ..." label line.
  for (let i = 0; i < lines.length - 1; i++) {
    if (!labelStartRe.test(lines[i + 1])) continue;
    const val = lines[i].trim();
    if (val.length < 3 || val.length > 50) continue;
    if (/^\d+[\/\-\.\s\d:+]*$/.test(val)) continue;
    if (/^(nominal|total|jumlah|biaya|rp\b|no\.|rekening|bank|transfer|berhasil|sukses)/i.test(val)) continue;
    const letters = (val.match(/\p{L}/gu) || []).length;
    if (letters < 3) continue;
    return val;
  }

  // 4) Fallback.
  for (const line of lines.slice(0, 12)) {
    if (line.length < 3 || line.length > 40) continue;
    if (skip.test(line)) continue;
    if (/\bby\s+(bsi|bca|bri|bni|mandiri|blu|jago)\b/i.test(line)) continue;
    if (/^\d+[\/\-\.\s\d:]*$/.test(line)) continue;
    if (/^(total|jumlah|subtotal|tax|ppn|diskon|disc|change|kembali|nominal|saldo|no\.?\s*ref|referensi|berita|catatan|rekening|bank|nama\s*penerima|penerima)/i.test(line)) continue;
    const letters = (line.match(/\p{L}/gu) || []).length;
    if (letters < 3) continue;
    return line;
  }
  return '';
}

function parseNote(text) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  for (const line of lines) {
    const m = line.match(/^(berita|catatan|keterangan|deskripsi|pesan)\s*[:\-]\s*(.+)$/i);
    if (m && m[2].trim().length >= 2) return m[2].trim().slice(0, 120);
  }
  // "Catatan pinjaman" (no colon)
  for (const line of lines) {
    const m = line.match(/^(berita|catatan|keterangan|deskripsi|pesan)\s+(.+)$/i);
    if (m && m[2].trim().length >= 2 && !/^(transfer|penerima|tujuan|sumber)$/i.test(m[2].trim())) return m[2].trim().slice(0, 120);
  }
  for (let i = 0; i < lines.length - 1; i++) {
    if (/^(berita|catatan|keterangan|deskripsi|pesan)$/i.test(lines[i])) {
      const val = lines[i + 1].trim();
      if (val.length >= 2 && !/^(nominal|tanggal|penerima|tujuan|bank|no\.?\s*ref|referensi)$/i.test(val)) return val.slice(0, 120);
    }
  }
  return '';
}

export function parseReceiptText(text) {
  const clean = String(text || '');
  const amount = parseAmount(clean);
  const date = parseDate(clean);
  const name = parseMerchant(clean);
  const note = parseNote(clean);
  return { amount, date, name, note };
}
