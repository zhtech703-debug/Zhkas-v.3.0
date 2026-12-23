# Tanda Tangan Rilis Android (Keystore)

Panduan lengkap dari keystore sampai APK/AAB rilis bertanda tangan resmi.

## 1. Keystore yang sudah dibuat

| Item | Nilai |
|---|---|
| File keystore | `C:\Users\Administrator\Documents\zhkas-keystore\zhkas-release.p12` (di luar repo) |
| Format | PKCS12 (didukung Android Gradle Plugin & `apksigner`) |
| Alias | `zhkas-release` |
| Store password = key password | `KNMQL17T3PT8RPJoETIV2AR95Ugk` |
| Kunci | RSA 2048-bit, SHA-256, berlaku 30 tahun |
| Fingerprint sertifikat (SHA-256) | `D4:FA:3D:4E:7E:49:82:C8:E2:98:B8:F3:40:84:96:B6:15:40:44:15:71:01:6D:A0:66:47:A8:92:A0:A0:A5:93` |

Nilai secret lengkap (termasuk base64 keystore) tersimpan di
`C:\Users\Administrator\Documents\zhkas-keystore\SECRETS.txt`.

> **PENTING**: keystore + password ini adalah identitas aplikasi Anda.
> Simpan 2 salinan cadangan di tempat aman (mis. flashdisk + cloud pribadi).
> Jika hilang, Anda tidak bisa merilis pembaruan aplikasi yang sama lagi.
> **Jangan pernah commit keystore/password ke git.**

## 2. Tambahkan 4 secret ke GitHub

Repo: `zhtech703-debug/Zhkas-v.3.0` → **Settings → Secrets and variables →
Actions → New repository secret**:

| Nama secret | Isi |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | isi file keystore dalam base64 (ada di `SECRETS.txt`) |
| `ANDROID_KEYSTORE_PASSWORD` | `KNMQL17T3PT8RPJoETIV2AR95Ugk` |
| `ANDROID_KEY_ALIAS` | `zhkas-release` |
| `ANDROID_KEY_PASSWORD` | `KNMQL17T3PT8RPJoETIV2AR95Ugk` |

Alternatif lewat GitHub CLI:

```bash
gh secret set ANDROID_KEYSTORE_BASE64 < keystore.b64
gh secret set ANDROID_KEYSTORE_PASSWORD
gh secret set ANDROID_KEY_ALIAS
gh secret set ANDROID_KEY_PASSWORD
```

## 3. Build rilis

Workflow `.github/workflows/build-android.yml` otomatis:

1. membangun web app (`npm run build`),
2. menyiapkan proyek Capacitor Android,
3. membangun **APK debug** → artifact `zhkas-debug-apk`,
4. **jika 4 secret di atas terisi**: membangun **APK + AAB rilis bertanda
   tangan** → artifact `zhkas-release-apk` dan `zhkas-release-aab`.

Picu dengan push ke `main` atau **Actions → Build Android APK → Run workflow**.

Ambil artifact di tab **Actions** pada run terbaru.

## 4. Instalasi di HP

- APK debug dan APK rilis **tidak bisa dipasang bergantian** di atas satu sama
  lain karena tanda tangannya berbeda.
- Jika di HP masih ada versi debug: **uninstall dulu**, lalu pasang
  `app-release.apk`.
- Play Protect tidak akan memblokir APK rilis bertanda tangan resmi Anda
  (tetap bisa muncul peringatan "aplikasi dari luar Play Store").

## 5. Upload ke Play Store (opsional)

- Gunakan file **AAB** (`zhkas-release-aab`) untuk Play Console.
- Saat mendaftar, aktifkan **Play App Signing**: Google menyimpan kunci
  penandatanganan aplikasi, sedangkan keystore ini menjadi *upload key*.
- Naikkan `versionCode`/`versionName` di proyek Android sebelum tiap rilis.

## 6. Verifikasi tanda tangan

Di mesin dengan Android build-tools:

```bash
apksigner verify --print-certs app-release.apk
```

Fingerprint SHA-256 yang muncul harus sama dengan nilai di tabel atas.

## 7. Regenerasi keystore (hati-hati)

```bash
pip install cryptography
python scripts/generate-release-keystore.py
```

Skrip akan menulis keystore baru + `SECRETS.txt`. Setelah regenerasi, semua
APK lama tidak bisa di-update lagi (tanda tangan berubah) dan secret GitHub
harus diperbarui.
