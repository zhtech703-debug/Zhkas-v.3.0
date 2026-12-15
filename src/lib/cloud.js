/**
 * Sinkronisasi opsional ke Google Drive (appDataFolder).
 *
 * Masuk akun ("sign-in/daftar") memakai Google: di APK lewat plugin native
 * GoogleDriveAuth (Credential Manager + AuthorizationClient — popup GIS
 * diblokir Google di WebView), di web lewat Google Identity Services.
 * Client ID Web bawaan proyek ada di googleAuthConfig.js; kolom Client ID
 * manual lama hanya menjadi fallback "Lanjutan" (BYOC).
 *
 * Token akses hanya hidup di memori sesi ini dan tidak pernah disimpan ke
 * localStorage. Yang persisten hanyalah profil akun + mode sinkron +
 * waktu sinkron terakhir (di settings.cloud). Tidak ada kredensial bank
 * yang disentuh.
 */

import { buildBackup } from "./backup.js";
import { GOOGLE_WEB_CLIENT_ID } from "./googleAuthConfig.js";

const GIS_SRC = "https://accounts.google.com/gsi/client";
export const GOOGLE_SCOPE =
  "openid email profile https://www.googleapis.com/auth/drive.appdata";

let gisPromise = null;
let tokenClient = null;

export function loadGoogleIdentity() {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Google Identity hanya tersedia di browser."));
  }
  if (window.google?.accounts?.oauth2) return Promise.resolve();

  if (gisPromise) return gisPromise;

  gisPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector("script[data-zhkas-gis]");
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener(
        "error",
        () => reject(new Error("Gagal memuat Google Identity.")),
        { once: true },
      );
      return;
    }

    const script = document.createElement("script");
    script.src = GIS_SRC;
    script.async = true;
    script.defer = true;
    script.dataset.zhkasGis = "1";
    script.onload = () => resolve();
    script.onerror = () => {
      gisPromise = null;
      reject(
        new Error(
          "Gagal memuat Google Identity. Periksa koneksi internet lalu coba lagi.",
        ),
      );
    };
    document.head.appendChild(script);
  });

  return gisPromise;
}

export async function connectGoogle(clientId, options = {}) {
  if (!clientId || !clientId.trim()) {
    throw new Error("Isi Google OAuth Client ID terlebih dahulu.");
  }

  await loadGoogleIdentity();

  return new Promise((resolve, reject) => {
    try {
      tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId.trim(),
        scope: GOOGLE_SCOPE,
        callback: async (response) => {
          if (response.error) {
            reject(
              new Error(
                response.error_description ||
                  "Izin Google ditolak atau dibatalkan.",
              ),
            );
            return;
          }

          const expiresAt =
            Date.now() + Number(response.expires_in || 3600) * 1000;

          try {
            const user = await getUserInfo(response.access_token);
            resolve({
              token: response.access_token,
              expiresAt,
              user,
            });
          } catch (error) {
            reject(error);
          }
        },
        error_callback: (error) => {
          reject(
            new Error(
              error?.message ||
                "Jendela izin Google tidak bisa dibuka. Coba di Chrome.",
            ),
          );
        },
      });

      tokenClient.requestAccessToken({ prompt: options.prompt ?? "consent" });
    } catch (error) {
      reject(
        new Error(
          error?.message ||
            "OAuth Google belum dikonfigurasi untuk alamat aplikasi ini.",
        ),
      );
    }
  });
}

export async function revokeGoogleToken(token) {
  if (!token) return;
  try {
    await loadGoogleIdentity();
    window.google.accounts.oauth2.revoke(token, () => {});
  } catch {
    // Token tetap kedaluwarsa sendiri; kegagalan revoke tidak boleh memblokir UI.
  }
}

export function isTokenFresh(session) {
  return Boolean(
    session?.token && session.expiresAt && session.expiresAt > Date.now() + 30_000,
  );
}

async function getUserInfo(token) {
  const response = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!response.ok) {
    throw new Error("Tidak bisa membaca profil Google. Coba hubungkan ulang.");
  }

  const profile = await response.json();
  return {
    name: profile.name || profile.email || "Akun Google",
    email: profile.email || "",
    photoUrl: profile.picture || "",
  };
}

export async function fetchGoogleUserInfo(token) {
  return getUserInfo(token);
}

const DRIVE_API = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD = "https://www.googleapis.com/upload/drive/v3";

