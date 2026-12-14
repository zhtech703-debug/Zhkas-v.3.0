// Ekstensi .js eksplisit supaya modul ini juga bisa dijalankan `node --test`.
import { categoryMeta } from "../data.js";

/**
 * Semua kategori yang dikenal aplikasi. Saat mengedit transaksi lama, pengguna
 * boleh memilih kategori mana pun — bukan hanya enam kategori pengeluaran yang
 * dipakai form transaksi baru.
 */
export const EDITABLE_CATEGORIES = Object.keys(categoryMeta);

function endOfToday() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
}

/** Cocokkan nama bank seperti `tagTransactionAccount` di store. */
function matchAccount(accounts, name) {
  const target = String(name ?? "").trim().toLowerCase();
  if (!target) return null;
  return (
    accounts.find((account) => String(account.bank ?? "").trim().toLowerCase() === target) ?? null
  );
}

function defaultNote(type) {
  return type === "income" ? "Pemasukan dicatat manual" : "Pengeluaran dicatat manual";
}

function signedAmount(transaction) {
  return transaction.type === "income" ? transaction.amount : -transaction.amount;
}

/**
 * Terapkan perubahan ke satu transaksi tanpa menyentuh saldo. Mengembalikan
 * `null` bila data hasil edit tidak layak disimpan, supaya pemanggil bisa
 * menampilkan pesan dan tidak menulis data rusak.
 */
export function patchTransaction(transaction, input = {}, accounts = []) {
  if (!transaction) return null;

  const name = String(input.name ?? transaction.name ?? "").trim();
  const amount = Math.round(Number(input.amount ?? transaction.amount));
  const category = String(input.category ?? transaction.category ?? "");
  if (!name || !(amount > 0)) return null;
  if (!categoryMeta[category]) return null;

  const date =
    input.date instanceof Date && !Number.isNaN(input.date.getTime())
      ? input.date
      : transaction.date;
  if (date instanceof Date && date.getTime() > endOfToday().getTime()) return null;

  const type = category === "pemasukan" ? "income" : "expense";
  const accountName =
    input.account !== undefined
      ? String(input.account ?? "").trim()
      : String(transaction.account ?? "").trim();
  const account = matchAccount(accounts, accountName);

  const rawNote =
    input.note !== undefined ? String(input.note ?? "") : String(transaction.note ?? "");
  const note = rawNote.trim() ? rawNote.trim().slice(0, 200) : defaultNote(type);

  const pos =
    input.pos !== undefined
      ? String(input.pos ?? "").trim().slice(0, 60)
      : String(transaction.pos ?? "");

  const next = {
    ...transaction,
    name,
    amount,
    category,
    type,
    date,
    account: account ? account.bank : accountName,
    note,
    pos,
  };

  if (account) next.accountId = account.id;
  else delete next.accountId;

  return next;
}

/**
 * Ganti transaksi `id` dengan versi hasil edit dan sesuaikan saldo kartu:
 * efek lama dibatalkan, efek baru ditambahkan. Nominal, sumber dana, dan jenis
 * transaksi boleh berubah sekaligus tanpa membuat saldo melenceng.
 */
export function applyTransactionEdit(previous, id, updated) {
  if (!previous || !updated) return previous;

  const current = previous.transactions.find((item) => item.id === id);
  if (!current) return previous;

  const deltas = new Map();
  const addEffect = (transaction, factor) => {
    const account = previous.accounts.find(
      (item) =>
        (transaction.accountId && transaction.accountId === item.id) ||
        String(transaction.account ?? "").trim().toLowerCase() ===
          String(item.bank ?? "").trim().toLowerCase(),
    );
    if (!account) return;
    const delta = signedAmount(transaction) * factor;
    deltas.set(account.id, (deltas.get(account.id) ?? 0) + delta);
  };

  addEffect(current, -1);
  addEffect(updated, 1);

  const accounts = previous.accounts.map((account) => {
    const delta = deltas.get(account.id) ?? 0;
    return delta ? { ...account, balance: account.balance + delta } : account;
  });

  return {
    ...previous,
    accounts,
    transactions: previous.transactions
      .map((item) => (item.id === id ? updated : item))
      .sort((a, b) => b.date - a.date),
  };
}
