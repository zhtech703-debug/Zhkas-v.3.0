import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Download,
  Eye,
  EyeOff,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useFinance } from "../lib/store";
import {
  decryptBackup,
  isEncryptedBackup,
  normalizeBackup,
} from "../lib/backup";
import {
  deleteBackup,
  downloadBackup,
  ensureAccessToken,
  formatCloudDate,
  formatCloudSize,
  isCloudSignedIn,
  listBackups,
  normalizeSyncMode,
  shouldOfferRestore,
  signInWithGoogle,
  signOutGoogle,
  uploadCurrentBackup,
} from "../lib/cloud";
import { hasGoogleWebClientId } from "../lib/googleAuthConfig.js";
import { SheetShell, InfoNote, ErrorNote, CancelButton } from "./SheetKit";

function GoogleGIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"
      />
      <path
        fill="#FF3D00"
        d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.611 20.083H42V20H24v8h11.303c-.792 2.237-2.231 4.166-4.087 5.571.001-.001.002-.001.003-.002l6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"
      />
    </svg>
  );
}

export default function CloudSheet({ open, onClose, onNotify }) {
  const { accounts, budgets, debts, restoreData, settings, transactions, updateSettings } =
    useFinance();
  const [clientId, setClientId] = useState(settings.cloud?.clientId ?? "");
  const [session, setSession] = useState(null);
  const [connecting, setConnecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [backups, setBackups] = useState([]);
  const [loadingList, setLoadingList] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState(null);
  const [restorePass, setRestorePass] = useState("");
  const [showRestorePass, setShowRestorePass] = useState(false);
  const [restoreOffer, setRestoreOffer] = useState(null);

  const signedIn = isCloudSignedIn(settings.cloud) || Boolean(session?.token);
  const syncMode = normalizeSyncMode(settings.cloud?.syncMode);
  const accountName = session?.user?.name || settings.cloud?.name || "";
  const accountEmail = session?.user?.email || settings.cloud?.email || "";
  const accountPhoto = session?.user?.photoUrl || settings.cloud?.photoUrl || "";

  useEffect(() => {
    if (!open) return;
    setClientId(settings.cloud?.clientId ?? "");
    setSession(null);
    setBackups([]);
    setConnecting(false);
    setBusy(false);
    setError("");
    setMessage("");
    setRestoreTarget(null);
    setRestorePass("");
    setRestoreOffer(null);
    // Sudah pernah masuk: coba muat daftar backup secara senyap dan
    // tawarkan pemulihan bila cloud lebih baru dari sinkron terakhir.
    if (isCloudSignedIn(settings.cloud)) {
      (async () => {
        try {
          const token = await ensureAccessToken(settings.cloud);
          const files = await listBackups(token);
          setBackups(files);
          if (files[0] && shouldOfferRestore(files[0].modifiedTime, settings.cloud)) {
            setRestoreOffer(files[0]);
          }
        } catch {
          // Senyap: pengguna bisa menekan Sinkronkan untuk mencoba lagi.
        }
      })();
    }
    // Hanya saat sheet dibuka; settings.cloud dibaca apa adanya saat itu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, settings.cloud?.clientId]);

  useEffect(() => {
    if (open) return undefined;
    setRestorePass("");
    setRestoreTarget(null);
    setRestoreOffer(null);
  }, [open]);

  async function resolveToken() {
    if (session?.token) return session.token;
    return ensureAccessToken(settings.cloud);
  }

  async function refreshList(knownToken) {
    setLoadingList(true);
    setError("");
    try {
      const token = knownToken || (await resolveToken());
      const files = await listBackups(token);
      setBackups(files);
      return files;
    } catch (listError) {
      setError(listError?.message || "Gagal membaca daftar backup.");
      return [];
    } finally {
      setLoadingList(false);
    }
  }

  async function handleGoogleSignIn() {
    setError("");
    setMessage("");
    setConnecting(true);
    try {
      const result = await signInWithGoogle({ legacyClientId: clientId });
      const wasSignedIn = isCloudSignedIn(settings.cloud);
      updateSettings({
        cloud: {
          clientId: clientId.trim(),
          email: result.user.email,
          name: result.user.name || "",
          photoUrl: result.user.photoUrl || "",
          syncMode: wasSignedIn ? normalizeSyncMode(settings.cloud?.syncMode) : "auto",
          lastSyncAt: settings.cloud?.lastSyncAt ?? null,
        },
      });
      setSession(result);
      setMessage(`Masuk sebagai ${result.user.email}. Pilih mode sinkron di bawah.`);
      const files = await refreshList(result.token);
      if (files[0] && shouldOfferRestore(files[0].modifiedTime, settings.cloud)) {
        setRestoreOffer(files[0]);
      }
    } catch (signInError) {
      setError(signInError?.message || "Gagal masuk dengan Google.");
    } finally {
      setConnecting(false);
    }
  }

  async function handleSyncNow() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const token = await resolveToken();
      const file = await uploadCurrentBackup(token, {
        accounts,
        budgets,
        transactions,
        debts,
        settings,
      });
      updateSettings({
        cloud: {
          ...settings.cloud,
          clientId: clientId.trim(),
          lastSyncAt: new Date().toISOString(),
        },
      });
      setRestoreOffer(null);
      setMessage(`Data tersimpan ke Drive: "${file.name}".`);
      onNotify?.("Data tersimpan ke Google Drive.");
      await refreshList(token);
    } catch (syncError) {
      setError(syncError?.message || "Sinkronisasi gagal.");
    } finally {
      setBusy(false);
    }
  }

  function handleModeChange(nextMode) {
    const mode = normalizeSyncMode(nextMode);
    updateSettings({
      cloud: {
        ...settings.cloud,
        clientId: clientId.trim(),
        syncMode: mode,
      },
    });
    setMessage(
      mode === "auto"
        ? "Mode otomatis aktif. Data akan tersimpan ke Drive setiap kamu mencatat."
        : "Mode manual aktif. Tekan \"Sinkronkan sekarang\" bila perlu menyimpan.",
    );
    if (mode === "auto") {
      void handleSyncNow();
    }
  }

  async function handleDownload(fileId, fileName) {
    setBusy(true);
    setError("");
    setRestoreTarget(null);
    setRestorePass("");
    try {
      const token = await resolveToken();
      const text = await downloadBackup(token, fileId);
      const data = JSON.parse(text);
      if (isEncryptedBackup(data)) {
        setRestoreTarget({ fileId, fileName, envelope: data });
        setMessage("Backup terenkripsi. Masukkan passphrase untuk membukanya.");
      } else {
        const payload = normalizeBackup(data);
        setRestoreTarget({ fileId, fileName, payload });
        setMessage("Periksa ringkasan sebelum memulihkan.");
      }
    } catch (downloadError) {
      setError(downloadError?.message || "Unduh backup gagal.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRestoreCloud() {
    if (!restoreTarget) return;
    setError("");
    if (restoreTarget.envelope && !restorePass) {
      setError("Masukkan passphrase backup.");
      return;
    }

    setBusy(true);
    let payload = restoreTarget.payload;
    try {
      if (restoreTarget.envelope) {
        const raw = await decryptBackup(restoreTarget.envelope, restorePass);
        payload = normalizeBackup(raw);
      }
    } catch {
      setError("Passphrase salah atau file backup rusak.");
      setBusy(false);
      return;
    }
    setBusy(false);

    const confirmed = window.confirm(
      `Pulihkan data dari "${restoreTarget.fileName}"? Ini mengganti seluruh data di perangkat ini.`,
    );
    if (!confirmed) return;

    try {
      const summary = restoreData(payload);
      setRestoreTarget(null);
      setRestorePass("");
      setRestoreOffer(null);
      setMessage(`${summary.transactions} transaksi dipulihkan dari Drive.`);
      onNotify?.(`${summary.transactions} transaksi dipulihkan dari Google Drive.`);
    } catch (restoreError) {
      setError(restoreError?.message || "Backup gagal dipulihkan.");
    }
  }

  async function handleDelete(fileId) {
    setBusy(true);
    setError("");
    try {
      const token = await resolveToken();
      const confirmed = window.confirm("Hapus backup ini dari Drive?");
      if (!confirmed) {
        setBusy(false);
        return;
      }
      await deleteBackup(token, fileId);
      setMessage("Backup dihapus dari Drive.");
      await refreshList(token);
    } catch (deleteError) {
      setError(deleteError?.message || "Hapus backup gagal.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDisconnect() {
    setBusy(true);
    try {
      await signOutGoogle();
    } catch {
      // Putuskan di perangkat ini saja; kegagalan cabut token di server
      // tidak boleh memblokir UI.
    }
    setSession(null);
    setBackups([]);
    setRestoreTarget(null);
    setRestorePass("");
    setRestoreOffer(null);
    updateSettings({
      cloud: {
        clientId: clientId.trim(),
        email: "",
        name: "",
        photoUrl: "",
        syncMode: "manual",
        lastSyncAt: null,
      },
    });
    setBusy(false);
    setMessage("Akun diputus dari perangkat ini. Backup di Drive tidak dihapus.");
  }

  const modeCard = (value, title, badge, description) => {
    const active = syncMode === value;
    return (
      <button
        type="button"
        role="radio"
        aria-checked={active}
        onClick={() => handleModeChange(value)}
        className={
          "w-full rounded-[16px] border p-3.5 text-left transition active:scale-[0.99] " +
          (active
            ? "border-sky-200/40 bg-sky-300/[0.10]"
            : "border-white/[0.08] bg-white/[0.025] hover:bg-white/[0.05]")
        }
      >
        <span className="flex items-center gap-2">
          <span
            className={
              "grid h-4 w-4 shrink-0 place-items-center rounded-full border " +
              (active ? "border-sky-200 bg-sky-200" : "border-slate-500")
            }
          >
            {active && <span className="h-1.5 w-1.5 rounded-full bg-[#07131F]" />}
          </span>
          <span className="text-[11.5px] font-semibold text-slate-100">{title}</span>
          {badge && (
            <span className="rounded-full bg-mint/[0.12] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-mint">
              {badge}
            </span>
          )}
        </span>
        <span className="mt-1.5 block pl-6 text-[10.5px] leading-relaxed text-slate-400">
          {description}
        </span>
      </button>
    );
  };

  return (
    <SheetShell
      open={open}
      onClose={onClose}
      label="Sinkronisasi Google Drive"
      title="Gmail & Drive"
      subtitle="Simpan backup otomatis di Google Drive lewat akun Gmail kamu, lalu pulihkan kapan saja di HP baru."
      badge={
        <span className="inline-flex items-center gap-1 rounded-full border border-sky-200/15 bg-sky-300/[0.08] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-glacier">
          <Cloud size={11} strokeWidth={2.1} />
          Opsional
        </span>
      }
    >
      <div className="mt-4 rounded-[22px] border border-white/[0.065] bg-white/[0.022] p-4">
        <div className="flex items-start gap-3">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[11px] border border-mint/[0.12] bg-mint/[0.07] text-mint">
            <ShieldCheck size={15} strokeWidth={1.9} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11.5px] font-semibold text-slate-200">
              Aman & privat
            </p>
            <p className="mt-1 text-[10.5px] leading-relaxed text-slate-400">
              Backup disimpan di folder privat khusus aplikasi di Drive
              (<code className="text-slate-300">appDataFolder</code>) — tidak
              terlihat di Drive biasa dan tidak bisa dibuka aplikasi lain.
              Tanpa akses ke Gmail, file pribadi, atau data bank apa pun.
            </p>
          </div>
        </div>
      </div>

      {!signedIn && (
        <div className="mt-4">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={connecting}
            className="flex w-full items-center justify-center gap-2.5 rounded-[16px] bg-white py-3.5 text-[12px] font-bold text-[#1F1F1F] shadow-sm transition hover:bg-slate-100 active:scale-[0.98] disabled:cursor-wait disabled:opacity-70"
          >
            <GoogleGIcon />
            {connecting ? "Menghubungkan…" : "Masuk dengan Google"}
          </button>
          <p className="mt-2 text-center text-[10.5px] leading-relaxed text-slate-400">
            Satu akun Google untuk menyimpan dan memulihkan data. Tidak perlu
            kata sandi baru.
          </p>
          {!hasGoogleWebClientId() && !clientId.trim() && (
            <p className="mt-2 rounded-[14px] border border-[#FFCE8F]/25 bg-[#FFCE8F]/[0.06] px-3 py-2 text-center text-[10.5px] leading-relaxed text-[#FFD9A0]">
              Sinkron Google belum dikonfigurasi di build ini.
            </p>
          )}
        </div>
      )}

      {signedIn && (
        <>
          <div className="mt-4 rounded-[22px] border border-white/[0.065] bg-white/[0.022] p-4">
            <div className="flex items-center gap-3">
              {accountPhoto ? (
                <img
                  src={accountPhoto}
                  alt=""
                  className="h-10 w-10 shrink-0 rounded-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sky-300/[0.15] text-[13px] font-bold text-glacier">
                  {(accountName || accountEmail || "?").charAt(0).toUpperCase()}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12px] font-semibold text-slate-100">
                  {accountName || "Akun Google"}
                </p>
                <p className="truncate text-[10.5px] font-medium text-slate-400">
                  {accountEmail}
                </p>
                <p className="mt-0.5 text-[10px] font-medium text-slate-500">
                  Terakhir sinkron: {formatCloudDate(settings.cloud?.lastSyncAt)}
                  {syncMode === "manual" ? " · mode manual" : " · mode otomatis"}
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-2" role="radiogroup" aria-label="Mode sinkronisasi">
              {modeCard(
                "auto",
                "Otomatis",
                "Disarankan",
                "Data langsung tersimpan ke Drive setiap kamu mencatat. Ganti HP kapan saja tanpa khawatir kehilangan data.",
              )}
              {modeCard(
                "manual",
                "Saat diperlukan",
                null,
                "Tidak ada sinkron otomatis. Tekan tombol Sinkronkan di bawah setiap kali kamu ingin menyimpan ke Drive.",
              )}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleSyncNow}
              disabled={busy}
              className="flex items-center justify-center gap-1.5 rounded-[16px] bg-[#CFEDFF] py-3.5 text-[11px] font-bold text-[#07131F] transition hover:bg-[#E2F6FF] active:scale-[0.98] disabled:cursor-wait disabled:opacity-70"
            >
              <Upload size={14} strokeWidth={2.2} />
              {busy ? "Menyinkronkan…" : "Sinkronkan sekarang"}
            </button>
            <button
              type="button"
              onClick={handleDisconnect}
              disabled={busy}
              className="flex items-center justify-center gap-1.5 rounded-[16px] border border-white/[0.08] bg-white/[0.035] py-3.5 text-[11px] font-semibold text-slate-300 transition hover:bg-white/[0.06] active:scale-[0.98]"
            >
              <X size={14} strokeWidth={2.2} />
              Putuskan
            </button>
          </div>

          {restoreOffer && (
            <div className="mt-4 rounded-[20px] border border-sky-200/25 bg-sky-300/[0.08] p-4">
              <div className="flex items-start gap-2.5">
                <AlertTriangle size={15} strokeWidth={2} className="mt-0.5 shrink-0 text-glacier" />
                <div className="min-w-0 flex-1">
                  <p className="text-[11.5px] font-semibold text-slate-100">
                    Ada backup di Drive
                  </p>
                  <p className="mt-1 text-[10.5px] leading-relaxed text-slate-300">
                    Backup terakhir {formatCloudDate(restoreOffer.modifiedTime)} (
                    {formatCloudSize(restoreOffer.size)}) ditemukan di akun ini.
                    Pulihkan untuk melanjutkan dari data terakhir?
                  </p>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRestoreOffer(null)}
                  className="rounded-[13px] border border-white/[0.10] bg-white/[0.04] py-2.5 text-[11px] font-semibold text-slate-200 transition hover:bg-white/[0.08]"
                >
                  Nanti saja
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    const file = restoreOffer;
                    setRestoreOffer(null);
                    void handleDownload(file.id, file.name);
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-[13px] bg-[#CFEDFF] py-2.5 text-[11px] font-bold text-[#07131F] transition hover:bg-[#E2F6FF] disabled:opacity-60"
                >
                  <Download size={13} strokeWidth={2.2} />
                  Pulihkan
                </button>
              </div>
            </div>
          )}

          <div className="mt-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                Cadangan di Drive
              </p>
              <button
                type="button"
                onClick={() => void refreshList()}
                disabled={loadingList}
                className="rounded-full border border-white/[0.07] bg-white/[0.03] px-3 py-1.5 text-[10px] font-semibold text-slate-300 transition hover:text-white"
              >
                {loadingList ? "Memuat…" : "Muat ulang"}
              </button>
            </div>
            <div className="mt-3 space-y-2">
              {loadingList && backups.length === 0 && (
                <p className="text-center text-[10.5px] text-slate-400">
                  Memuat daftar backup…
                </p>
              )}
              {!loadingList && backups.length === 0 && (
                <p className="rounded-[14px] border border-dashed border-white/[0.08] px-3 py-4 text-center text-[10.5px] text-slate-400">
                  Belum ada backup di Drive. Tekan "Sinkronkan sekarang" untuk membuat yang pertama.
                </p>
              )}
              {backups.map((file) => (
                <div
                  key={file.id}
                  className="flex items-center justify-between gap-3 rounded-[16px] border border-white/[0.06] bg-white/[0.025] px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-semibold text-slate-200">
                      {file.name}
                    </p>
                    <p className="mt-0.5 text-[10px] font-medium text-slate-400">
                      {formatCloudDate(file.modifiedTime)} ·{" "}
                      {formatCloudSize(file.size)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleDownload(file.id, file.name)}
                      disabled={busy}
                      className="rounded-full border border-sky-200/15 bg-sky-300/[0.07] px-3 py-1.5 text-[10px] font-semibold text-glacier transition hover:bg-sky-300/[0.12] disabled:opacity-60"
                    >
                      <Download size={11} strokeWidth={2.2} className="inline" />{" "}
                      Pulihkan
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(file.id)}
                      disabled={busy}
                      aria-label="Hapus backup"
                      className="grid h-8 w-8 place-items-center rounded-full border border-white/[0.06] bg-white/[0.02] text-slate-400 transition hover:border-[#FF9C9C]/25 hover:text-[#FFC2C2]"
                    >
                      <Trash2 size={12} strokeWidth={1.9} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {restoreTarget && (
        <div className="mt-4 rounded-[20px] border border-[#FFCE8F]/20 bg-[#FFCE8F]/[0.06] p-4">
          <p className="text-[11px] font-semibold text-slate-200">
            {restoreTarget.fileName}
          </p>
          <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
            {restoreTarget.envelope
              ? "Backup lama terenkripsi. Masukkan passphrase yang dipakai saat backup dibuat."
              : "Pulihkan hanya jika file ini berasal dari akunmu sendiri."}
          </p>
          {restoreTarget.envelope && (
            <div className="mt-3 flex items-center gap-2 rounded-[14px] border border-white/[0.075] bg-white/[0.025] px-3 py-2.5">
              <input
                type={showRestorePass ? "text" : "password"}
                value={restorePass}
                onChange={(event) => {
                  setRestorePass(event.target.value);
                  setError("");
                }}
                autoComplete="current-password"
                placeholder="Passphrase backup"
                aria-label="Passphrase backup Drive"
                className="w-full bg-transparent text-[11.5px] font-medium text-white outline-none placeholder:text-slate-500"
              />
              <button
                type="button"
                onClick={() => setShowRestorePass((current) => !current)}
                aria-label={showRestorePass ? "Sembunyikan passphrase" : "Tampilkan passphrase"}
                className="shrink-0 text-slate-400 transition hover:text-slate-200"
              >
                {showRestorePass ? (
                  <EyeOff size={14} strokeWidth={1.9} />
                ) : (
                  <Eye size={14} strokeWidth={1.9} />
                )}
              </button>
            </div>
          )}
          <div className="mt-3 grid grid-cols-[1fr_1.3fr] gap-2">
            <button
              type="button"
              onClick={() => {
                setRestoreTarget(null);
                setRestorePass("");
                setError("");
              }}
              className="rounded-[13px] border border-white/[0.08] bg-white/[0.03] py-2.5 text-[11px] font-semibold text-slate-300 transition hover:text-white"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => void handleRestoreCloud()}
              disabled={busy}
              className="rounded-[13px] bg-[#FFCE8F] py-2.5 text-[11px] font-bold text-[#2A1A05] transition hover:bg-[#FFCE8F] disabled:opacity-60"
            >
              {busy ? "Membuka…" : "Pulihkan"}
            </button>
          </div>
        </div>
      )}

      <details className="mt-5">
        <summary className="cursor-pointer text-[10.5px] font-medium text-slate-500">
          Pengaturan lanjutan (Client ID sendiri)
        </summary>
        <div className="mt-3">
          <label className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
            Google OAuth Client ID (opsional)
          </label>
          <input
            type="text"
            value={clientId}
            onChange={(event) => setClientId(event.target.value)}
            placeholder="xxxx.apps.googleusercontent.com"
            className="mt-1.5 w-full rounded-[14px] border border-white/[0.075] bg-white/[0.025] px-3.5 py-2.5 text-[11.5px] font-medium text-white outline-none placeholder:text-slate-500 focus:border-sky-200/25"
          />
          <p className="mt-1.5 text-[10px] leading-relaxed text-slate-400">
            Kosongkan saja untuk pemakaian biasa — aplikasi memakai Client ID
            bawaannya. Isi hanya bila kamu membuat proyek Google Cloud
            sendiri (panduan di docs/GOOGLE_DRIVE.md).
          </p>
        </div>
      </details>

      <InfoNote>
        Backup Drive disimpan di <code>appDataFolder</code> (folder privat
        aplikasi, tidak terlihat di Drive biasa). Di HP baru, masuk dengan
        akun Google yang sama lalu pilih Pulihkan.
      </InfoNote>

      <ErrorNote>{error}</ErrorNote>

      {message && (
        <p
          role="status"
          className="mt-3 flex items-start gap-1.5 rounded-[14px] border border-mint/[0.15] bg-mint/[0.06] px-3 py-2 text-[10.5px] font-medium leading-relaxed text-mint"
        >
          <CheckCircle2 size={13} strokeWidth={2.1} className="mt-0.5 shrink-0" />
          {message}
        </p>
      )}

      <div className="mt-5">
        <CancelButton onClick={onClose}>Tutup</CancelButton>
      </div>
    </SheetShell>
  );
}
