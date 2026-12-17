# Desain: Scan Multi-Item → Daftar Cek → Banyak Transaksi

Tanggal: 2026-12-17 · Status: disetujui pengguna ("lanjut", adaptasi #1 dari analisis Orwal)

## Masalah

Scan struk saat ini menghasilkan tepat satu transaksi agregat. Untuk struk
dengan banyak baris (minimarket/restoran), pengguna ingin tiap item menjadi
transaksi sendiri setelah dicek — pola "CEK" Orwal.

## Keputusan

- Bila parser menemukan **≥2 item** dan nominal total > 0, sheet menampilkan
  **daftar cek item** (nama & nominal bisa diedit, checkbox per baris):
  - **Simpan N transaksi** — item terpilih dibuat sebagai transaksi terpisah
    (tanggal/kategori/akun dari konteks scan, catatan berisi merchant +
    metode bayar + referensi bila ada).
  - **Pakai total struk saja** — kembali ke alur agregat satu transaksi seperti sekarang.
- Bila item < 2: perilaku lama persis (tanpa regresi untuk BSI/SPBU/struk 1 item).
- Helper murni di `src/lib/scanItems.js` (`shouldOfferItemReview`,
  `toReviewItems`, `sumReviewItems`, `buildItemTransactions`,
  `buildScanItemNote`) agar bisa diuji tanpa UI.
- Selisih jumlah item vs total struk (pajak/diskon/biaya) ditampilkan sebagai
  info, bukan pemblokir.

## Non-tujuan

- Tidak ada input suara/teks cepat (adaptasi #2, terpisah).
- Tidak ada edit kategori per item di versi ini (kategori dari jenis struk).

## Rollback

Tag `pre-scan-multiitems` (= v1.1.13) sebelum perubahan.
