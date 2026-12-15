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

const PICK_TIMEOUT_MS = 120000;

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
  const picker = await loadReceiptPicker();

  // Plugin melaporkan tahapnya ("received", "gallery_opened", "result", ...)
  // supaya teks status berhenti di titik yang sebenarnya bila ada masalah.
  if (!stageListenerReady) {
    stageListenerReady = true;
    try {
      await picker.addListener("pickStage", (event) => {
        try {
          stageHandler?.(event?.stage);
        } catch {
          // Status bersifat diagnostik; abaikan kegagalan handler.
        }
      });
    } catch {
      // Listener tidak tersedia: pengambilan foto tetap berjalan.
    }
  }
  stageHandler = typeof onStage === "function" ? onStage : null;

  const pickPromise = picker.pick({
    source: source === "camera" ? "camera" : "gallery",
    maxDimension: 2000,
    quality: 88,
  });

  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error(
        "Pemilih foto tidak merespons. Coba lagi, atau pilih foto lewat tombol Pilih foto.",
      );
      error.code = "PICKER_TIMEOUT";
      reject(error);
    }, PICK_TIMEOUT_MS);
  });

  try {
    const photo = await Promise.race([pickPromise, timeout]);
    return photo?.dataUrl || null;
  } finally {
    clearTimeout(timer);
    stageHandler = null;
  }
}
