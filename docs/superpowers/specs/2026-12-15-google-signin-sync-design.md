# Desain: Masuk dengan Google + Mode Sinkron untuk Pemula

Tanggal: 2026-12-15 · Status: disetujui pengguna ("lanjut")

## Masalah

Sinkron Drive saat ini tidak ramah pemula:
1. Pengguna harus membuat & menempel Google OAuth Client ID sendiri (BYOC).
2. Login memakai popup GIS di WebView — diblokir Google di APK Android.
3. Sesi hanya di memori; passphrase wajib tiap upload; tidak ada mode otomatis/manual. Restore per-file sebenarnya sudah ada dan dipakai ulang.

## Keputusan (dari diskusi)

- **Satu tombol "Masuk dengan Google"** — sign-in sekaligus "daftar akun" (identitas = akun Google). Tidak ada tempel Client ID untuk pengguna akhir.
- Client ID (Web) milik proyek dipasang di konfigurasi app (`VITE_GOOGLE_WEB_CLIENT_ID` / `src/lib/googleAuthConfig.js`); Client ID Android dibuat pemilik proyek dengan package `com.zhstorelsw.zhkas` + SHA-1 signing key. Client ID bukan rahasia; client secret tidak pernah masuk APK.
- **Mode sync pilihan pengguna**: `auto` (sinkron setelah data berubah, debounce; default untuk login baru) atau `manual` (hanya saat tombol Sinkronkan ditekan). Status terakhir sinkron selalu terlihat.
- **Bisa dipulihkan**: setelah login, bila ada backup cloud lebih baru dari sinkron terakhir, tawarkan pulihkan (Pulihkan/Nanti). Daftar backup lama tetap bisa dipulihkan manual.
- **Passphrase tidak lagi wajib** untuk upload baru (backup di `appDataFolder` yang privat, dilindungi login Google). File lama terenkripsi tetap bisa direstore dengan passphrase (prompt hanya saat membuka file lama itu).
- Token akses hanya di memori. Yang persisten: email/nama/foto, mode, waktu sinkron terakhir. Sesi senyap (silent) dipulihkan native bila consent sudah pernah diberikan.

## Pendekatan teknis

1. **Plugin native baru** `plugins/google-drive-auth/` (pola sama seperti receipt-picker):
   - `AuthorizationClient.authorize()` (play-services-auth) untuk dialog akun sistem + access token scope `drive.appdata + openid + email + profile` sekaligus — diverifikasi dari AAR asli (javap): `authorize()` mengembalikan `AuthorizationResult` berisi token dan akun Google. Credential Manager tidak dipakai: kelas Google-nya tidak ada di artefak credentials 1.3.0/1.6.0 yang terunduh, dan AuthorizationClient sudah mencakup kebutuhan sign-in + izin.
   - Consent adalah `PendingIntent` dari `AuthorizationResult.hasResolution()`, diluncurkan via `startIntentSenderForResult` dengan requestCode terdaftar di anotasi plugin (hasil dibaca di `handleOnActivityResult`). Mode silent menolak menampilkan UI bila consent belum ada (`CONSENT_REQUIRED`).
   - Method JS: `signIn({silent})`, `getAccessToken({silent})`, `signOut()`.
2. **JS `src/lib/cloud.js`**: `signInWithGoogle()` terpadu (native di APK, GIS di web dengan Client ID bawaan; kolom Client ID lama tetap ada di bagian "Lanjutan" sebagai escape hatch BYOC), `ensureAccessToken()`, `uploadCurrentBackup()` (plain, tanpa passphrase).
3. **`src/lib/store.jsx`**: `settings.cloud` tambah `syncMode`, `name`, `photoUrl`. Auto-sync: effect persist mendeteksi perubahan data (snapshot JSON accounts/budgets/transactions/debts) → debounce 8 detik → upload bila mode auto.
4. **`CloudSheet.jsx`**: UI baru — tombol Google besar saat belum masuk; kartu akun + pilihan mode (radio card) + status sync saat sudah masuk; banner tawaran pulihkan; daftar backup tetap ada.
5. **Config & docs**: `googleAuthConfig.js`, `docs/GOOGLE_DRIVE.md` ditulis ulang (panduan pemilik proyek: aktifkan Drive API, buat Web + Android Client ID dengan SHA-1 berikut — debug: `50:95:A0:04:37:80:AF:23:44:D1:A8:14:62:F9:60:55:54:A5:24:03`; tambah SHA-1 baru bila signing key berubah).

## Non-tujuan

- Tidak ada backend/server baru; tidak ada email+password buatan sendiri.
- Tidak ada mode AI/server-side; Gemini tidak terkait fitur ini.
- Release final menunggu Client ID asli dari pemilik proyek dan verifikasi sign-in nyata di device.

## Rollback

Tag `pre-google-auth` (= v1.1.11) dan `v1.1.10-published`, salinan APK di folder rollback lokal. Kembali = checkout tag + rebuild, atau pasang APK cadangan.

## Verifikasi

- `npm test` penuh hijau (helper mode/sinkron + assert UI).
- Build APK terpasang; tanpa Client ID terisi, tombol Masuk menampilkan pesan ramah (bukan crash) dan picker scan tetap berfungsi.
- Sign-in nyata diverifikasi setelah Client ID asli dipasang.
