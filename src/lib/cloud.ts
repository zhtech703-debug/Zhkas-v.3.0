/**
 * Sinkronisasi Google Drive (appDataFolder) untuk ZhKas v3.
 *
 * - APK Android: plugin native GoogleDriveAuth (AuthorizationClient /
 *   Play Services). Popup GIS diblokir Google di WebView.
 * - Web: Google Identity Services (token client).
 *
 * Token akses hanya hidup di memori sesi ini dan tidak pernah ditulis ke
 * localStorage. Yang tersimpan hanya profil akun + mode sinkron + waktu
 * sinkron terakhir di `settings.cloud`.
 */
import { GOOGLE_WEB_CLIENT_ID } from './googleAuthConfig';
import {
  AppSettings,
  BankAccount,
  BudgetCategoryKey,
  CloudSettings,
  DebtItem,
  NotificationCandidate,
  NotificationRule,
  PosTemplate,
  SubscriptionItem,
  TransactionItem,
  UserProfile,
} from '../data/zhkasData';

const GIS_SRC = 'https://accounts.google.com/gsi/client';
export const GOOGLE_SCOPE =
  'openid email profile https://www.googleapis.com/auth/drive.appdata';

export interface GoogleUser {
  name: string;
  email: string;
  photoUrl: string;
}

export interface GoogleSession {
  token: string;
  expiresAt: number;
  user: GoogleUser;
}

export interface DriveBackupFile {
  id: string;
  name: string;
  modifiedTime?: string;
  size?: string;
}

interface GoogleOAuth2 {
  initTokenClient(config: {
    client_id: string;
    scope: string;
    callback: (response: {
      access_token?: string;
      expires_in?: number;
      error?: string;
      error_description?: string;
    }) => void;
    error_callback?: (error: { message?: string }) => void;
  }): { requestAccessToken(options?: { prompt?: string }): void };
  revoke(token: string, done?: () => void): void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleOAuth2;
      };
    };
  }
}

let gisPromise: Promise<void> | null = null;
let tokenClient: ReturnType<GoogleOAuth2['initTokenClient']> | null = null;

export function loadGoogleIdentity(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Identity hanya tersedia di browser.'));
  }
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (gisPromise) return gisPromise;

  gisPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-zhkas-gis]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('Gagal memuat Google Identity.')),
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SRC;
    script.async = true;
    script.defer = true;
    script.dataset.zhkasGis = '1';
    script.onload = () => resolve();
    script.onerror = () => {
      gisPromise = null;
      reject(
        new Error('Gagal memuat Google Identity. Periksa koneksi internet lalu coba lagi.')
      );
    };
    document.head.appendChild(script);
  });

  return gisPromise;
}

export async function connectGoogle(
  clientId: string,
  options: { prompt?: string } = {}
): Promise<GoogleSession> {
  if (!clientId || !clientId.trim()) {
    throw new Error('Google OAuth Client ID belum dikonfigurasi di build ini.');
  }

  await loadGoogleIdentity();

  return new Promise((resolve, reject) => {
    try {
      tokenClient = window.google!.accounts!.oauth2!.initTokenClient({
        client_id: clientId.trim(),
        scope: GOOGLE_SCOPE,
        callback: async (response) => {
          if (response.error) {
            reject(
              new Error(
                response.error_description || 'Izin Google ditolak atau dibatalkan.'
              )
            );
            return;
          }
          const accessToken = String(response.access_token || '');
          if (!accessToken) {
            reject(new Error('Google tidak mengembalikan token akses. Coba lagi.'));
            return;
          }
          const expiresAt = Date.now() + Number(response.expires_in || 3600) * 1000;
          try {
            const user = await getUserInfo(accessToken);
            resolve({ token: accessToken, expiresAt, user });
          } catch (error) {
            reject(error);
          }
        },
        error_callback: (error) => {
          reject(
            new Error(
              error?.message || 'Jendela izin Google tidak bisa dibuka. Coba di Chrome.'
            )
          );
        },
      });
      tokenClient.requestAccessToken({ prompt: options.prompt ?? 'consent' });
    } catch (error) {
      const err = error as { message?: string };
      reject(
        new Error(
          err?.message || 'OAuth Google belum dikonfigurasi untuk alamat aplikasi ini.'
        )
      );
    }
  });
}

export async function revokeGoogleToken(token: string): Promise<void> {
  if (!token) return;
  try {
    await loadGoogleIdentity();
    window.google?.accounts?.oauth2?.revoke(token, () => {});
  } catch {
    // Token tetap kedaluwarsa sendiri; kegagalan revoke tidak memblokir UI.
  }
}

export function isTokenFresh(session: GoogleSession | null): boolean {
  return Boolean(
    session?.token && session.expiresAt && session.expiresAt > Date.now() + 30_000
  );
}

/** Apakah sesi Google di memori masih berlaku (tanpa memicu prompt login). */
export function hasActiveSession(): boolean {
  return isTokenFresh(memorySession);
}

