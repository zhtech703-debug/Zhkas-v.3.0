# Google Sign-In + Mode Sinkron Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Execution mode chosen by user: Native (implemented in this session after "lanjut").

**Goal:** Pengguna awam bisa "Masuk dengan Google" satu ketuk (tanpa tempel Client ID), memilih sinkron Otomatis atau Saat Diperlukan, dan memulihkan data dari cloud di perangkat baru.

**Architecture:** Plugin Capacitor lokal baru `GoogleDriveAuth` (AuthorizationClient untuk dialog akun + token `drive.appdata`; kelas Google di artefak Credential Manager baru terbukti tidak ada — diverifikasi dari AAR, jadi Credential Manager tidak dipakai) dipakai di APK; jalur GIS lama tetap untuk web. `cloud.js` menjadi lapisan terpadu (sign-in, token senyap, upload backup polos, helper mode). `store.jsx` memicu auto-sync terdebounce saat data berubah. `CloudSheet` dirombak menjadi UI pemula: tombol Google, kartu akun, radio mode, status, tawaran pulihkan.

**Tech Stack:** React/Vite, Capacitor 8, Authorization API (play-services-auth 21.2.0), Drive v3 appDataFolder REST, node --test.

**Spec:** docs/superpowers/specs/2026-12-15-google-signin-sync-design.md

## Global Constraints

- Token akses hanya di memori; yang persisten di `settings.cloud`: `clientId` (legacy), `email`, `name`, `photoUrl`, `syncMode` (`auto`|`manual`), `lastSyncAt`.
- Scope Drive hanya `https://www.googleapis.com/auth/drive.appdata` + `openid email profile`. Client secret TIDAK PERNAH masuk repo/APK.
- Upload baru polos (tanpa passphrase); restore file lama terenkripsi tetap didukung (prompt passphrase hanya untuk file itu).
- Proxy plugin Capacitor tidak boleh melewati Promise adoption (bungkus `{plugin}`) — pelajaran dari bug v1.1.9.
- Rollback: tag `pre-google-auth` (v1.1.11) + APK cadangan di folder rollback lokal. Jangan publish release sebelum Client ID asli terpasang & sign-in nyata terverifikasi.

## Review Focus

- Tanpa Client ID terkonfigurasi: tombol Masuk menampilkan pesan ramah, bukan crash/hang.
- Consent AuthorizationClient belum pernah diberikan: mode silent TIDAK memunculkan UI tak terduga; manual sign-in yang menampilkan consent.
- Auto-sync tidak loop: update `lastSyncAt` setelah upload tidak memicu upload berikutnya.
- Ganti akun (sign-in dengan Gmail lain): data lokal tidak terhapus; penawaran pulihkan hanya dari akun aktif.
- Restore file lama terenkripsi rusak/salah passphrase: pesan jelas, data lokal utuh.

---

### Task 1: Plugin native GoogleDriveAuth + konfigurasi Client ID

**Files:**
- Create: `plugins/google-drive-auth/package.json` (pola receipt-picker)
- Create: `plugins/google-drive-auth/android/build.gradle` (namespace `com.zhkas.googledriveauth`, deps credentials 1.3.0 + play-services-auth)
- Create: `plugins/google-drive-auth/android/src/main/java/com/zhkas/googledriveauth/GoogleDriveAuthPlugin.java`
- Create: `plugins/google-drive-auth/android/src/main/AndroidManifest.xml` (minimal)
- Create: `src/lib/googleAuthConfig.js` — `GOOGLE_WEB_CLIENT_ID` dari `VITE_GOOGLE_WEB_CLIENT_ID`, `hasGoogleWebClientId()`
- Modify: `package.json` — tambah `"google-drive-auth": "file:plugins/google-drive-auth"`

**Interfaces:**
- Produces JS plugin `GoogleDriveAuth` dengan: `signIn({webClientId, silent}) -> {accessToken, expiresInSeconds, email, name, givenName, photoUrl, idToken}`, `getAccessToken({silent}) -> {accessToken, expiresInSeconds}`, `signOut() -> {ok}`. Error ber-code: `NO_WEB_CLIENT_ID`, `CONSENT_REQUIRED`, `SIGN_IN_FAILED`, `CANCELLED`.

- [ ] Tulis plugin Java: Credential Manager `getCredential` (blocking, background thread) dengan `GetGoogleIdOption.Builder().setServerClientId(webClientId).setFilterByAuthorizedAccounts(silent)`; parse `GoogleIdTokenCredential` (displayName/givenName/profilePictureUri/idToken); email dari payload JWT idToken (display saja).
- [ ] AuthorizationClient: `Identity.getAuthorizationClient(ctx).requestAuthorization(AuthorizationRequest.Builder().setRequestedScopes(drive.appdata, openid, email, profile).build())` via `Tasks.await`; bila `hasPendingIntent()` dan !silent → launch di UI thread via `startActivityForResult(call, intent, "handleConsentResult")` + `@ActivityCallback` (pola ReceiptPicker final); bila silent → reject `CONSENT_REQUIRED`.
- [ ] `signOut`: `clearCredentialState` (blocking) — abaikan error, resolve ok.
- [ ] `npx cap sync android` harus mendaftarkan plugin (cek `android/capacitor.settings.gradle` + logcat "Registering plugin instance: GoogleDriveAuth" saat app jalan).

### Task 2: Lapisan cloud terpadu + helper mode (TDD)

