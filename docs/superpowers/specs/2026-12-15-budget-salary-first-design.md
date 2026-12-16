# Desain: Budget dari Gaji + Pengeluaran Tetap

Tanggal: 2026-12-15 · Status: disetujui pengguna ("lanjut", pendekatan A: perencanaan saja)

## Masalah

Budget saat ini: 6 kategori diisi manual; tombol saran 50/30/20 membaca
`incomeTarget` yang harus diisi dulu di layar Profil terpisah (friction);
tidak ada konsep pengeluaran tetap (KPR/cicilan mobil/etc.) sehingga saran
alokasi menghitung dari gaji penuh dan bisa double-counting.

## Keputusan

- **Alur dari gaji di satu sheet** (`BudgetSheet`): input Gaji per bulan
  (memakai ulang `settings.incomeTarget`, tanpa migrasi), target tabungan %
  (`savingsTargetPercent` yang ada), daftar **pengeluaran tetap** yang bisa
  ditambah/edit/hapus (nama, nominal, kategori pemetaan), lalu budget
  kategori dialokasikan dari **sisa setelah tetap & tabungan**.
- Pengeluaran tetap bersifat **perencanaan**: pembayaran tetap dicatat
  sebagai transaksi biasa (manual/scan) dan terpetakan ke kategori budget
  lewat field kategori per baris tetap. Tidak ada transaksi otomatis.
- Peringatan (non-blocking) bila total budget kategori + tetap > gaji.
- Data baru: `settings.fixedExpenses: [{id, name, amount, category}]`
  (maks 20, tersanitasi di normalizer). Preset sekali ketuk: Cicilan KPR,
  Kredit Mobil, Listrik, Internet, Sekolah, Asuransi.
- Progress per kategori yang ada tidak berubah.

## Rollback

Tag `pre-budget-salary` (= v1.1.12) dibuat sebelum perubahan.
