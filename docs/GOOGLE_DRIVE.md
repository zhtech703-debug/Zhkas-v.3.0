# Sinkron Google Drive — Panduan Pemilik Proyek

Fitur ini untuk **pemilik proyek ZhKas** (sekali setup). Pengguna akhir cukup
menekan **"Masuk dengan Google"** di aplikasi — mereka tidak perlu Client ID,
Google Cloud Console, atau passphrase.

## Yang perlu dibuat sekali di Google Cloud

1. Buka [Google Cloud Console](https://console.cloud.google.com/) → buat project
   baru (mis. `zhkas`).
2. **Libraries → aktifkan Google Drive API.**
3. **OAuth consent screen**: External, nama aplikasi `ZhKas`, email support =
   email kamu. Scopes yang dipakai aplikasi:
   `https://www.googleapis.com/auth/drive.appdata` (folder privat aplikasi)
   + `openid email profile`. Add scope lewat "Edit app registration" bila diminta.
4. **Credentials → Create OAuth client ID → Web application**
   (nama mis. `ZhKas Web`). Catat **Client ID**-nya — inilah yang dipasang ke app.
5. **Credentials → Create OAuth client ID → Android**:
   - Package name: `com.zhstorelsw.zhkas`
   - SHA-1 certificate fingerprint — tambahkan untuk **setiap** signing key
     yang dipakai merilis APK:
     - Debug (PC development saat ini):
       `50:95:A0:04:37:80:AF:23:44:D1:A8:14:62:F9:60:55:54:A5:24:03`
     - Release keystore kamu (bila sudah ada): ambil dengan
       `keytool -list -v -keystore <keystore-rilis> -alias <alias>`, cari baris `SHA1:`.

## Memasang Client ID ke aplikasi

Client ID Web adalah identitas **publik** (bukan rahasia), aman dipasang di app.
Client **secret tidak pernah** boleh masuk repo/APK — aplikasi tidak memakainya.

Pilih salah satu:

- Environment build (disarankan):

  ```powershell
  $env:VITE_GOOGLE_WEB_CLIENT_ID = "xxxx.apps.googleusercontent.com"
  npm.cmd run build
  ```

- Atau edit konstanta bawaan di `src/lib/googleAuthConfig.js`.

Lalu build + pasang APK seperti biasa. Tanpa Client ID, tombol
"Masuk dengan Google" menampilkan pesan "Sinkron Google belum
dikonfigurasi di build ini" (tidak crash).

## Cara kerja di aplikasi

- **Android (APK)**: plugin native `GoogleDriveAuth` — Credential Manager
  untuk sign-in satu ketuk, AuthorizationClient untuk token `drive.appdata`.
  Popup GIS tidak dipakai karena Google memblokir OAuth di WebView.
- **Web (browser)**: Google Identity Services dengan Client ID yang sama.
- Token akses hanya di memori. Yang disimpan persisten: email/nama/foto,
  mode sinkron (`auto`/`manual`), dan waktu sinkron terakhir.
- Backup disimpan sebagai file JSON di `appDataFolder` Drive
  (`zhkas-backup-YYYY-MM-DD.zhkas`) — tidak terlihat di Drive biasa pengguna.
- Mode **Otomatis**: backup diunggah setelah data berubah (debounce).
  Mode **Saat diperlukan**: hanya saat tombol "Sinkronkan sekarang" ditekan.
- Pulihkan: login dengan akun yang sama di perangkat baru → tawarkan
  pemulihan bila backup cloud lebih baru; daftar backup juga bisa dipulihkan
  manual. File backup lama terenkripsi (dengan passphrase) tetap bisa dibuka.

## Troubleshooting

- `NO_WEB_CLIENT_ID` / pesan "belum dikonfigurasi": `VITE_GOOGLE_WEB_CLIENT_ID`
  kosong saat build web.
- Sign-in Android gagal dengan error provider: SHA-1 signing key APK belum
  terdaftar di Android Client ID, atau package name tidak cocok.
- Consent Drive tidak muncul lagi saat silent: normal — token senyap hanya
  jalan bila consent sudah pernah diberikan; tekan "Masuk dengan Google"
  untuk memicu consent.
