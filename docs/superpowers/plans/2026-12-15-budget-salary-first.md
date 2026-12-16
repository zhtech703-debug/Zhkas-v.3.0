# Budget Salary-First Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Execution mode: Native (pengguna sudah menyetujui pendekatan di sesi ini).

**Goal:** Atur budget dari gaji bulanan + pengeluaran tetap (KPR/cicilan/dll.) dalam satu sheet sederhana.

**Architecture:** Helper murni di `src/lib/budgetPlan.js` (ringkasan gaji−tetap−tabungan + saran alokasi dari sisa) dan `normalizeFixedExpenses` di `src/lib/backup.js` (dipakai normalizer store & backup). `BudgetSheet` dirombak menjadi salary-first dengan baris tetap yang bisa diedit. Progress kategori lama tidak berubah.

**Tech Stack:** React/Vite, Capacitor (device verify), node --test.

**Spec:** docs/superpowers/specs/2026-12-15-budget-salary-first-design.md

## Global Constraints

- Pengeluaran tetap = perencanaan saja; TIDAK ada transaksi otomatis.
- Field lama `incomeTarget` & `savingsTargetPercent` dipakai ulang (tanpa migrasi).
- Kategori budget tetap 6 kunci yang ada; kategori baris tetap boleh 6 itu + `lainnya`.
- Rollback: tag `pre-budget-salary`. Jangan publish sebelum verifikasi device.

## Review Focus

- Gaji 0 / tetap melebihi gaji: peringatan jelas, simpan tetap boleh, saran tidak negatif.
- Baris tetap kosong/salah ketik angka: tersimpan bersih (nama dipotong, nominal ≥0, maks 20).
- Backup lama tanpa `fixedExpenses`: ter-normalize ke array kosong, data lain utuh.
- Saran "Ikuti 3 bulan" dan reset "Contoh" tetap berfungsi seperti sebelumnya.

---

### Task 1: Helper budgetPlan + normalizer (TDD)

**Files:**
- Create: `src/lib/budgetPlan.js` — `summarizeBudgetPlan({salary, fixedExpenses, savingsPercent}) -> {fixedTotal, savingsAmount, remainder, distributable}`, `suggestCategoryBudgets(distributable)` (needs 62.5% / wants 37.5% lalu split lama, dibulatkan 10rb)
- Modify: `src/lib/backup.js` — export `normalizeFixedExpenses(raw)`
- Test: `tests/budgetPlan.test.js`

- [ ] Tulis test gagal (draft di bawah), jalankan: FAIL.
- [ ] Implementasi minimal, jalankan: PASS.

```js
test("sisa gaji setelah tetap dan tabungan", () => {
  const plan = summarizeBudgetPlan({ salary: 8_000_000, fixedExpenses: [
    { name: "Cicilan KPR", amount: 2_500_000, category: "tagihan" },
    { name: "Kredit Mobil", amount: 1_800_000, category: "transport" },
  ], savingsPercent: 20 });
  assert.equal(plan.fixedTotal, 4_300_000);
  assert.equal(plan.savingsAmount, 1_600_000);
  assert.equal(plan.remainder, 3_700_000);
  assert.equal(plan.distributable, 2_100_000);
});
```

### Task 2: Wiring settings

**Files:**
- Modify: `src/lib/store.jsx` (cleanSettings.fixedExpenses, normalizeSettings pakai helper)
- Modify: `src/data.js` (seedSettings.fixedExpenses = [])
- Modify: `src/lib/backup.js` (normalizeSettings menyertakan fixedExpenses)

- [ ] `npm test` hijau. Backup/restore lama tetap utuh (test existing).

### Task 3: BudgetSheet salary-first

**Files:**
- Modify: `src/components/BudgetSheet.jsx`

- [ ] Section Gaji + Tabungan % di atas; baris pengeluaran tetap (nama/nominal/kategori/hapus + preset + tambah); ringkasan Gaji−Tetap−Tabungan=Sisa; peringatan bila budget+tetap>gaji.
- [ ] Tombol saran baru memakai `summarizeBudgetPlan` + `suggestCategoryBudgets`; tombol "Ikuti 3 bulan" & "Contoh" tetap.
- [ ] Simpan: `updateBudgets` + `updateSettings({incomeTarget, savingsTargetPercent, fixedExpenses})`.

### Task 4: Verifikasi device + rilis

- [ ] `npm test` penuh; build+sync+gradle install.
- [ ] Device: snapshot settings lama → isi gaji 8jt + tetap (preset KPR) → Saran → Simpan → verifikasi localStorage (incomeTarget, fixedExpenses, budgets) → kembalikan snapshot → reload.
- [ ] Bump 1.1.13, salin APK, commit, push, release GitHub, verifikasi ukuran aset. Rollback tag `pre-budget-salary` bila gagal.