async function getUserInfo(token: string): Promise<GoogleUser> {
  const response = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    throw new Error('Tidak bisa membaca profil Google. Coba hubungkan ulang.');
  }
  const profile = (await response.json()) as {
    name?: string;
    email?: string;
    picture?: string;
  };
  return {
    name: profile.name || profile.email || 'Akun Google',
    email: profile.email || '',
    photoUrl: profile.picture || '',
  };
}

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

async function driveFetch(
  token: string,
  url: string,
  options: RequestInit = {}
): Promise<Response> {
  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.headers ?? {}),
    },
  });

  if (!response.ok) {
    let message = '';
    try {
      const payload = (await response.json()) as { error?: { message?: string } };
      message = payload?.error?.message ?? '';
    } catch {
      // Respons bukan JSON.
    }
    if (response.status === 401) {
      throw new Error('Sesi Google berakhir. Hubungkan ulang lalu coba lagi.');
    }
    throw new Error(message || `Google Drive error (${response.status}).`);
  }
  return response;
}

export function buildMultipartBody(
  metadata: Record<string, unknown>,
  content: string,
  boundary: string
): string {
  return [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    content,
    `--${boundary}--`,
    '',
  ].join('\r\n');
}

export async function uploadBackup(
  token: string,
  payload: { fileName: string; content: string }
): Promise<DriveBackupFile> {
  const boundary = `zhkas_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const metadata = {
    name: payload.fileName,
    parents: ['appDataFolder'],
    mimeType: 'application/json',
    appProperties: { app: 'ZhKas', format: 'backup-json' },
  };

  const response = await driveFetch(
    token,
    `${DRIVE_UPLOAD}/files?uploadType=multipart&fields=id,name,modifiedTime,size`,
    {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body: buildMultipartBody(metadata, payload.content, boundary),
    }
  );
  return (await response.json()) as DriveBackupFile;
}

export async function listBackups(token: string): Promise<DriveBackupFile[]> {
  const params = new URLSearchParams({
    spaces: 'appDataFolder',
    orderBy: 'modifiedTime desc',
    pageSize: '50',
    q: 'trashed=false',
    fields: 'files(id,name,modifiedTime,size)',
  });
  const response = await driveFetch(token, `${DRIVE_API}/files?${params}`);
  const payload = (await response.json()) as { files?: DriveBackupFile[] };
  return Array.isArray(payload.files) ? payload.files : [];
}

export async function downloadBackup(token: string, fileId: string): Promise<string> {
  const response = await driveFetch(
    token,
    `${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media`
  );
  return response.text();
}

export async function deleteBackup(token: string, fileId: string): Promise<void> {
  await driveFetch(token, `${DRIVE_API}/files/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
  });
}

export function formatCloudSize(bytes: unknown): string {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value <= 0) return '—';
  if (value >= 1_048_576) return `${(value / 1_048_576).toFixed(1)} MB`;
  if (value >= 1024) return `${Math.round(value / 1024)} KB`;
  return `${value} B`;
}

export function formatCloudDate(value: unknown): string {
  if (!value) return '—';
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
    .format(date)
    .replace(':', '.');
}

// ---- Sesi Google (memori saja) + plugin native ----

let memorySession: GoogleSession | null = null;
let nativeAuthPlugin: { signIn: Function; getAccessToken: Function; signOut: Function } | null =
  null;
let nativeAuthLoading: Promise<{
  plugin: { signIn: Function; getAccessToken: Function; signOut: Function };
}> | null = null;

