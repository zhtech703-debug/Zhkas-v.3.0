import test from "node:test";
import assert from "node:assert/strict";
import {
  applyTransactionEdit,
  patchTransaction,
} from "../src/lib/transactionEdit.js";

function account(id, bank, balance) {
  return { id, bank, balance };
}

function transaction(overrides = {}) {
  return {
    id: "t1",
    name: "Kopi Kenangan",
    category: "makan",
    amount: 100_000,
    type: "expense",
    date: new Date("2026-12-01T10:00:00"),
    account: "BCA",
    accountId: "a1",
    note: "Iced Americano",
    pos: "",
    status: "Berhasil",
    source: "manual",
    ...overrides,
  };
}

function state(txOverrides = {}, accounts = [account("a1", "BCA", 900_000), account("a2", "Mandiri", 500_000)]) {
  return {
    accounts,
    transactions: [transaction(txOverrides)],
  };
}

function balance(next, id) {
  return next.accounts.find((item) => item.id === id).balance;
}

function edit(previous, patch) {
  const current = previous.transactions.find((item) => item.id === "t1");
  const updated = patchTransaction(current, patch, previous.accounts);
  return { updated, next: applyTransactionEdit(previous, "t1", updated) };
}

test("kategori bisa diganti tanpa mengubah saldo", () => {
  const previous = state();
  const { updated, next } = edit(previous, { category: "belanja" });

  assert.equal(updated.category, "belanja");
  assert.equal(next.transactions[0].category, "belanja");
  assert.equal(balance(next, "a1"), 900_000);
  assert.equal(balance(next, "a2"), 500_000);
});

test("nominal yang diedit menyesuaikan saldo", () => {
  const previous = state();
  const { next } = edit(previous, { amount: 150_000 });

  assert.equal(next.transactions[0].amount, 150_000);
  assert.equal(balance(next, "a1"), 850_000);
});

test("pindah sumber dana memindahkan selisih saldo", () => {
  const previous = state();
  const { updated, next } = edit(previous, { account: "Mandiri" });

  assert.equal(updated.account, "Mandiri");
  assert.equal(updated.accountId, "a2");
  assert.equal(balance(next, "a1"), 1_000_000);
  assert.equal(balance(next, "a2"), 400_000);
});

test("sumber dana dikosongkan mengembalikan saldo", () => {
  const previous = state();
  const { updated, next } = edit(previous, { account: "" });

  assert.equal(updated.account, "");
  assert.equal(updated.accountId, undefined);
  assert.equal(balance(next, "a1"), 1_000_000);
});

test("pemasukan yang diubah jadi pengeluaran membalik arah saldo", () => {
  const previous = state(
    { category: "pemasukan", type: "income", amount: 200_000 },
    [account("a1", "BCA", 1_200_000), account("a2", "Mandiri", 500_000)],
  );
  const { updated, next } = edit(previous, { category: "makan" });

  assert.equal(updated.type, "expense");
  assert.equal(balance(next, "a1"), 800_000);
});

test("pengeluaran yang diubah jadi pemasukan menambah saldo", () => {
  const previous = state();
  const { updated, next } = edit(previous, { category: "pemasukan" });

  assert.equal(updated.type, "income");
  // 900.000 + 100.000 (efek lama dibatalkan) + 100.000 (efek baru) = 1.100.000
  assert.equal(balance(next, "a1"), 1_100_000);
});

test("nama, tanggal, catatan, dan pos ikut berubah", () => {
  const previous = state();
  const { updated, next } = edit(previous, {
    name: "  Kopi Susu  ",
    date: new Date("2026-11-05T09:30:00"),
    note: "  ganti catatan  ",
    pos: "  operasional  ",
  });

  assert.equal(updated.name, "Kopi Susu");
  assert.equal(updated.note, "ganti catatan");
  assert.equal(updated.pos, "operasional");
  assert.equal(next.transactions[0].date.getDate(), 5);
  assert.equal(balance(next, "a1"), 900_000);
});

test("catatan kosong memakai catatan bawaan sesuai jenis", () => {
  const previous = state();
  const { updated } = edit(previous, { note: "   " });
  assert.equal(updated.note, "Pengeluaran dicatat manual");

  const incomeState = state({ category: "pemasukan", type: "income" });
  const incomeEdit = edit(incomeState, { note: "" });
  assert.equal(incomeEdit.updated.note, "Pemasukan dicatat manual");
});

test("nama kosong atau nominal nol ditolak", () => {
  const previous = state();
  assert.equal(patchTransaction(previous.transactions[0], { name: "   " }, previous.accounts), null);
  assert.equal(patchTransaction(previous.transactions[0], { amount: 0 }, previous.accounts), null);
  assert.equal(patchTransaction(previous.transactions[0], { amount: -5000 }, previous.accounts), null);
});

test("kategori yang tidak dikenal ditolak", () => {
  const previous = state();
  assert.equal(
    patchTransaction(previous.transactions[0], { category: "ngawur" }, previous.accounts),
    null,
  );
});

test("tanggal di masa depan ditolak", () => {
  const previous = state();
  const future = new Date();
  future.setDate(future.getDate() + 2);
  assert.equal(
    patchTransaction(previous.transactions[0], { date: future }, previous.accounts),
    null,
  );
});

test("id yang tidak ada tidak mengubah apa pun", () => {
  const previous = state();
  const next = applyTransactionEdit(previous, "tidak-ada", null);
  assert.equal(next, previous);
});

test("daftar transaksi tetap urut dari tanggal terbaru", () => {
  const previous = state();
  previous.transactions.push(
    transaction({ id: "t2", name: "Lama", date: new Date("2026-11-01T08:00:00") }),
  );

  const current = previous.transactions.find((item) => item.id === "t2");
  const updated = patchTransaction(current, { date: new Date("2026-12-10T08:00:00") }, previous.accounts);
  const next = applyTransactionEdit(previous, "t2", updated);

  assert.deepEqual(
    next.transactions.map((item) => item.id),
    ["t2", "t1"],
  );
});
