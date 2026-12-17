/**
 * Catat cepat via teks + memori pemakaian (adaptasi pola CATAT/BELAJAR Orwal).
 *
 * Satu baris = satu transaksi: `kopi 18` berarti Rp18.000 (angka polos
 * kecil = ribuan), `bensin 50rb`, `laptop 1,5jt`, `2x roti 7000`. Baris
 * tanpa harga dicarikan nominalnya dari riwayat nama yang sama. Semua
 * fungsi murni agar bisa diuji tanpa UI.
 */

import { budgetCategoryKeys } from "../data.js";

const SHORTCUT_CATEGORIES = new Set([...budgetCategoryKeys, "lainnya"]);

/** Ubah token harga cepat ("18", "50rb", "18.000", "1,5jt", "7000") ke rupiah. */
export function parseQuickPriceToken(rawToken) {
  let body = String(rawToken || "").toLowerCase().replace(/\s/g, "");
  if (!body) return 0;
  let mult = 1;
  if (/(jt|juta)$/.test(body)) {
    mult = 1_000_000;
    body = body.replace(/(jt|juta)$/, "");
  } else if (/(rb|ribu|k)$/.test(body)) {
    mult = 1000;
    body = body.replace(/(rb|ribu|k)$/, "");
  }
  if (/^\d{1,3}([.,]\d{3})+$/.test(body)) {
    return Math.round(Number(body.replace(/[.,]/g, "")) * mult);
  }
  if (/^\d+(?:[.,]\d+)?$/.test(body)) {
    const n = Number(body.replace(",", "."));
    if (!Number.isFinite(n)) return 0;
    // Angka polos kecil = ribuan ("kopi 18" -> 18.000), seperti Orwal.
    return Math.round(mult === 1 && n < 1000 ? n * 1000 : n * mult);
  }
  return 0;
}

/**
 * Kategori yang paling sering dipakai untuk nama itu di riwayat.
 * Persis sama nilainya 2× skornya dibanding sekadar mengandung nama.
 */
export function suggestCategoryForName(name, transactions = []) {
  const q = String(name || "").trim().toLowerCase();
  if (q.length < 3) return null;
  const counts = new Map();
  for (const tx of transactions || []) {
    if (tx?.type !== "expense") continue;
    const tn = String(tx?.name || "").trim().toLowerCase();
    if (!tn) continue;
    const exact = tn === q;
    const contains = tn.length >= 4 && (tn.includes(q) || q.includes(tn));
    if (!exact && !contains) continue;
    const cat = String(tx.category || "");
    if (!cat || cat === "pemasukan") continue;
    counts.set(cat, (counts.get(cat) || 0) + (exact ? 2 : 1));
  }
  let best = null;
  let bestScore = 0;
  for (const [cat, score] of counts) {
    if (score > bestScore) {
      best = cat;
      bestScore = score;
    }
  }
  return best;
}

/** Singkatan toko: [{id, shortcut, name, category}] maks 20, unik per singkatan. */
export function normalizeStoreShortcuts(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    if (out.length >= 20) break;
    if (!item || typeof item !== "object") continue;
    const shortcut = String(item.shortcut ?? "").trim().slice(0, 16);
    const name = String(item.name ?? "").trim().slice(0, 40);
    if (!shortcut || !name) continue;
    const key = shortcut.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: String(item.id ?? "").trim().slice(0, 64) || `sc-${key}`,
      shortcut,
      name,
      category: SHORTCUT_CATEGORIES.has(item.category) ? item.category : "lainnya",
    });
  }
  return out;
}

function historyAmountForName(name, transactions) {
  const q = String(name || "").trim().toLowerCase();
  if (!q) return 0;
  const matches = (transactions || [])
    .filter((tx) => tx?.type === "expense" && String(tx?.name || "").trim().toLowerCase() === q)
    .sort((a, b) => new Date(b.date) - new Date(a.date));
  const amount = Math.round(Number(matches[0]?.amount) || 0);
  return amount > 0 ? amount : 0;
}

/**
 * Urai teks catat cepat menjadi baris-baris transaksi.
 * Baris tanpa huruf (garis separator dsb.) dilewati.
 */
export function parseQuickEntryLines(text, options = {}) {
  const transactions = options.transactions || [];
  const shortcuts = options.shortcuts || [];
  const rows = [];

  String(text || "")
    .split(/\r?\n/)
    .forEach((rawLine, index) => {
      let line = rawLine.trim();
      if (!line) return;

      let category = null;
      const firstToken = line.split(/\s+/)[0] || "";
      const shortcut = shortcuts.find(
        (s) => String(s?.shortcut || "").toLowerCase() === firstToken.toLowerCase() && firstToken,
      );
      if (shortcut) {
        category = shortcut.category || null;
        line = `${shortcut.name}${line.slice(firstToken.length)}`;
      }

      let unitPrice = 0;
      let rest = line;
      const priceMatch = line.match(/(?:rp\.?\s*)?(\d+(?:[.,]\d+)*(?:rb|ribu|jt|juta|k)?)\s*$/i);
      if (priceMatch) {
        unitPrice = parseQuickPriceToken(priceMatch[1]);
        rest = line.slice(0, priceMatch.index).trim();
      }

      let qty = 1;
      const qtyMatch = rest.match(/^(\d+(?:[.,]\d+)?)\s*(?:x|\*)\s+(.+)$/);
      if (qtyMatch) {
        qty = Number(qtyMatch[1].replace(",", ".")) || 1;
        rest = qtyMatch[2].trim();
      }

      const name = rest.replace(/[\s\-–—]+$/, "").trim();
      if (!name || !/\p{L}/u.test(name)) return;

      let amount = Math.round(qty * unitPrice);
      let fromHistory = false;
      if (amount <= 0) {
        const hist = historyAmountForName(name, transactions);
        if (hist > 0) {
          amount = hist;
          fromHistory = true;
        }
      }

      if (!category) category = suggestCategoryForName(name, transactions);

      rows.push({
        key: `quick-${index}`,
        name,
        amount,
        qty,
        unitPrice: unitPrice || null,
        category,
        checked: true,
        needsPrice: amount <= 0,
        fromHistory,
      });
    });

  return rows;
}