async function detectNativeApp(): Promise<boolean> {
  try {
    const { Capacitor } = await import('@capacitor/core');
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

// Proxy plugin Capacitor tidak boleh dikembalikan telanjang dari async function
// (Promise adoption memanggil proxy.then() yang tidak diimplementasikan).
async function loadNativeAuth() {
  if (!nativeAuthPlugin) {
    if (!nativeAuthLoading) {
      nativeAuthLoading = (async () => {
        const { registerPlugin } = await import('@capacitor/core');
        return { plugin: registerPlugin('GoogleDriveAuth') as unknown as typeof nativeAuthPlugin & object };
      })().catch((error) => {
        nativeAuthLoading = null;
        throw error;
      });
    }
    const loaded = await nativeAuthLoading;
    nativeAuthPlugin = loaded.plugin;
  }
  return { plugin: nativeAuthPlugin! };
}

function normalizeNativeSession(
  res: Record<string, unknown>,
  fallbackUser: Partial<GoogleUser> = {}
): GoogleSession {
  const expiresIn = Number(res?.expiresInSeconds || 3600);
  const email = String(res?.email || fallbackUser.email || '');
  return {
    token: String(res?.accessToken || ''),
    expiresAt: Date.now() + expiresIn * 1000,
    user: {
      name: String(res?.name || fallbackUser.name || email || 'Akun Google'),
      email,
      photoUrl: String(res?.photoUrl || fallbackUser.photoUrl || ''),
    },
  };
}

export function normalizeSyncMode(value: unknown): CloudSettings['syncMode'] {
  return value === 'auto' ? 'auto' : 'manual';
}

export function isCloudSignedIn(cloud: Partial<CloudSettings> | undefined): boolean {
  return Boolean(String(cloud?.email || '').trim());
}

function toEpochMs(value: unknown): number {
  if (value === null || value === undefined || value === '') return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const t = Date.parse(String(value));
  return Number.isNaN(t) ? 0 : t;
}

export function shouldOfferRestore(
  latestBackupTime: unknown,
  cloud: Partial<CloudSettings> | undefined
): boolean {
  const latest = toEpochMs(latestBackupTime);
  if (!latest) return false;
  const last = toEpochMs(cloud?.lastSyncAt);
  return last === 0 || latest > last;
}

export async function signInWithGoogle(
  options: { legacyClientId?: string } = {}
): Promise<GoogleSession> {
  const legacyClientId = String(options.legacyClientId || '').trim();
  const webClientId = GOOGLE_WEB_CLIENT_ID || legacyClientId;
  if (!webClientId) {
    throw new Error('Sinkron Google belum dikonfigurasi di build ini.');
  }

  if (await detectNativeApp()) {
    const { plugin } = await loadNativeAuth();
    const res = (await plugin.signIn({ webClientId, silent: false })) as Record<
      string,
      unknown
    >;
    memorySession = normalizeNativeSession(res);
    if (!memorySession.token) {
      throw new Error('Gagal masuk dengan Google. Coba lagi.');
    }
    if (!memorySession.user.email) {
      try {
        const info = await getUserInfo(memorySession.token);
        memorySession.user = {
          name: info.name || memorySession.user.name,
          email: info.email || '',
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
      name: result.user?.name || 'Akun Google',
      email: result.user?.email || '',
      photoUrl: result.user?.photoUrl || '',
    },
  };
  return memorySession;
}

export async function ensureAccessToken(
  cloudSettings: Partial<CloudSettings> = {}
): Promise<string> {
  if (isTokenFresh(memorySession)) return memorySession!.token;

  if (await detectNativeApp()) {
    const { plugin } = await loadNativeAuth();
    const res = (await plugin.getAccessToken({ silent: true })) as Record<
      string,
      unknown
    >;
    memorySession = normalizeNativeSession(res, memorySession?.user || cloudSettings);
    if (!memorySession.token) {
      throw new Error(
        'Sesi Google berakhir. Buka menu Sinkronisasi untuk menghubungkan ulang.'
      );
    }
    return memorySession.token;
  }

  const webClientId = GOOGLE_WEB_CLIENT_ID || String(cloudSettings.clientId || '').trim();
  if (!webClientId) {
    throw new Error('Sinkron Google belum dikonfigurasi di build ini.');
  }
  const result = await connectGoogle(webClientId, { prompt: '' });
  memorySession = {
    token: result.token,
    expiresAt: result.expiresAt,
    user: {
      name: result.user?.name || cloudSettings.name || 'Akun Google',
      email: result.user?.email || cloudSettings.email || '',
      photoUrl: result.user?.photoUrl || cloudSettings.photoUrl || '',
    },
  };
  return memorySession.token;
}

export async function signOutGoogle(): Promise<void> {
  const token = memorySession?.token || '';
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

// ---- Backup payload (kompatibel dengan format backup JSON v3) ----

export interface BackupState {
  accounts: BankAccount[];
  transactions: TransactionItem[];
  debts: DebtItem[];
  templates: PosTemplate[];
  subscriptions: SubscriptionItem[];
  notifications: NotificationCandidate[];
  notificationRules: NotificationRule[];
  blockedOtp: number;
  budgets: Record<BudgetCategoryKey, number>;
  profile: UserProfile;
  settings: AppSettings;
  hideBalance: boolean;
}

export function buildBackup(state: BackupState): Record<string, unknown> {
  return {
    app: 'ZhKas',
    version: 3,
    exportedAt: new Date().toISOString(),
    accounts: state.accounts,
    transactions: state.transactions,
    debts: state.debts,
    templates: state.templates,
    subscriptions: state.subscriptions,
    notifications: state.notifications,
    notificationRules: state.notificationRules,
    blockedOtp: state.blockedOtp,
    budgets: state.budgets,
    profile: state.profile,
    settings: {
      ...state.settings,
      cloud: undefined,
    },
    hideBalance: state.hideBalance,
  };
}

export async function uploadCurrentBackup(
  token: string,
  state: BackupState
): Promise<DriveBackupFile> {
  const payload = buildBackup(state);
  const fileName = `zhkas-backup-${new Date().toISOString().slice(0, 10)}.zhkas.json`;
  return uploadBackup(token, { fileName, content: JSON.stringify(payload) });
}
