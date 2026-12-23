# ZhKas Liquid — Demo Preview (bukan build final)

Prototipe interaktif statis untuk menyetujui arah UI, gerak, dan alur **sebelum** membangun aplikasi Android Kotlin penuh. Tidak ada dependensi, tidak ada CDN/network eksternal, dan seluruh data hanya hidup di memori (hilang saat halaman ditutup).

## Jalankan

```powershell
node server.mjs          # http://localhost:4180/
node server.mjs 5000     # port lain
```

Atau buka `index.html` langsung di browser (font lokal tetap termuat via file relatif).

## Yang bisa dicoba

- **Transfer antar rekening** — tombol **+ → Transfer**: pilih **Dari akun** dan **Ke akun** (wajib berbeda). Saldo asal berkurang dan saldo tujuan bertambah secara atomik, transaksi muncul di riwayat kedua rekening, netral di Statistik dan budget, serta efeknya dibalik saat diedit atau dihapus.
- **Beranda** — kartu saldo dengan blob/tetesan liquid, tilt mengikuti kursor, tombol sembunyikan saldo, budget salary-first (rencana saja), transaksi terakhir, kartu akun yang dapat diketuk.
- **Tombol +** — keypad nominal, segmented Pengeluaran/Pemasukan/Transfer, kategori termasuk **Lain-lain** dan **Hutang & Piutang** (routing Hutang/Piutang), template Pos, **Scan Struk** dan **Catat Suara** (simulasi berlabel), sumber dana opsional **"Diatur nanti"**.
- **Aktivitas** — kalender transaksi yang bisa **dilipat jadi satu minggu** (pola Artha Tracker) dengan titik arus kas harian; ketuk tanggal untuk menyaring transaksi hari itu (banner tanggal bisa dihapus). Ada pencarian (termasuk rekening tujuan), filter jenis termasuk Transfer, riwayat per rekening, grup per hari, detail transaksi, ubah kategori, edit, hapus dengan dialog konfirmasi.
- **Statistik** — periode Minggu/Bulan/Tahun dengan angka nyata dari tanggal transaksi contoh (`daysAgo`), donut & rincian kategori (termasuk Lain-lain), arus kas per bucket waktu, insight yang dihitung dari data — tanpa metrik karangan.
- **Pinjaman** — tab khusus di navbar bawah: ringkasan total hutang, total piutang, selisih bersih, dan daftar catatan pinjaman dengan tombol **Edit** / **Catat bayar** (membuat transaksi pembayaran dan mengurangi sisa). Catatan yang sama tetap muncul di halaman Akun.
- **Akun** — kartu dompet dengan **3 desain** (Kaca, Sumi gelap, Washi terang), detail akun + mutasi terbaru, tambah akun, hutang/piutang CRUD + pembayaran, langganan rutin CRUD (pengingat, bukan auto-charge).
- **Pengaturan** — profil & target, budget editor dengan saran 50/30/20 (rencana saja, tidak membuat transaksi), template Pos CRUD, langganan, kunci aplikasi, samarkan saldo, Google Drive (AES-256-GCM, sinkron otomatis, gabung/ganti saat restore), kotak notifikasi (penghitung OTP diblokir), tema gelap/terang, 5 aksen, **level kaca Android** (13+ penuh, 12 frost+rim, 7–11 tint+rim tanpa blur) dan desain kartu dompet.
- **Data** — ekspor Excel/Word/PDF untuk mutasi, rekap bulanan, buku hutang; impor contoh CSV mutasi, rekap kas 6 kolom, dan backup dengan deteksi duplikat (simulasi berlabel).
- **Notifikasi** — kandidat transaksi dapat dicatat menjadi transaksi atau diabaikan. Sheet rapi di layar lipat (tanpa scroll horizontal); tombol **Catat + nominal** selalu terlihat penuh.
- **Mode perangkat lipat** ? tombol **Lipat ? Standar ? Terbuka** di bawah layar. Breakpoint 680px (mirip `WindowSizeClass` di Compose): mode tertutup memakai dock bawah satu kolom; mode terbuka memakai rail navigasi samping dan konten dua kolom. Tombol **Terbuka** selalu memaksa rail samping walau jendela host lebih sempit. Mengikuti resize/orientasi lewat `ResizeObserver`.
- **Navbar & gerak liquid glass** ? navigasi utama berisi 5 tab: Beranda, Aktivitas, Statistik, Pinjaman, dan Akun. **Catat** dipisahkan dari bar menjadi tombol ikon kaca bulat 46px yang melayang di atas ujung kanan navbar (di mode terbuka: di samping bawah rail), tanpa orb/halo dan tanpa label permanen (label tetap ada untuk pembaca layar lewat `aria-label`). Bar memakai kaca bening iOS 26 (Rajo Glass) dengan kedalaman neumorfik halus (referensi widget liquid-neumorphic ui_shawon): interior sangat transparan, blur 0,4px, saturasi 1,88?, rim Fresnel + dispersi tepi sian/amber, catchlight, dan meniskus bawah. Lensa bening di dalam bar dapat **ditekan lalu ditarik lepas bebas 2D** keluar dari bar mengikuti jari (seperti droplet iOS 26) dengan pegas-damper, melebar saat ditekan/diangkat, meregang sesuai kecepatan, kilau spekular yang bergeser mengikuti arah tarikan, dan rubber-band; tab terdekat menyala sebagai target drop saat jari mendekat, lalu lensa snap ke tab tujuan saat dilepas (atau kembali ke tab asal bila dilepas jauh dari bar). Bisa di-scrub horizontal di dock lipat maupun vertikal di rail terbuka. Konten mengalir sampai ke navbar tanpa pita kosong di atasnya; Catat mengambang di pojok kanan atas bar dan padding gulir bawah menjaga kartu terakhir tetap bisa digulir melewatinya. Sheet bawah bisa ditarik dari handle/header untuk menutup dengan pudarnya backdrop, punya pegas masuk, dan modal/toast/segmented/switch berpegas. Kartu kaca punya kilau (sheen) yang mengikuti jari/kursor, hero miring halus, serta geser kiri/kanan antar tab di layar sentuh. Semua menghormati `prefers-reduced-motion`.

