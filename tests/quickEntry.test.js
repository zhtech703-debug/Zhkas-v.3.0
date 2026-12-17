import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeStoreShortcuts,
  parseQuickEntryLines,
  parseQuickPriceToken,
  suggestCategoryForName,
} from "../src/lib/quickEntry.js";

test("quick price tokens: shorthand ribuan, rb, jt, and explicit amounts", () => {
  assert.equal(parseQuickPriceToken("18"), 18_000);
  assert.equal(parseQuickPriceToken("50rb"), 50_000);
  assert.equal(parseQuickPriceToken("18.000"), 18_000);
  assert.equal(parseQuickPriceToken("18000"), 18_000);
  assert.equal(parseQuickPriceToken("7000"), 7_000);
  assert.equal(parseQuickPriceToken("1,5jt"), 1_500_000);
  assert.equal(parseQuickPriceToken("2jt"), 2_000_000);
  assert.equal(parseQuickPriceToken("2,5"), 2_500);
  assert.equal(parseQuickPriceToken("abc"), 0);
  assert.equal(parseQuickPriceToken(""), 0);
});

test("quick entry lines become rows with qty, history fallback, and flags", () => {
  const transactions = [
    { name: "Tanpa Harga", amount: 15_000, category: "makan", type: "expense", date: new Date(2026, 11, 1) },
  ];
  const rows = parseQuickEntryLines(
    ["kopi 18", "bensin 50rb", "2x roti 7000", "laptop 1,5jt", "tanpa harga", "-----", ""].join("\n"),
    { transactions },
  );
  assert.equal(rows.length, 5);
  assert.equal(rows[0].name, "kopi");
  assert.equal(rows[0].amount, 18_000);
  assert.equal(rows[0].needsPrice, false);
  assert.equal(rows[1].amount, 50_000);
  assert.equal(rows[2].name, "roti");
  assert.equal(rows[2].qty, 2);
  assert.equal(rows[2].unitPrice, 7_000);
  assert.equal(rows[2].amount, 14_000);
  assert.equal(rows[3].amount, 1_500_000);
  assert.equal(rows[4].amount, 15_000);
  assert.equal(rows[4].fromHistory, true);
  assert.equal(rows[4].needsPrice, false);
});

test("lines without price and without history are flagged for manual price", () => {
  const rows = parseQuickEntryLines("barang misterius", { transactions: [] });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].amount, 0);
  assert.equal(rows[0].needsPrice, true);
});

test("store shortcuts expand the first token and set the category", () => {
  const shortcuts = normalizeStoreShortcuts([
    { shortcut: "MCD", name: "McDonalds", category: "makan" },
    { shortcut: "mcd", name: "Duplikat", category: "belanja" },
    { shortcut: "", name: "Tanpa singkatan", category: "makan" },
    { shortcut: "alf", name: "Alfamart", category: "tidak-ada" },
  ]);
  assert.equal(shortcuts.length, 2);
  assert.equal(shortcuts[0].name, "McDonalds");
  assert.equal(shortcuts[1].category, "lainnya");

  const rows = parseQuickEntryLines("mcd 45000\nALF 12000", { shortcuts });
  assert.equal(rows[0].name, "McDonalds");
  assert.equal(rows[0].category, "makan");
  assert.equal(rows[0].amount, 45_000);
  assert.equal(rows[1].name, "Alfamart");
  assert.equal(rows[1].category, "lainnya");
});

test("category suggestion remembers the most used category for a name", () => {
  const transactions = [
    { name: "Kopi Kenangan", amount: 24_000, category: "makan", type: "expense", date: new Date() },
    { name: "Kopi Kenangan", amount: 24_000, category: "makan", type: "expense", date: new Date() },
    { name: "Kopi Lain", amount: 10_000, category: "belanja", type: "expense", date: new Date() },
    { name: "Gaji", amount: 8_000_000, category: "pemasukan", type: "income", date: new Date() },
  ];
  assert.equal(suggestCategoryForName("kopi kenangan", transactions), "makan");
  assert.equal(suggestCategoryForName("Kopi", transactions), "makan");
  assert.equal(suggestCategoryForName("barang tak dikenal", transactions), null);
  assert.equal(suggestCategoryForName("ab", transactions), null);
  assert.equal(suggestCategoryForName("", transactions), null);
});

test("quick entry rows carry the suggested category", () => {
  const transactions = [
    { name: "Kopi Kenangan", amount: 24_000, category: "makan", type: "expense", date: new Date() },
  ];
  const rows = parseQuickEntryLines("kopi kenangan 24rb", { transactions });
  assert.equal(rows[0].category, "makan");
});
