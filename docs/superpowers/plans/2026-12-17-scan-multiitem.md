# Scan Multi-Item Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Execution mode: Native (disetujui di sesi ini).

**Goal:** Hasil scan dengan ≥2 item menjadi daftar cek yang bisa disimpan sebagai banyak transaksi.

**Architecture:** Helper murni `src/lib/scanItems.js` (review rows, jumlah, builder transaksi). `AddTransactionSheet.runScan` bercabang: item ≥2 → daftar cek + pilihan simpan-item/pakai-total; selain itu alur agregat lama utuh.

**Tech Stack:** React/Vite, Capacitor (device verify bila tersambung), node --test.

**Spec:** docs/superpowers/specs/2026-12-17-scan-multiitem-design.md

## Global Constraints

- Rollback: tag `pre-scan-multiitems`. Item <2 = perilaku lama persis.
- Transaksi item dibuat lewat `addTransaction` per item (bukan import dedupe).
- Jangan publish sebelum verifikasi device atau persetujuan eksplisit pengguna untuk link unduhan.

## Review Focus

- Struk 1 item / tanpa item: tidak ada daftar cek (jalur lama).
- Item tidak dicentang / nominal diedit ke 0: tidak ikut tersimpan.
- Jumlah item ≠ total struk (PPN/diskon): info selisih tampil, simpan tetap jalan.

---

### Task 1: Helper scanItems (TDD)

**Files:**
- Create: `src/lib/scanItems.js`
- Test: `tests/scanItems.test.js`

- [ ] Tulis test gagal, jalankan: FAIL.
- [ ] Implementasi: `shouldOfferItemReview(parsed)`, `toReviewItems(parsed)`, `sumReviewItems(rows)`, `buildItemTransactions(rows, ctx)`, `buildScanItemNote(review)`.
- [ ] Jalankan: PASS.

### Task 2: Wiring sheet

**Files:**
- Modify: `src/components/AddTransactionSheet.jsx` (state scanReview, cabang runScan, seksi daftar cek, handleSaveScanItems, handleUseScanTotal, reset saat sheet dibuka/scan baru)

- [ ] `npm test` hijau penuh.

### Task 3: Verifikasi + rilis

- [ ] Build + sync + gradle install (bila device tersambung); uji dengan struk multi-item (gambar sintetis di PC → push ke Pictures → scan via CDP), bersihkan transaksi uji sesudahnya.
- [ ] Bila device tidak tersambung: commit lokal, bump 1.1.14, push + publish hanya bila pengguna meminta link, dan minta verifikasi dari pengguna.
