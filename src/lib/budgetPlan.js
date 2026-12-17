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
function clampPaydayDay(value) {
  const n = Math.round(Number(value) || 1);
  return Math.min(28, Math.max(1, n));
}

/**
 * Periode budget berjalan berdasarkan hari gajian.
 * paydayDay=1 menghasilkan bulan kalender biasa.
 */
export function getBudgetPeriod(today = new Date(), paydayDay = 1) {
  const day = clampPaydayDay(paydayDay);
  const start = new Date(today.getFullYear(), today.getMonth(), day, 0, 0, 0, 0);
  if (today < start) {
    start.setMonth(start.getMonth() - 1);
  }
  const nextStart = new Date(start.getFullYear(), start.getMonth() + 1, day, 0, 0, 0, 0);
  const end = new Date(nextStart.getTime() - 1);
  return { start, end };
}

/**
 * Status jatuh tempo pengeluaran tetap dalam periode budget berjalan.
 * "Terbayar" bila ada transaksi pengeluaran dalam periode yang namanya
 * mengandung nama pos tetap.
 */
export function fixedDueInfo(fixedExpenses = [], transactions = [], today = new Date(), paydayDay = 1) {
  const period = getBudgetPeriod(today, paydayDay);
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const dayMs = 86_400_000;

  return (Array.isArray(fixedExpenses) ? fixedExpenses : [])
    .filter((item) => item && String(item.name || "").trim())
    .map((item) => {
      const rawDay = Number(item.dueDay);
      const dueDay =
        item.dueDay === null || item.dueDay === undefined || item.dueDay === "" || !Number.isFinite(rawDay)
          ? null
          : clampPaydayDay(item.dueDay);
      if (dueDay === null) {
        return {
          id: item.id,
          name: item.name,
          amount: item.amount,
          category: item.category,
          dueDay: null,
          dueDate: null,
          paid: false,
          status: "no-date",
          daysUntilDue: null,
        };
      }

      let dueDate = new Date(period.start.getFullYear(), period.start.getMonth(), dueDay);
      if (dueDate < period.start) {
        dueDate = new Date(dueDate.getFullYear(), dueDate.getMonth() + 1, dueDay);
      } else if (dueDate.getTime() > period.end.getTime()) {
        dueDate = new Date(dueDate.getFullYear(), dueDate.getMonth() - 1, dueDay);
      }

      const needle = String(item.name).trim().toLowerCase();
      const paid = (transactions || []).some((tx) => {
        if (tx?.type !== "expense") return false;
        const txDate = new Date(tx.date);
        return (
          txDate >= period.start &&
          txDate <= period.end &&
          String(tx?.name || "").toLowerCase().includes(needle)
        );
      });

      const dueStart = new Date(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate());
      const daysUntilDue = Math.round((dueStart - startOfToday) / dayMs);
      const status = paid ? "paid" : daysUntilDue < 0 ? "overdue" : daysUntilDue <= 3 ? "due-soon" : "upcoming";

      return {
        id: item.id,
        name: item.name,
        amount: item.amount,
        category: item.category,
        dueDay,
        dueDate,
        paid,
        status,
        daysUntilDue,
      };
    });
}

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
