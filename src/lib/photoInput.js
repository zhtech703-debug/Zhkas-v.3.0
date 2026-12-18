/**
 * Ambil foto struk lewat picker native (plugin lokal ReceiptPicker).
 *
 * Plugin kamera generik mendecode foto galeri secara penuh resolusi sebelum
 * memperkecil, sehingga foto besar/HEIC gagal dengan "Unable to process
 * bitmap". ReceiptPicker membaca batas gambar di sisi native, decode dengan
 * sampling, menerapkan rotasi EXIF, lalu mengembalikan JPEG kecil sebagai
 * data URL. WebView tidak perlu membaca file galeri sama sekali.
 *
 * Pilihan sumber (galeri/kamera) dilakukan dari JavaScript, bukan dialog
 * native: dialog dari thread latar plugin terbukti tidak pernah tampil dan
 * membuat panggilan menggantung. Watchdog di bawah memastikan pengambilan
 * foto tidak akan pernah loading selamanya.
 */

let receiptPicker = null;
let receiptPickerLoading = null;
let stageHandler = null;
let stageListenerReady = false;
// Pembersih timeout untuk panggilan yang SEDANG berjalan. Listener stage
// hanya didaftarkan sekali, jadi ia tidak boleh menutup variabel `timer`
// milik panggilan pertama (itu membuat timeout 20 dtk tetap menembak pada
// panggilan berikutnya meski galeri sudah terbuka, dan hasil foto dibuang).
let clearActiveTimeout = null;

// Timeout hanya untuk fase sebelum pemilih terbuka. Begitu galeri/kamera
// terbuka (stage gallery_opened/camera_opened) timeout dimatikan agar user
// bebas memilih foto. Jika native tidak merespons sama sekali, otomatis
// fallback ke pemilih file.
const PICK_TIMEOUT_MS = 20000;

// PENTING: proxy plugin Capacitor TIDAK boleh melewati Promise adoption.
// `return registerPlugin(...)` dari async function membuat mesin JS
// memanggil proxy.then(...) -> error "ReceiptPicker.then() is not
// implemented on android" dan promise tidak pernah selesai (gejala di
// perangkat: status macet di "Menghubungi pemilih foto...", pick() tidak
// pernah sampai ke native). Bungkus proxy dalam objek polos { plugin }
// supaya tidak diadopsi sebagai thenable.
async function loadReceiptPicker() {
  if (!receiptPicker) {
    if (!receiptPickerLoading) {
      receiptPickerLoading = (async () => {
        const { registerPlugin } = await import("@capacitor/core");
        return { plugin: registerPlugin("ReceiptPicker") };
      })().catch((error) => {
        receiptPickerLoading = null;
        throw error;
      });
    }
    const loaded = await receiptPickerLoading;
    receiptPicker = loaded.plugin;
  }
  return { plugin: receiptPicker };
}

export async function isNativeApp() {
  try {
    const { Capacitor } = await import("@capacitor/core");
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function isPickerCancel(error) {
  return (
    String(error?.code ?? "") === "CANCELLED" ||
    /cancel/i.test(String(error?.message ?? error ?? ""))
  );
}

export async function pickPhotoDataUrl(source = "gallery", onStage) {
  let timer;
  let rejectTimeout;
  // Timeout "tidak merespons": hanya untuk fase sebelum pemilih terbuka.
  // Setelah galeri/kamera terbuka (stage gallery_opened/camera_opened),
  // timeout dimatikan agar user bebas memilih foto tanpa terputus.
  const armTimeout = (ms) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const error = new Error(
        "Pemilih foto tidak merespons. Coba lagi, atau pilih foto lewat tombol Pilih foto.",
      );
      error.code = "PICKER_TIMEOUT";
      rejectTimeout?.(error);
    }, ms);
  };
  const cancelTimeout = () => clearTimeout(timer);
  clearActiveTimeout = cancelTimeout;
  const timeout = new Promise((_, reject) => {
    rejectTimeout = reject;
    armTimeout(PICK_TIMEOUT_MS);
  });

  const run = (async () => {
    const { plugin: picker } = await loadReceiptPicker();

    // Plugin melaporkan tahapnya ("received", "gallery_opened", "result", ...)
    // supaya teks status berhenti di titik yang sebenarnya bila ada masalah.
    // PENTING: JANGAN await addListener - di beberapa kondisi ini bisa
    // menggantung dan akan menahan pick() (gejala: "loading selamanya" tanpa
    // status berubah). Listener bersifat diagnostik saja.
    stageHandler = typeof onStage === "function" ? onStage : null;
    // Ubah status segera dari sisi JS agar tidak menempel di status awal.
    try {
      stageHandler?.("calling_native");
    } catch {
      // Abaikan.
    }
    if (!stageListenerReady) {
      stageListenerReady = true;
      try {
        const pending = picker.addListener?.("pickStage", (event) => {
          const stage = event?.stage;
          try {
            stageHandler?.(stage);
          } catch {
            // Status bersifat diagnostik; abaikan kegagalan handler.
          }
          // Ada respons native (termasuk "received") = jangan timeout "tidak merespons".
          if (
            stage === "received" ||
            stage === "gallery_opened" ||
            stage === "camera_opened" ||
            stage === "scanner_opened" ||
            stage === "result" ||
            stage === "processing"
          ) {
            clearActiveTimeout?.();
          }
        });
        if (pending && typeof pending.catch === "function") pending.catch(() => {});
      } catch {
        // Listener tidak tersedia: pengambilan foto tetap berjalan.
      }
    }

    const method = source === "scan" ? "scanDocument" : "pick";
    const args = method === "scanDocument"
      ? { maxDimension: 2600, quality: 92 }
      : { source: source === "camera" ? "camera" : "gallery", maxDimension: 2600, quality: 88 };
    const photo = await picker[method](args);
    return photo?.dataUrl || null;
  })();

  try {
    return await Promise.race([run, timeout]);
  } finally {
    clearTimeout(timer);
    if (clearActiveTimeout === cancelTimeout) clearActiveTimeout = null;
    stageHandler = null;
  }
}
