/**
 * Hash & verifikasi PIN kunci aplikasi ZhKas.
 * Memakai SHA-256 (Web Crypto) bila tersedia; fallback hash non-kripto
 * deterministik untuk WebView lama yang tidak punya crypto.subtle.
 */

const PIN_PREFIX = 'zhkas-pin-v1:';

function fallbackHash(input: string): string {
  // FNV-1a 32-bit x2 dengan seed berbeda → 16 hex char (cukup untuk gerbang lokal offline)
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= code + i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `fnv-${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export async function hashPin(pin: string): Promise<string> {
  const input = `${PIN_PREFIX}${pin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const bytes = new TextEncoder().encode(input);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Lanjut ke fallback di bawah
    }
  }
  return fallbackHash(input);
}

export async function verifyPin(pin: string, expectedHash: string): Promise<boolean> {
  if (!pin || !expectedHash) return false;
  const actual = await hashPin(pin);
  return actual === expectedHash;
}

/** PIN harus 4–6 digit angka. Mengembalikan pesan error atau null bila valid. */
export function validatePinFormat(pin: string): string | null {
  if (!/^\d{4,6}$/.test(pin)) {
    return 'PIN harus 4–6 digit angka.';
  }
  return null;
}