async function driveFetch(token, url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.headers ?? {}),
    },
  });

  if (!response.ok) {
    let message = "";
    try {
      const payload = await response.json();
      message = payload?.error?.message ?? "";
    } catch {
      // Respons bukan JSON.
    }

    if (response.status === 401) {
      throw new Error("Sesi Google berakhir. Hubungkan ulang lalu coba lagi.");
    }
    throw new Error(message || `Google Drive error (${response.status}).`);
  }

  return response;
}

export function buildMultipartBody(metadata, content, boundary) {
  return [
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    JSON.stringify(metadata),
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    content,
    `--${boundary}--`,
    "",
  ].join("\r\n");
}

export async function uploadBackup(token, { fileName, content }) {
  const boundary = `zhkas_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const metadata = {
    name: fileName,
    parents: ["appDataFolder"],
    mimeType: "application/json",
    appProperties: { app: "ZhKas", format: "encrypted-backup" },
  };

  const response = await driveFetch(
    token,
    `${DRIVE_UPLOAD}/files?uploadType=multipart&fields=id,name,modifiedTime,size`,
    {
      method: "POST",
      headers: {
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: buildMultipartBody(metadata, content, boundary),
    },
  );

  return response.json();
}

export async function listBackups(token) {
  const params = new URLSearchParams({
    spaces: "appDataFolder",
    orderBy: "modifiedTime desc",
    pageSize: "50",
    q: "trashed=false",
    fields: "files(id,name,modifiedTime,size)",
  });

  const response = await driveFetch(token, `${DRIVE_API}/files?${params}`);
  const payload = await response.json();
  return Array.isArray(payload.files) ? payload.files : [];
}

export async function downloadBackup(token, fileId) {
  const response = await driveFetch(
    token,
    `${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media`,
  );
  return response.text();
}

export async function deleteBackup(token, fileId) {
  await driveFetch(
    token,
    `${DRIVE_API}/files/${encodeURIComponent(fileId)}`,
    { method: "DELETE" },
  );
}

export function formatCloudSize(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value <= 0) return "—";
  if (value >= 1_048_576) return `${(value / 1_048_576).toFixed(1)} MB`;
  if (value >= 1024) return `${Math.round(value / 1024)} KB`;
  return `${value} B`;
}

export function formatCloudDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(date)
    .replace(":", ".");
}

// --- Masuk dengan Google (akun) + mode sinkron ---

let memorySession = null;
let nativeAuthPlugin = null;
let nativeAuthLoading = null;

async function detectNativeApp() {
  try {
    const { Capacitor } = await import("@capacitor/core");
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

// PENTING: proxy plugin Capacitor tidak boleh melewati Promise adoption
// (return telanjang dari async function memanggil proxy.then() -> error
// "GoogleDriveAuth.then() is not implemented" dan promise menggantung).
// Bungkus dalam objek polos { plugin } — pelajaran dari bug scan v1.1.9.
async function loadNativeAuth() {
  if (!nativeAuthPlugin) {
    if (!nativeAuthLoading) {
      nativeAuthLoading = (async () => {
        const { registerPlugin } = await import("@capacitor/core");
        return { plugin: registerPlugin("GoogleDriveAuth") };
      })().catch((error) => {
        nativeAuthLoading = null;
        throw error;
      });
    }
    const loaded = await nativeAuthLoading;
    nativeAuthPlugin = loaded.plugin;
  }
  return { plugin: nativeAuthPlugin };
}

function normalizeNativeSession(res, fallbackUser = {}) {
  const expiresIn = Number(res?.expiresInSeconds || 3600);
  const email = String(res?.email || fallbackUser.email || "");
  return {
    token: String(res?.accessToken || ""),
    expiresAt: Date.now() + expiresIn * 1000,
    user: {
      name: String(res?.name || fallbackUser.name || email || "Akun Google"),
      email,
      photoUrl: String(res?.photoUrl || fallbackUser.photoUrl || ""),
    },
  };
}

/** Mode sinkron: "auto" hanya bila dipilih eksplisit; sisanya manual. */
export function normalizeSyncMode(value) {
  return value === "auto" ? "auto" : "manual";
}

export function isCloudSignedIn(cloud) {
  return Boolean(String(cloud?.email || "").trim());
}

function toEpochMs(value) {
  if (value === null || value === undefined || value === "") return 0;
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  const t = Date.parse(String(value));
  return Number.isNaN(t) ? 0 : t;
}

/** Tawarkan pulihkan bila backup cloud lebih baru dari sinkron terakhir perangkat ini. */
export function shouldOfferRestore(latestBackupTime, cloud) {
  const latest = toEpochMs(latestBackupTime);
  if (!latest) return false;
  const last = toEpochMs(cloud?.lastSyncAt);
  return last === 0 || latest > last;
}

/**
 * Masuk dengan Google (sign-in = daftar akun sekaligus).
 * Native: plugin GoogleDriveAuth. Web: GIS dengan Client ID bawaan
 * (atau legacyClientId dari pengaturan lanjutan bila bawaan kosong).
 */
export async function signInWithGoogle(options = {}) {
  const legacyClientId = String(options.legacyClientId || "").trim();
  const webClientId = GOOGLE_WEB_CLIENT_ID || legacyClientId;
  if (!webClientId) {
    throw new Error("Sinkron Google belum dikonfigurasi di build ini.");
  }

  if (await detectNativeApp()) {
    const { plugin } = await loadNativeAuth();
    const res = await plugin.signIn({ webClientId, silent: false });
    memorySession = normalizeNativeSession(res);
    if (!memorySession.token) {
      throw new Error("Gagal masuk dengan Google. Coba lagi.");
    }
    if (!memorySession.user.email) {
      try {
        const info = await getUserInfo(memorySession.token);
        memorySession.user = {
          name: info.name || memorySession.user.name,
          email: info.email || "",
          photoUrl: info.photoUrl || memorySession.user.photoUrl,
        };
      } catch {
        // Profil dari token tetap dipakai; email bisa dilengkapi nanti.
      }
    }
    return memorySession;
  }

  const result = await connectGoogle(webClientId);
  memorySession = {
    token: result.token,
    expiresAt: result.expiresAt,
    user: {
      name: result.user?.name || "Akun Google",
      email: result.user?.email || "",
      photoUrl: result.user?.photoUrl || "",
    },
  };
  return memorySession;
}

/**
 * Dapatkan access token: dari memori bila masih segar, bila tidak minta
 * senyap ke native (AuthorizationClient tanpa UI bila consent sudah ada)
 * atau GIS senyap di web. Melempar error ramah bila perlu login manual.
 */
export async function ensureAccessToken(cloudSettings = {}) {
  if (isTokenFresh(memorySession)) return memorySession.token;

  if (await detectNativeApp()) {
    const { plugin } = await loadNativeAuth();
    const res = await plugin.getAccessToken({ silent: true });
    memorySession = normalizeNativeSession(res, memorySession?.user || cloudSettings);
    if (!memorySession.token) {
      throw new Error("Sesi Google berakhir. Buka menu Sinkronisasi untuk menghubungkan ulang.");
    }
    return memorySession.token;
  }

  const webClientId = GOOGLE_WEB_CLIENT_ID || String(cloudSettings.clientId || "").trim();
  if (!webClientId) {
    throw new Error("Sinkron Google belum dikonfigurasi di build ini.");
  }
  const result = await connectGoogle(webClientId, { prompt: "" });
  memorySession = {
    token: result.token,
    expiresAt: result.expiresAt,
    user: {
      name: result.user?.name || cloudSettings.name || "Akun Google",
      email: result.user?.email || cloudSettings.email || "",
      photoUrl: result.user?.photoUrl || cloudSettings.photoUrl || "",
    },
  };
  return memorySession.token;
}

/** Putuskan akun: cabut token dan bersihkan keadaan kredensial native. */
export async function signOutGoogle() {
  const token = memorySession?.token || "";
  memorySession = null;
  try {
    if (await detectNativeApp()) {
      const { plugin } = await loadNativeAuth();
      await plugin.signOut();
    }
  } catch {
    // Pembersihan best-effort; sesi lokal tetap dianggap putus.
  }
  if (token) {
    try {
      await revokeGoogleToken(token);
    } catch {
      // Token kedaluwarsa sendiri.
    }
  }
}

/** Unggah backup polos (tanpa passphrase) dari data aplikasi saat ini. */
export async function uploadCurrentBackup(token, parts) {
  const payload = buildBackup(parts);
  const fileName = `zhkas-backup-${new Date().toISOString().slice(0, 10)}.zhkas`;
  return uploadBackup(token, { fileName, content: JSON.stringify(payload) });
}
