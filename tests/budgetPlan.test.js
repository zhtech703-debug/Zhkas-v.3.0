import test from "node:test";
import assert from "node:assert/strict";
import { normalizeFixedExpenses } from "../src/lib/backup.js";
import {
  fixedDueInfo,
  getBudgetPeriod,
  suggestCategoryBudgets,
  summarizeBudgetPlan,
} from "../src/lib/budgetPlan.js";

test("sisa gaji setelah pengeluaran tetap dan tabungan", () => {
  const plan = summarizeBudgetPlan({
    salary: 8_000_000,
    fixedExpenses: [
      { name: "Cicilan KPR", amount: 2_500_000, category: "tagihan" },
      { name: "Kredit Mobil", amount: 1_800_000, category: "transport" },
    ],
    savingsPercent: 20,
  });
  assert.equal(plan.fixedTotal, 4_300_000);
  assert.equal(plan.savingsAmount, 1_600_000);
  assert.equal(plan.remainder, 3_700_000);
  assert.equal(plan.distributable, 2_100_000);
});

test("pengeluaran tetap melebihi gaji: distributable nol, sisa negatif terbaca", () => {
  const plan = summarizeBudgetPlan({
    salary: 3_000_000,
    fixedExpenses: [{ name: "Cicilan KPR", amount: 4_000_000, category: "tagihan" }],
    savingsPercent: 20,
  });
  assert.equal(plan.remainder, -1_000_000);
  assert.equal(plan.distributable, 0);
});

test("gaji kosong menghasilkan rencana nol yang aman", () => {
  const plan = summarizeBudgetPlan({ salary: 0, fixedExpenses: [], savingsPercent: 20 });
  assert.equal(plan.fixedTotal, 0);
  assert.equal(plan.savingsAmount, 0);
  assert.equal(plan.remainder, 0);
  assert.equal(plan.distributable, 0);
});

test("saran kategori dari sisa setelah tetap dan tabungan", () => {
  const suggestion = suggestCategoryBudgets(2_100_000);
  assert.equal(suggestion.makan, 530_000);
  assert.equal(suggestion.transport, 200_000);
  assert.equal(suggestion.tagihan, 390_000);
  assert.equal(suggestion.kesehatan, 200_000);
  assert.equal(suggestion.belanja, 470_000);
  assert.equal(suggestion.hiburan, 320_000);
  assert.deepEqual(suggestCategoryBudgets(0), {
    makan: 0,
    transport: 0,
    tagihan: 0,
    kesehatan: 0,
    belanja: 0,
    hiburan: 0,
  });
  assert.equal(suggestCategoryBudgets(-500_000).makan, 0);
});

test("fixed expenses dinormalisasi: nama dipangkas, kategori tak dikenal jadi tagihan", () => {
  const rows = normalizeFixedExpenses([
    { id: "a", name: "  Cicilan KPR  ", amount: "2500000", category: "tagihan" },
    { name: "Kredit Mobil", amount: 1_800_000, category: "tidak-ada" },
    { name: "", amount: 0 },
    { name: "Listrik", amount: -50, category: "belanja" },
    null,
    "sampah",
  ]);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], { id: "a", name: "Cicilan KPR", amount: 2_500_000, category: "tagihan", dueDay: null });
  assert.equal(rows[1].category, "tagihan");
  assert.ok(rows[1].id.length > 0);
  assert.equal(rows[2].amount, 0);
  assert.deepEqual(normalizeFixedExpenses(null), []);
  assert.deepEqual(normalizeFixedExpenses("bukan array"), []);
});

test("fixed expenses keep a valid dueDay and drop invalid ones", () => {
  const rows = normalizeFixedExpenses([
    { name: "Cicilan KPR", amount: 2_500_000, category: "tagihan", dueDay: 15 },
    { name: "Listrik", amount: 300_000, category: "tagihan", dueDay: 31 },
    { name: "Internet", amount: 200_000, category: "tagihan", dueDay: "abc" },
    { name: "Sekolah", amount: 500_000, category: "tagihan" },
  ]);
  assert.equal(rows[0].dueDay, 15);
  assert.equal(rows[1].dueDay, null);
  assert.equal(rows[2].dueDay, null);
  assert.equal(rows[3].dueDay, null);
});

test("budget period follows the payday instead of the calendar month", () => {
  const beforePayday = getBudgetPeriod(new Date(2026, 11, 17), 25);
  assert.equal(beforePayday.start.getDate(), 25);
  assert.equal(beforePayday.start.getMonth(), 10); // 25 Nov
  assert.equal(beforePayday.end.getDate(), 24);
  assert.equal(beforePayday.end.getMonth(), 11); // 24 Des

  const afterPayday = getBudgetPeriod(new Date(2026, 11, 26), 25);
  assert.equal(afterPayday.start.getDate(), 25);
  assert.equal(afterPayday.start.getMonth(), 11); // 25 Des
  assert.equal(afterPayday.end.getMonth(), 0); // 24 Jan

  const calendar = getBudgetPeriod(new Date(2026, 11, 17), 1);
  assert.equal(calendar.start.getDate(), 1);
  assert.equal(calendar.end.getDate(), 31);

  const clamped = getBudgetPeriod(new Date(2026, 11, 17), 31);
  assert.equal(clamped.start.getDate(), 28);
  assert.equal(clamped.start.getMonth(), 10);
});

test("fixed due info flags paid, due-soon, overdue, and upcoming items", () => {
  const today = new Date(2026, 11, 17, 12, 0, 0);
  const fixed = [
    { id: "kpr", name: "Cicilan KPR", amount: 2_500_000, category: "tagihan", dueDay: 15 },
    { id: "listrik", name: "Listrik", amount: 300_000, category: "tagihan", dueDay: 18 },
    { id: "internet", name: "Internet", amount: 200_000, category: "tagihan", dueDay: 10 },
    { id: "sekolah", name: "Sekolah", amount: 500_000, category: "tagihan", dueDay: 28 },
    { id: "bebas", name: "Tanpa Tanggal", amount: 100_000, category: "lainnya", dueDay: null },
  ];
  const transactions = [
    { name: "Cicilan KPR Des", amount: 2_500_000, type: "expense", category: "tagihan", date: new Date(2026, 11, 10) },
    { name: "Cicilan KPR Nov", amount: 2_500_000, type: "expense", category: "tagihan", date: new Date(2026, 10, 15) },
  ];
  const byId = Object.fromEntries(
    fixedDueInfo(fixed, transactions, today, 1).map((info) => [info.id, info]),
  );
  assert.equal(byId.kpr.status, "paid");
  assert.equal(byId.listrik.status, "due-soon");
  assert.equal(byId.listrik.daysUntilDue, 1);
  assert.equal(byId.internet.status, "overdue");
  assert.equal(byId.sekolah.status, "upcoming");
  assert.equal(byId.bebas.status, "no-date");
});

test("fixed expenses dibatasi 20 baris", () => {
  const raw = Array.from({ length: 30 }, (_, i) => ({
    name: `Pos ${i + 1}`,
    amount: 100_000,
    category: "tagihan",
  }));
  assert.equal(normalizeFixedExpenses(raw).length, 20);
});
