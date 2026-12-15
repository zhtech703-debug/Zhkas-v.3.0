/**
 * Template pos/kategori: nilai "Pos / kategori" yang pernah diisi pengguna,
 * disimpan agar bisa dipilih sebagai chip tanpa diketik ulang.
 *
 * Sumbernya ada dua dan digabung:
 * 1. Daftar tersimpan di localStorage (diisi saat pengguna mengetik pos baru
 *    atau menyimpan transaksi), urut paling baru di depan.
 * 2. Nilai pos dari transaksi yang sudah tersimpan.
 */

export const POS_TEMPLATES_KEY = "zhkas.posTemplates.v1";
export const MAX_POS_TEMPLATES = 12;

export function normalizePosTemplate(value) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}

/** Daftar yang tersimpan -> array bersih, unik (tidak peka huruf besar). */
export function parseStoredPosTemplates(json) {
  if (!json) return [];
  let parsed;
  try {
    parsed = typeof json === "string" ? JSON.parse(json) : json;
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const seen = new Set();
  const out = [];
  for (const item of parsed) {
    const value = normalizePosTemplate(item);
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(value);
    if (out.length >= MAX_POS_TEMPLATES) break;
  }
  return out;
}

/** Pos dari transaksi tersimpan, urut kemunculan pertama (terbaru di depan). */
export function posTemplatesFromTransactions(transactions, limit = MAX_POS_TEMPLATES) {
  const seen = new Set();
  const out = [];
  for (const tx of transactions ?? []) {
    const value = normalizePosTemplate(tx?.pos);
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(value);
    if (out.length >= limit) break;
  }
  return out;
}

/** Gabungkan template tersimpan (prioritas) dengan template dari transaksi. */
export function mergePosTemplates(stored, transactions, limit = MAX_POS_TEMPLATES) {
  const seen = new Set();
  const out = [];
  const push = (value) => {
    const normalized = normalizePosTemplate(value);
    if (!normalized) return;
    const key = normalized.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(normalized);
  };
  for (const value of stored ?? []) push(value);
  for (const value of posTemplatesFromTransactions(transactions, limit)) push(value);
  return out.slice(0, limit);
}

function defaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function loadPosTemplates(storage = defaultStorage()) {
  if (!storage) return [];
  try {
    return parseStoredPosTemplates(storage.getItem(POS_TEMPLATES_KEY));
  } catch {
    return [];
  }
}

/**
 * Ingat satu pos baru: taruh di depan, unik, dibatasi jumlahnya.
 * Mengembalikan daftar terbaru (bentuk yang sama dengan loadPosTemplates).
 */
export function rememberPosTemplate(value, storage = defaultStorage()) {
  const normalized = normalizePosTemplate(value);
  const current = loadPosTemplates(storage);
  if (!normalized) return current;
  const key = normalized.toLowerCase();
  const next = [
    normalized,
    ...current.filter((item) => item.toLowerCase() !== key),
  ].slice(0, MAX_POS_TEMPLATES);
  if (storage) {
    try {
      storage.setItem(POS_TEMPLATES_KEY, JSON.stringify(next));
    } catch {
      // Penyimpanan penuh/ditolak: template tetap hidup di memori sesi ini
      // lewat nilai yang dikembalikan ke pemanggil.
    }
  }
  return next;
}