## Struktur

```
index.html        kerangka: panel brief, frame ponsel, tombol mode lipat
styles.css        seluruh gaya, token warna, spring motion, tema, layout foldable
js/core.js        ikon, metadata kategori, data contoh, state, helper saldo/transfer
js/screens.js     renderer layar (Beranda, Aktivitas, Statistik, Pinjaman, Akun, Pengaturan)
js/sheets.js      bottom sheet, simulasi scan/suara, dialog konfirmasi
js/actions.js     aksi pengguna & perubahan state
js/main.js        wiring event, ResizeObserver, boot
assets/           font Plus Jakarta Sans (lokal)
server.mjs        server statis tanpa dependensi
```

## Catatan

- Label **Demo Preview** dipertahankan di UI dan README. Ini bukan APK dan bukan ukuran performa build Kotlin.
- Alur yang di build Kotlin memakai layanan Android (Scan Struk/ML Kit, Catat Suara, sinkron Google Drive, ekspor/impor file) di sini **disimulasikan** dan diberi keterangan di UI. Perhitungan saldo, transfer, budget, dan statistik berjalan nyata di state demo.
- Celah versi web yang ditutup di rancangan Kotlin: backup Drive benar-benar terenkripsi + merge, notifikasi tidak disimpan mentah (OTP/promo diblokir di native), Room transaksional (tidak menimpa data kosong), kunci aplikasi/privasi, tanpa WebView/service worker basi, aksesibilitas & error boundary, serta fitur lama tetap lengkap.
- Referensi: [nazrielnr/aol-mobile](https://github.com/nazrielnr/aol-mobile) (Kotlin/Compose, Room/Flow, ML Kit, AGSL liquid glass) dan reel [@ui_shawon](https://www.instagram.com/reel/DhLE5W-zuJJ/) (dark liquid-neumorphic widgets, spring physics).
- Optik navbar mengikuti skill `android-liquid-glass` (arsitektur Rajo Glass / `@rajolabs/glass`): kaca selalu bersebelahan dengan konten yang dibiaskan, preset token `frost 0 · edge 16dp · dispersion 0.45 · shine 0.85 · depth 0.14 · shadow 0.24`, serta fallback Android 13+ (bening penuh) → 12 (frost + rim) → 7–11 (tint + rim tanpa blur).
