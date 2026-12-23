# Migrasi ZhKas ke Kotlin terbaru + UI baru

Status: rencana eksekusi. Basis: aplikasi React 19 + Vite + Capacitor 8, wrapper Android di `android/`.

## Keputusan

- Tetap **Capacitor**; UI tetap di layer web, Android dimodernkan (Kotlin terbaru).
- Sumber desain UI baru: **`preview/kotlin-demo/`** (Wabi glass, navbar kaca bisa ditarik).
- **Semua fitur lama wajib jalan** sebelum rilis.

## Toolchain Android

| Komponen | Versi | Catatan |
| --- | --- | --- |
| Kotlin Gradle Plugin | **2.5.0** | Stabil terbaru (Maven Central, Des 2026). Butuh Gradle 8.14–9.8.1, AGP 8.8.2–9.4.1. |
| Gradle | 8.14.3 | Sudah memenuhi syarat Kotlin 2.5.0. |
| AGP | 8.13.0 | Kompatibel dengan Kotlin 2.5.0. |
| compileSdk / targetSdk | 36 / 36 | Sudah. |
| minSdk | 24 | Sudah. |
| Java / JVM target | **21** | Mengikuti `@capacitor/android` 8.x (`JavaVersion.VERSION_21`). |
| MainActivity | **Kotlin** | `MainActivity.kt` menggantikan `MainActivity.java`. |

Prasyarat build: **JDK 21** + Android SDK. Di mesin ini JDK belum terpasang (`java`/`javac` tidak ditemukan), jadi build Android harus dijalankan dari Android Studio atau setelah `JAVA_HOME` diarahkan ke JDK 21.

Perintah verifikasi:

```powershell
cd android
.\gradlew.bat :app:assembleDebug
```

## Peta desain baru → komponen lama

| Layar preview | Komponen React | Catatan |
| --- | --- | --- |
| Beranda | `src/components/Overview.jsx` | Kartu saldo, quick actions, budget, transaksi terakhir. |
| Aktivitas | `src/components/Transactions.jsx` | Kalender, pencarian, filter, grup harian. |
| Statistik | `src/components/Recap.jsx` | Donut, kategori, arus kas, insight. |
| Pinjaman | `src/components/Debts.jsx` | Ringkasan hutang/piutang + CRUD/pembayaran. |
| Akun | `src/components/Settings.jsx` + `WalletCardSheet` | Preview memisahkan dompet; di app lama dompet ada di Settings. Perlu keputusan: pecah jadi layar Akun sendiri atau tetap gabung. |
| Catat | `src/components/AddTransactionSheet.jsx` | Keypad, kategori, transfer, hutang, scan/suara. |
| Sheet lain | `DetailSheet`, `Import*`, `Export`, `Cloud`, `Subscriptions`, `NotificationInbox`, `Budget`, `RekapKas` | Wajib paritas fitur. |

Tab lama `budgets` tidak ada di navbar (dibuka dari Beranda/Settings). Pada desain baru harus tetap bisa diakses.

## Fase

### Fase 0 — Toolchain Android (dikerjakan)
- Kotlin 2.5.0, JVM 21, MainActivity.kt.
- Sisa: build APK debug di mesin ber-JDK 21 dan pasang di perangkat.

### Fase 1 — Token desain & shell
- Port palet Wabi (`--bg`, `--txt`, `--mut`, `--accent`, glass/rim) sebagai token CSS terpisah, tanpa menghapus tema lama.
- Terapkan tipografi Plus Jakarta Sans dan skala radius/spasi preview.
- Kriteria: semua layar lama tetap tampil, kontras AA kedua tema.

### Fase 2 — Navbar (sudah sebagian)
- Lensa kaca bening bisa ditarik keluar bar, spring-damper, rubber-band, proximity, snap, micro-animation taktil.
- Kriteria: drag horizontal & vertikal, target jelas, keyboard, reduced motion.

### Fase 3–7 — Layar utama satu per satu
Urutan: Beranda → Aktivitas → Statistik → Pinjaman → Akun/Settings.
Setiap layar:
1. Port struktur & gaya preview.
2. Pertahankan seluruh handler/state lama.
3. Uji state loading/empty/error/success.
4. Screenshot sebelum/sesudah.

### Fase 8 — Sheet & form
Add transaction, detail, import CSV/Excel, ekspor PDF/Word/Excel, Drive, langganan, notifikasi, budget, rekap kas, dompet.

### Fase 9 — Regresi & rilis
- Matriks uji: tambah/edit/hapus transaksi, transfer antar rekening, impor Excel 6 kolom, ekspor, backup/restore, OCR, notifikasi, tema/aksen, Android 13/12/7–11, low-RAM, reduced motion.
- Build APK release dengan keystore yang ada (`android/key.properties` bila tersedia).

## Risiko

1. **Tab Akun vs Settings** — preview memisahkan dompet dan pengaturan; app lama menggabungkannya. Perlu keputusan produk sebelum Fase 7.
2. **Paritas fitur** — impor Excel, PDF, Drive, OCR bergantung pada WebView/plugin; jangan diganti saat restyle.
3. **Performa WebView** — kaca berlapis di banyak elemen bisa berat. Batasi glass ke chrome persisten, sediakan tier low-RAM.
4. **Kotlin/JDK** — build tidak bisa diverifikasi di mesin ini sampai JDK 21 tersedia.
5. **Kapasitas** 640 MB Gradle JVM args sudah diatur di `android/gradle.properties`; cocok untuk mesin ini.
