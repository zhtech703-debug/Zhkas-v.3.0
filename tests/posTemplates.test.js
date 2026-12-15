import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  loadPosTemplates,
  mergePosTemplates,
  normalizePosTemplate,
  parseStoredPosTemplates,
  posTemplatesFromTransactions,
  rememberPosTemplate,
} from "../src/lib/posTemplates.js";

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
  };
}

test("pos templates are collected from saved transactions, newest first", () => {
  const transactions = [
    { pos: "Biaya operasional" },
    { pos: "Bensin" },
    { pos: "biaya operasional" },
    { pos: "" },
    { pos: "  Token   listrik " },
    { pos: null },
  ];

  assert.deepEqual(posTemplatesFromTransactions(transactions), [
    "Biaya operasional",
    "Bensin",
    "Token listrik",
  ]);
});

test("stored templates take priority over transaction pos values", () => {
  const merged = mergePosTemplates(
    ["Belanja dapur", "bensin"],
    [{ pos: "Bensin" }, { pos: "Biaya operasional" }],
  );

  assert.deepEqual(merged, ["Belanja dapur", "bensin", "Biaya operasional"]);
});

test("stored template parsing tolerates broken data", () => {
  assert.deepEqual(parseStoredPosTemplates("bukan json"), []);
  assert.deepEqual(parseStoredPosTemplates('{"a":1}'), []);
  assert.deepEqual(parseStoredPosTemplates('[" Bensin ", "", 42, "bensin"]'), [
    "Bensin",
    "42",
  ]);
  assert.deepEqual(parseStoredPosTemplates(null), []);
});

test("remembering a pos puts it first and persists it", () => {
  const storage = fakeStorage();
  rememberPosTemplate("Bensin", storage);
  const next = rememberPosTemplate("  Biaya   operasional ", storage);

  assert.deepEqual(next, ["Biaya operasional", "Bensin"]);
  assert.deepEqual(loadPosTemplates(storage), next);

  // Mengetik ulang pos lama mengembalikannya ke urutan depan, tanpa duplikat.
  assert.deepEqual(rememberPosTemplate("bensin", storage), [
    "bensin",
    "Biaya operasional",
  ]);
});

test("remembered templates are capped", () => {
  const storage = fakeStorage();
  let list = [];
  for (let i = 0; i < 15; i += 1) {
    list = rememberPosTemplate(`Pos ${i}`, storage);
  }
  assert.equal(list.length, 12);
  assert.equal(list[0], "Pos 14");
});

test("empty pos values are never remembered", () => {
  const storage = fakeStorage();
  assert.deepEqual(rememberPosTemplate("   ", storage), []);
  assert.equal(storage.map.size, 0);
  assert.equal(normalizePosTemplate("  a   b "), "a b");
});

test("the form shows pos templates as selectable chips and remembers new ones", () => {
  const src = readFileSync("src/components/AddTransactionSheet.jsx", "utf8");
  assert.match(src, /Sering dipakai/);
  assert.match(src, /visiblePosTemplates\.map/);
  assert.match(src, /onBlur=\{rememberCurrentPos\}/);
  assert.match(src, /mergePosTemplates\(storedPosTemplates, transactions\)/);
});
