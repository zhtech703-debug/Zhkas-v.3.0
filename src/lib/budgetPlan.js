/**
 * Perencanaan budget berbasis gaji: gaji dikurangi pengeluaran tetap
 * (cicilan KPR, kredit mobil, dll.) dan target tabungan, sisanya
 * dialokasikan ke kategori budget. Semua fungsi murni agar bisa diuji
 * tanpa UI.
 */

function roundTo(value, step = 10_000) {
  return Math.max(Math.round(value / step) * step, 0);
}

export function summarizeBudgetPlan({ salary = 0, fixedExpenses = [], savingsPercent = 20 } = {}) {
  const income = Math.max(Math.round(Number(salary) || 0), 0);
  const pct = Math.min(Math.max(Number(savingsPercent) || 0, 0), 100);
  const fixedTotal = (Array.isArray(fixedExpenses) ? fixedExpenses : []).reduce(
    (sum, item) => sum + Math.max(Math.round(Number(item?.amount) || 0), 0),
    0,
  );
  const savingsAmount = Math.round((income * pct) / 100);
  const remainder = income - fixedTotal;
  const distributable = Math.max(remainder - savingsAmount, 0);
  return { salary: income, fixedTotal, savingsAmount, remainder, distributable };
}

/**
 * Saran budget kategori dari sisa setelah tetap & tabungan.
 * Rasio kebutuhan:keinginan dipertahankan 50:30 dari pola lama
 * (setelah tabungan dipisah: 62,5% / 37,5% dari sisa).
 */
export function suggestCategoryBudgets(distributable) {
  const base = Math.max(Math.round(Number(distributable) || 0), 0);
  const needs = base * 0.625;
  const wants = base * 0.375;
  return {
    makan: roundTo(needs * 0.4),
    transport: roundTo(needs * 0.15),
    tagihan: roundTo(needs * 0.3),
    kesehatan: roundTo(needs * 0.15),
    belanja: roundTo(wants * 0.6),
    hiburan: roundTo(wants * 0.4),
  };
}
