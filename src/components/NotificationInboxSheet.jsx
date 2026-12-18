import { useEffect, useState } from "react";
import { Bell, BellOff, Check, Download, ExternalLink, RefreshCw, Trash2, X } from "lucide-react";
import { formatRupiah } from "../lib/format";
import { parseNotificationBatch } from "../lib/notificationParser";
import {
  clearPendingNotificationItems,
  dismissNotificationItem,
  getNotificationCaptureStatus,
  getPendingNotificationItems,
  openNotificationListenerSettings,
  setNotificationCaptureEnabled,
} from "../lib/notificationCapture";
import { SheetShell } from "./SheetKit";

export default function NotificationInboxSheet({ open, onClose, onImport, onNotify }) {
  const [status, setStatus] = useState({ supported: false, enabled: false, captureEnabled: false });
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);

  async function refresh() {
    setLoading(true);
    try {
      const s = await getNotificationCaptureStatus();
      setStatus(s);
      const raw = await getPendingNotificationItems();
      setItems(parseNotificationBatch(raw));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { if (open) refresh(); }, [open]);

  async function handleToggle() {
    const next = !status.captureEnabled;
    if (next && !status.enabled) {
      await openNotificationListenerSettings();
      onNotify?.("Aktifkan akses notifikasi untuk ZhKas, lalu kembali ke sini.");
      return;
    }
    const s = await setNotificationCaptureEnabled(next);
    setStatus(s);
    onNotify?.(next ? "Deteksi notifikasi transaksi diaktifkan." : "Deteksi notifikasi dimatikan.");
  }

  async function handleOpenSettings() {
    await openNotificationListenerSettings();
    onNotify?.("Buka izin Akses Notifikasi lalu aktifkan ZhKas.");
  }

  async function handleDismiss(id) {
    await dismissNotificationItem(id);
    setItems((cur) => cur.filter((x) => x.id !== id));
  }

  async function handleClear() {
    await clearPendingNotificationItems();
    setItems([]);
  }

  function handleImport(item) {
    onImport?.(item);
  }

  return (
    <SheetShell open={open} onClose={onClose} eyebrow="Otomatis (opt-in)" title="Deteksi notifikasi." description="Baca notifikasi bank/e-wallet lalu jadikan kandidat transaksi. Tetap review dulu sebelum disimpan." size="md">
      <div className="space-y-4">
        <div className="rounded-[18px] border border-white/[0.08] bg-white/[0.03] p-3.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[12px] font-semibold text-white">Status deteksi</p>
              <p className="mt-1 text-[10.5px] leading-relaxed text-slate-400">
                {!status.supported
                  ? "Fitur ini hanya tersedia di aplikasi Android."
                  : status.enabled
                    ? "Izin akses notifikasi sudah aktif."
                    : "Izin akses notifikasi belum aktif."}
              </p>
            </div>
            <button type="button" onClick={handleToggle} className={`shrink-0 rounded-full px-3 py-2 text-[10px] font-bold ${status.captureEnabled ? "bg-mint/15 text-mint" : "bg-[#CFEDFF] text-[#07131F]"}`}>
              {status.captureEnabled ? "Matikan" : "Aktifkan"}
            </button>
          </div>
          {status.supported && !status.enabled && (
            <button type="button" onClick={handleOpenSettings} className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.04] px-3 py-2 text-[10px] font-semibold text-slate-200">
              <ExternalLink size={12} /> Buka pengaturan izin
            </button>
          )}
          <p className="mt-3 text-[9.5px] leading-relaxed text-slate-500">Privasi: notifikasi diproses di perangkat (lokal). Yang disimpan hanya kandidat transaksi yang kamu pilih.</p>
        </div>

        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Kandidat terdeteksi ({items.length})</p>
          <div className="flex gap-1.5">
            <button type="button" onClick={refresh} className="inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-1.5 text-[9px] font-semibold text-slate-300"><RefreshCw size={11} />Muat</button>
            {items.length > 0 && <button type="button" onClick={handleClear} className="inline-flex items-center gap-1 rounded-full border border-rose-200/10 bg-rose-400/10 px-2.5 py-1.5 text-[9px] font-semibold text-rose-200"><Trash2 size={11} />Bersihkan</button>}
          </div>
        </div>

        {loading && <p className="text-[10px] text-slate-500">Memuat...</p>}

        {!loading && items.length === 0 && (
          <div className="rounded-[16px] border border-dashed border-white/[0.1] bg-white/[0.02] px-4 py-6 text-center">
            <BellOff size={18} className="mx-auto text-slate-500" />
            <p className="mt-2 text-[11px] font-medium text-slate-400">Belum ada kandidat transaksi dari notifikasi.</p>
            <p className="mt-1 text-[10px] text-slate-500">Setelah izin aktif, notifikasi bank/e-wallet baru akan muncul di sini.</p>
          </div>
        )}

        <div className="space-y-2">
          {items.map((item) => (
            <div key={item.id} className="rounded-[16px] border border-white/[0.08] bg-white/[0.03] p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${item.direction === "income" ? "bg-mint/15 text-mint" : "bg-sky-300/10 text-sky-100"}`}>{item.direction === "income" ? "Masuk" : "Keluar"}</span>
                    <span className="text-[9px] font-medium text-slate-500">{item.sourceLabel}</span>
                  </div>
                  <p className="mt-1 truncate text-[12px] font-semibold text-slate-100">{item.name}</p>
                  <p className="mt-0.5 text-[13px] font-bold tabular-nums text-white">{formatRupiah(item.amount)}</p>
                  <p className="mt-1 line-clamp-2 text-[9.5px] leading-relaxed text-slate-500">{item.raw}</p>
                </div>
              </div>
              <div className="mt-2 flex gap-2">
                <button type="button" onClick={() => handleImport(item)} className="inline-flex items-center gap-1 rounded-full bg-[#CFEDFF] px-3 py-1.5 text-[10px] font-bold text-[#07131F]"><Check size={11} />Catat</button>
                <button type="button" onClick={() => handleDismiss(item.id)} className="inline-flex items-center gap-1 rounded-full border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-[10px] font-semibold text-slate-300"><X size={11} />Abaikan</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </SheetShell>
  );
}
