import test from "node:test";
import assert from "node:assert/strict";
import {
  buildItemTransactions,
  buildScanItemNote,
  shouldOfferItemReview,
  sumReviewItems,
  toReviewItems,
} from "../src/lib/scanItems.js";

const MULTI_ITEM_PARSED = {
  amount: 49_500,
  date: new Date(2026, 11, 15),
  name: "RESTO SEDERHANA",
  note: "",
  receiptType: "restoran",
  categoryKey: "makan",
  merchantName: "RESTO SEDERHANA",
  paymentMethod: "Tunai",
  referenceNumber: null,
  items: [
    { name: "Nasi Goreng Spesial", qty: 1, unitPrice: 35_000, totalPrice: 35_000 },
    { name: "Es Teh Manis", qty: 2, unitPrice: 5_000, totalPrice: 10_000 },
    { name: "Baris sampah tanpa harga", qty: 1, unitPrice: null, totalPrice: 0 },
    { name: "", qty: 1, unitPrice: 100, totalPrice: 100 },
  ],
};

test("review is offered only for multi-item scans with a total", () => {
  assert.equal(shouldOfferItemReview(MULTI_ITEM_PARSED), true);
  assert.equal(shouldOfferItemReview({ amount: 100_000, items: [{ name: "X", totalPrice: 100_000 }] }), false);
  assert.equal(shouldOfferItemReview({ amount: 0, items: MULTI_ITEM_PARSED.items }), false);
  assert.equal(shouldOfferItemReview({ amount: 100_000, items: [] }), false);
  assert.equal(shouldOfferItemReview(null), false);
  assert.equal(shouldOfferItemReview({}), false);
});

test("review rows keep only named priced items, checked by default", () => {
  const rows = toReviewItems(MULTI_ITEM_PARSED);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].name, "Nasi Goreng Spesial");
  assert.equal(rows[0].amount, 35_000);
  assert.equal(rows[0].checked, true);
  assert.equal(rows[1].qty, 2);
  assert.equal(rows[1].unitPrice, 5_000);
  assert.ok(rows[0].key.length > 0);
  assert.notEqual(rows[0].key, rows[1].key);
});

test("selected sum only counts checked rows", () => {
  const rows = toReviewItems(MULTI_ITEM_PARSED);
  assert.equal(sumReviewItems(rows), 45_000);
  const unchecked = rows.map((row, i) => (i === 0 ? { ...row, checked: false } : row));
  assert.equal(sumReviewItems(unchecked), 10_000);
  assert.equal(sumReviewItems([]), 0);
});

test("item transactions are built from checked rows with scan context", () => {
  const rows = toReviewItems(MULTI_ITEM_PARSED).map((row, i) =>
    i === 1 ? { ...row, checked: false } : row,
  );
  const date = new Date(2026, 11, 15);
  const inputs = buildItemTransactions(rows, {
    date,
    account: "BCA",
    category: "makan",
    pos: "RESTO SEDERHANA",
    note: "Scan struk: RESTO SEDERHANA · Bayar: Tunai",
  });
  assert.equal(inputs.length, 1);
  assert.equal(inputs[0].name, "Nasi Goreng Spesial");
  assert.equal(inputs[0].amount, 35_000);
  assert.equal(inputs[0].category, "makan");
  assert.equal(inputs[0].account, "BCA");
  assert.equal(inputs[0].pos, "RESTO SEDERHANA");
  assert.equal(inputs[0].date, date);
  assert.match(inputs[0].note, /Tunai/);
});

test("edited row amounts are used as-is and zero amounts are excluded", () => {
  const rows = [
    { key: "a", name: "  AQUA 600ML ", amount: "5000", qty: 1, unitPrice: 5000, checked: true },
    { key: "b", name: "Gratis", amount: 0, qty: 1, unitPrice: 0, checked: true },
    { key: "c", name: "  ", amount: 9999, qty: 1, unitPrice: 9999, checked: true },
  ];
  const inputs = buildItemTransactions(rows, { date: new Date(), account: "", category: "belanja", pos: "", note: "" });
  assert.equal(inputs.length, 1);
  assert.equal(inputs[0].name, "AQUA 600ML");
  assert.equal(inputs[0].amount, 5000);
});

test("row category wins over the shared scan context category", () => {
  const rows = [
    { key: "a", name: "Kopi", amount: 18_000, qty: 1, unitPrice: 18_000, category: "makan", checked: true },
    { key: "b", name: "Bensin", amount: 50_000, qty: 1, unitPrice: 50_000, category: "transport", checked: true },
  ];
  const inputs = buildItemTransactions(rows, {
    date: new Date(),
    account: "",
    category: "belanja",
    pos: "",
    note: "",
  });
  assert.equal(inputs[0].category, "makan");
  assert.equal(inputs[1].category, "transport");
});

test("scan note joins merchant, payment method, and reference", () => {
  assert.equal(
    buildScanItemNote({ merchantName: "INDOMARET", paymentMethod: "QRIS", referenceNumber: "ABC123", note: "" }),
    "Scan struk: INDOMARET · Bayar: QRIS · Ref: ABC123",
  );
  assert.equal(
    buildScanItemNote({ merchantName: "TOKO X", paymentMethod: "Lainnya", referenceNumber: null, note: "Catatan struk" }),
    "Catatan struk",
  );
  assert.equal(buildScanItemNote({ merchantName: "", paymentMethod: "Lainnya", referenceNumber: null, note: "" }), "");
});
