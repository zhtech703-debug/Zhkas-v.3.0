# Quick Entry + Learn + Reminders Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Execution mode: Native (disetujui di sesi ini).

**Goal:** Catat cepat per baris teks, saran kategori dari riwayat + singkatan toko, pengingat pengeluaran tetap, dan periode budget mengikuti hari gajian.

**Architecture:** Lib murni `src/lib/quickEntry.js` (parser baris, harga singkatan, memori kategori, singkatan toko) dan tambahan di `src/lib/budgetPlan.js` (periode gajian, status jatuh tempo). `AddTransactionSheet` memakai daftar cek yang sama untuk scan dan catat cepat. `BudgetSheet` menambah hari gajian + tgl jatuh tempo. `Budgets` menampilkan pengingat dengan tombol Catat yang membuka form terisi (prefill lewat App).

**Tech Stack:** React/Vite, Capacitor (device verify), node --test.

**Spec:** docs/superpowers/specs/2026-12-17-quick-entry-learn-reminders-design.md

## Global Constraints

- Rollback: tag `pre-adaptation-batch2`. Pengeluaran tetap tetap perencanaan (tidak ada auto-transaksi).
- Semua lokal; tidak ada panggilan jaringan baru.
- Builder transaksi item: `row.category` menang atas konteks saat ada.

## Review Focus

- Baris tanpa harga & tanpa riwayat: tampil di daftar cek sebagai nominal 0 (bisa diisi manual), tidak hilang diam-diam.
- Singkatan toko menimpa arti kata biasa: hanya token pertama persis yang diganti.
- Hari gajian 31 → dijepit 28; periode budget tidak pernah kosong/rusak.
- Pengingat "terbayar" hanya dari transaksi pengeluaran dalam periode berjalan yang namanya mengandung nama pos tetap.

---

### Task 1: Lib quickEntry + budgetPlan (TDD)

**Files:**
- Create: `src/lib/quickEntry.js` — `parseQuickPriceToken`, `suggestCategoryForName`, `parseQuickEntryLines`, `normalizeStoreShortcuts`
- Modify: `src/lib/budgetPlan.js` — `getBudgetPeriod(today, paydayDay)`, `fixedDueInfo(fixedExpenses, transactions, today, paydayDay)`
- Modify: `src/lib/backup.js` — `normalizeFixedExpenses` terima `dueDay` (1–28/null)
- Modify: `src/lib/scanItems.js` — `buildItemTransactions` pakai `row.category` bila ada
- Test: `tests/quickEntry.test.js`, tambahan di `tests/budgetPlan.test.js` + `tests/scanItems.test.js`

- [ ] Tulis test gagal, jalankan: FAIL.
- [ ] Implementasi, jalankan: PASS.

### Task 2: Wiring settings (store/data/backup)

- `settings.paydayDay` (clamp 1–28, default 1) dan `settings.storeShortcuts` (helper Task 1) di cleanSettings/seed/normalizeSettings (store + backup).
- `budgetCategories` di store memakai `getBudgetPeriod` untuk hitung spent.

### Task 3: UI sheet transaksi (catat cepat + hint kategori + editor singkatan)

- Panel "Catat cepat": textarea, contoh format, tombol Periksa baris → daftar cek bersama (judul beda, tanpa tombol Pakai total); editor singkatan inline.
- Hint kategori dari memori di bawah field Nama.
- `initialPrefill` prop untuk tombol Catat dari pengingat.

### Task 4: BudgetSheet + Budgets (hari gajian, tgl jatuh tempo, pengingat)

- BudgetSheet: input "Gajian tgl" 1–28; baris tetap ada input dueDay opsional.
- Budgets: kartu pengingat dari `fixedDueInfo` (due-soon/overdue belum tercatat) + tombol Catat → App `txPrefill` → sheet terisi.

### Task 5: Verifikasi device + rilis 1.2.0

- Build+install; uji catat cepat (3 baris → simpan → tx bertambah, lalu bersihkan tx uji), pengingat (dueDay besok → banner → Catat prefill), hari gajian mengubah label periode; snapshot & restore settings uji.
- Bump 1.2.0, commit, push, release GitHub.
