/**
 * Helper daftar cek hasil scan multi-item.
 *
 * Struk dengan banyak baris (minimarket/restoran) lebih berguna bila tiap
 * item menjadi transaksi sendiri setelah pengguna memeriksa/mengoreksi
 * barisnya — pola yang sama dengan alur "cek sebelum simpan". Semua fungsi
 * di sini murni agar bisa diuji tanpa UI.
 */

function cleanAmount(value) {
  const n = Math.round(Number(value) || 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Daftar cek hanya ditawarkan untuk scan multi-item dengan total jelas. */
export function shouldOfferItemReview(parsed) {
  return (
    Array.isArray(parsed?.items) &&
    parsed.items.length >= 2 &&
    Number(parsed?.amount) > 0
  );
}

/** Ubah item parser menjadi baris yang bisa diedit pengguna. */
export function toReviewItems(parsed) {
  const items = Array.isArray(parsed?.items) ? parsed.items : [];
  const rows = [];
  items.forEach((item, index) => {
    const name = String(item?.name || "").trim();
    const amount = cleanAmount(item?.totalPrice);
    if (!name || amount <= 0) return;
    rows.push({
      key: `scan-${index}`,
      name,
      amount,
      qty: Number(item?.qty) || 1,
      unitPrice:
        item?.unitPrice === null || item?.unitPrice === undefined
          ? null
          : cleanAmount(item.unitPrice) || null,
      checked: true,
    });
  });
  return rows.slice(0, 50);
}

/** Total nominal baris tercentang. */
export function sumReviewItems(rows) {
  return (Array.isArray(rows) ? rows : [])
    .filter((row) => row?.checked)
    .reduce((sum, row) => sum + cleanAmount(row?.amount), 0);
}

/**
 * Susun input transaksi dari baris tercentang. Konteks scan (tanggal,
 * akun, kategori, pos, catatan) dibagikan ke semua item.
 */
export function buildItemTransactions(rows, ctx = {}) {
  return (Array.isArray(rows) ? rows : [])
    .filter((row) => row?.checked)
    .map((row) => ({
      name: String(row?.name || "").trim().slice(0, 80),
      amount: cleanAmount(row?.amount),
      category: row?.category || ctx.category || "lainnya",
      account: ctx.account || "",
      pos: ctx.pos || "",
      note: ctx.note || "",
      date: ctx.date,
    }))
    .filter((input) => input.name && input.amount > 0);
}

/** Catatan bersama untuk transaksi hasil scan. */
export function buildScanItemNote({ merchantName = "", paymentMethod = "Lainnya", referenceNumber = null, note = "" } = {}) {
  const explicit = String(note || "").trim();
  if (explicit) return explicit.slice(0, 120);
  const parts = [];
  const merchant = String(merchantName || "").trim();
  if (merchant) parts.push(`Scan struk: ${merchant}`);
  if (paymentMethod && paymentMethod !== "Lainnya") parts.push(`Bayar: ${paymentMethod}`);
  if (referenceNumber) parts.push(`Ref: ${referenceNumber}`);
  return parts.join(" · ").slice(0, 120);
}
