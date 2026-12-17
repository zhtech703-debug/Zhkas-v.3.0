# Desain: Catat Cepat Teks + Belajar dari Pemakaian + Pengingat Tetap/Hari Gajian

Tanggal: 2026-12-17 · Status: disetujui pengguna ("lanjutkan adaptasi rekomendasinya")

## Konteks

Adaptasi dari analisis Orwal (orwal.app/id): pola CATAT (ketik per baris),
BELAJAR (ingat barang/kategori/singkatan toko), BUKU (hari gajian,
rutinitas dengan pengingat jatuh tempo). Scan multi-item sudah selesai di
1.1.14; batch ini melanjutkan tiga adaptasi berikutnya, tetap lokal-first.

## Keputusan

1. **Catat cepat via teks**: panel di sheet transaksi. Satu baris = satu
   transaksi: `kopi 18` (Rp18.000, singkatan ribuan ala Orwal), `bensin 50rb`,
   `1,5jt laptop`, `2x roti 7000`. Baris tanpa harga dicarikan nominal dari
   riwayat nama yang sama. Hasilnya masuk daftar cek yang sama dengan scan
   (bisa dikoreksi sebelum simpan). Input suara ditunda (butuh plugin native).
2. **Belajar dari pemakaian**: kategori disarankan dari riwayat nama yang
   sama (paling sering dipakai) — dipakai di hint form dan pra-isi kategori
   baris catat cepat. **Singkatan toko**: `settings.storeShortcuts`
   (singkatan → nama lengkap + kategori), dikelola dari panel catat cepat,
   diterapkan pada token pertama baris.
3. **Pengingat tetap + hari gajian**: baris pengeluaran tetap dapat
   `dueDay` (1–28, opsional). `settings.paydayDay` (default 1) menggeser
   periode budget (progress kategori dihitung dalam periode gajian, bukan
   bulan kalender). Di layar Budget, item tetap yang jatuh tempo ≤3 hari
   atau lewat tempo dan belum tercatat bulan berjalan ditampilkan sebagai
   pengingat dengan tombol **Catat** (membuka form terisi nama/nominal/
   kategori). Tetap perencanaan: tidak ada transaksi otomatis.

## Batasan

- Rollback: tag `pre-adaptation-batch2` (= 1.1.14).
- Tidak ada server/akun baru; semua lokal seperti sebelumnya.
