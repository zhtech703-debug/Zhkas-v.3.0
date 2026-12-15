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

let receiptPickerPromise = null;
let stageHandler = null;
let stageListenerReady = false;

// Timeout hanya untuk fase sebelum pemilih terbuka. Begitu galeri/kamera
// terbuka (stage gallery_opened/camera_opened) timeout dimatikan agar user
// bebas memilih foto. Jika native tidak merespons sama sekali, otomatis
// fallback ke pemilih file.
const PICK_TIMEOUT_MS = 20000;

async function loadReceiptPicker() {
  if (!receiptPickerPromise) {
    receiptPickerPromise = (async () => {
      const { registerPlugin } = await import("@capacitor/core");
      return registerPlugin("ReceiptPicker");
    })().catch((error) => {
      receiptPickerPromise = null;
      throw error;
    });
  }
  return receiptPickerPromise;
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
  const timeout = new Promise((_, reject) => {
    rejectTimeout = reject;
    armTimeout(PICK_TIMEOUT_MS);
  });

  const run = (async () => {
    const picker = await loadReceiptPicker();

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
            stage === "result" ||
            stage === "processing"
          ) {
            clearTimeout(timer);
          }
        });
        if (pending && typeof pending.catch === "function") pending.catch(() => {});
      } catch {
        // Listener tidak tersedia: pengambilan foto tetap berjalan.
      }
    }

    const photo = await picker.pick({
      source: source === "camera" ? "camera" : "gallery",
      maxDimension: 2000,
      quality: 88,
    });
    return photo?.dataUrl || null;
  })();

  try {
    return await Promise.race([run, timeout]);
  } finally {
    clearTimeout(timer);
    stageHandler = null;
  }
}
