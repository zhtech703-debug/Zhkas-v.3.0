/**
 * Ambil foto struk lewat picker native (kamera/galeri).
 *
 * Di WebView Android, <input type="file"> kadang memberi File dengan nama,
 * tipe, dan ukuran yang benar tetapi isinya tidak bisa dibaca
 * (`NotReadableError`). Mesin OCR lalu menerima 0 byte dan gagal. Plugin
 * kamera menyerahkan foto sebagai data URL base64 lewat bridge, jadi WebView
 * tidak perlu membaca file sama sekali.
 */
export async function isNativeApp() {
  try {
    const { Capacitor } = await import("@capacitor/core");
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function isPickerCancel(error) {
  return /cancel/i.test(String(error?.message ?? error ?? ""));
}

export async function pickPhotoDataUrl() {
  const { Camera, CameraResultType, CameraSource } = await import(
    "@capacitor/camera"
  );
  const photo = await Camera.getPhoto({
    resultType: CameraResultType.DataUrl,
    source: CameraSource.Prompt,
    quality: 90,
    width: 1600,
    height: 1600,
    correctOrientation: true,
    allowEditing: false,
    saveToGallery: false,
    promptLabelHeader: "Scan struk",
    promptLabelPhoto: "Pilih dari galeri",
    promptLabelPicture: "Ambil foto",
    promptLabelCancel: "Batal",
  });
  return photo?.dataUrl || null;
}
