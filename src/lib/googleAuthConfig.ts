/**
 * Konfigurasi Google Sign-In bawaan aplikasi (milik proyek, BUKAN milik
 * pengguna akhir). Client ID Web adalah identitas publik aplikasi — bukan
 * rahasia — dan Android Client ID dicocokkan oleh Google dari package +
 * SHA-1 signing key.
 *
 * Isi lewat environment build: `VITE_GOOGLE_WEB_CLIENT_ID`.
 */
export const GOOGLE_WEB_CLIENT_ID = String(
  import.meta.env?.VITE_GOOGLE_WEB_CLIENT_ID ||
    '256947565805-alpv76jscbs7613u7lncb8ri07kc1f8f.apps.googleusercontent.com'
).trim();

export function hasGoogleWebClientId(): boolean {
  return GOOGLE_WEB_CLIENT_ID.length > 0;
}