**Files:**
- Modify: `src/lib/cloud.js`
- Test: `tests/cloudSync.test.js` (baru)

**Interfaces:**
- Consumes: plugin Task 1; `GOOGLE_WEB_CLIENT_ID` config.
- Produces: `signInWithGoogle({legacyClientId}?)`, `ensureAccessToken(cloudSettings)`, `signOutGoogle(token?)`, `uploadCurrentBackup(token, parts)` (buildBackup polos via backup.js), `normalizeSyncMode(v)`, `isCloudSignedIn(cloud)`, `shouldOfferRestore(newestModifiedTime, cloud)`.

- [ ] Tulis test gagal untuk `normalizeSyncMode` (auto/manual/default manual), `isCloudSignedIn`, `shouldOfferRestore` (cloud lebih baru dari lastSyncAt && belum pernah sinkron -> true; sama -> false; null -> false).
- [ ] Jalankan test: FAIL (fungsi belum ada).
- [ ] Implementasi di cloud.js: loader plugin native dengan pola anti-adoption `{plugin}`; `signInWithGoogle` memilih native bila `Capacitor.isNativePlatform()` else GIS `connectGoogle(bundledId || legacyClientId)`; simpan token sesi di variabel modul; `ensureAccessToken` (memori segar -> pakai; native silent; web GIS prompt:"").
- [ ] Jalankan test: PASS. Commit terpisah per task bila perlu.

### Task 3: Settings + auto-sync di store

**Files:**
- Modify: `src/lib/store.jsx` (cleanSettings.cloud, serialize cloud, persist effect)
- Modify: `src/lib/backup.js` (normalize cloud: syncMode/name/photoUrl)

**Interfaces:**
- Consumes: `ensureAccessToken`, `uploadCurrentBackup` (Task 2).
- Produces: `settings.cloud.syncMode`, auto-sync debounce 8s setelah perubahan data saat mode auto & sudah masuk.

- [ ] Tambah field ke cleanSettings + serialize + backup normalize (default `syncMode:"manual"` untuk akun lama; UI memilih auto saat login baru).
- [ ] Persist effect: snapshot JSON data (accounts/budgets/transactions/debts) di ref; bila berubah dan mode auto dan email terisi -> jadwalkan sync (clearTimeout + setTimeout 8000); sync sukses -> updateSettings lastSyncAt (tidak memicu loop karena dataJson sama).
- [ ] Gagal sync senyap: tidak mengubah data; status terlihat di CloudSheet dari lastSyncAt.

### Task 4: UI CloudSheet untuk pemula

**Files:**
- Modify: `src/components/CloudSheet.jsx`

**Interfaces:**
- Consumes: Task 2 (`signInWithGoogle`, `ensureAccessToken`, `uploadCurrentBackup`, daftar/restore lama dari cloud.js).

- [ ] Belum masuk: tombol besar "Masuk dengan Google" (logo G multicolor inline), teks cakupan singkat; tidak ada input Client ID di permukaan utama (pindah ke `<details>` "Lanjutan").
- [ ] Sudah masuk: kartu akun (foto/inisial, nama, email, "Terakhir sinkron …"), radio mode Otomatis/Saat Diperlukan, tombol "Sinkronkan sekarang", "Putuskan".
- [ ] Setelah login: muat daftar backup; bila `shouldOfferRestore` -> banner tawaran Pulihkan/Nanti yang memakai alur restore lama.
- [ ] Hapus field passphrase upload; prompt passphrase hanya untuk restore file terenkripsi lama (alur lama dipertahankan).

### Task 5: Dokumentasi pemilik proyek + verifikasi

**Files:**
- Create: `docs/GOOGLE_DRIVE.md` — langkah Google Cloud Console (enable Drive API; consent screen External; Web Client ID; Android Client ID `com.zhstorelsw.zhkas` + SHA-1 debug `50:95:A0:04:37:80:AF:23:44:D1:A8:14:62:F9:60:55:54:A5:24:03` + SHA-1 signing key rilis bila ada), pasang `VITE_GOOGLE_WEB_CLIENT_ID`, rebuild.
- Test: `npm test` penuh hijau.

- [ ] Build web + cap sync + gradle installDebug.
- [ ] Device: app jalan, plugin GoogleDriveAuth terdaftar di logcat, sheet Sinkronisasi menampilkan tombol Google; tanpa Client ID -> pesan ramah konfigurasi (bukan crash); picker scan tetap bekerja.
- [ ] Commit lokal (tanpa push/release) sampai Client ID asli dipasang & sign-in nyata diverifikasi bersama pengguna.

## Self-Review

- Spec coverage: sign-in satu ketuk (T1+T2+T4), mode auto/manual (T2 helper + T3 trigger + T4 pilihan), pulihkan (T4 banner + alur lama), passphrase opsional (T2/T4), config Client ID (T1/T5), rollback (tag `pre-google-auth` sudah dibuat sebelum plan ini). Tidak ada gap.
- Type consistency: nama method plugin (`signIn/getAccessToken/signOut`), field settings (`syncMode/name/photoUrl/email/lastSyncAt`) konsisten di semua task.
- Review Focus terpetakan: tanpa Client ID (T5 smoke), consent silent (T1), loop auto-sync (T3 guard dataJson), ganti akun (T4 signOut bersihkan sesi), restore lama (T4 alur lama dipertahankan).
