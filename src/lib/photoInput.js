/**
 * Ambil foto struk lewat picker native (plugin lokal ReceiptPicker).
 *
 * Plugin kamera generik mendecode foto galeri secara penuh resolusi sebelum
 * memperkecil, sehingga foto besar/HEIC gagal dengan "Unable to process
 * bitmap". ReceiptPicker membaca batas gambar di sisi native, decode dengan
 * sampling, menerapkan rotasi EXIF, lalu mengembalikan JPEG kecil sebagai
 * data URL. WebView tidak perlu membaca file galeri sama sekali.
 */

let receiptPickerPromise = null;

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

export async function pickPhotoDataUrl() {
  const picker = await loadReceiptPicker();
  const photo = await picker.pick({
    source: "prompt",
    maxDimension: 2000,
    quality: 88,
    promptLabelHeader: "Scan struk",
    promptLabelPhoto: "Pilih dari galeri",
    promptLabelPicture: "Ambil foto",
    promptLabelCancel: "Batal",
  });
  return photo?.dataUrl || null;
}
