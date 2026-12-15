/**
 * Konfigurasi Google Sign-In bawaan aplikasi (milik proyek, BUKAN milik
 * pengguna akhir). Client ID Web adalah identitas publik aplikasi — bukan
 * rahasia — dan Android Client ID dicocokkan oleh Google dari
 * package + SHA-1 signing key (lihat docs/GOOGLE_DRIVE.md).
 *
 * Isi lewat environment build: `VITE_GOOGLE_WEB_CLIENT_ID`. Kosong berarti
 * sinkron Google belum dikonfigurasi di build ini; UI menampilkan pesan
 * ramah, bukan crash.
 */
export const GOOGLE_WEB_CLIENT_ID = String(
  import.meta.env?.VITE_GOOGLE_WEB_CLIENT_ID || "",
).trim();

export function hasGoogleWebClientId() {
  return GOOGLE_WEB_CLIENT_ID.length > 0;
}
