import test from "node:test";
import assert from "node:assert/strict";
import { normalizeFixedExpenses } from "../src/lib/backup.js";
import {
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
  assert.deepEqual(rows[0], { id: "a", name: "Cicilan KPR", amount: 2_500_000, category: "tagihan" });
  assert.equal(rows[1].category, "tagihan");
  assert.ok(rows[1].id.length > 0);
  assert.equal(rows[2].amount, 0);
  assert.deepEqual(normalizeFixedExpenses(null), []);
  assert.deepEqual(normalizeFixedExpenses("bukan array"), []);
});

test("fixed expenses dibatasi 20 baris", () => {
  const raw = Array.from({ length: 30 }, (_, i) => ({
    name: `Pos ${i + 1}`,
    amount: 100_000,
    category: "tagihan",
  }));
  assert.equal(normalizeFixedExpenses(raw).length, 20);
});
