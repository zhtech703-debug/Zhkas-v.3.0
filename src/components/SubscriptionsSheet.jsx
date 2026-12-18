import { useEffect, useState } from "react";
import { Plus, Trash2, Tv } from "lucide-react";
import { budgetCategoryKeys, categoryMeta } from "../data";
import { normalizeSubscriptions } from "../lib/backup.js";
import { formatRupiah } from "../lib/format";
import { useFinance } from "../lib/store";
import { CancelButton, ErrorNote, SheetShell, SubmitButton, formatDigits } from "./SheetKit";

const SUB_CATEGORIES = [...budgetCategoryKeys, "lainnya"];
const PRESETS = [
  { name: "Netflix", category: "hiburan" },
  { name: "Spotify", category: "hiburan" },
  { name: "YouTube Premium", category: "hiburan" },
  { name: "iCloud", category: "tagihan" },
  { name: "Listrik", category: "tagihan" },
  { name: "Internet", category: "tagihan" },
];

function newRow(name = "", category = "tagihan") {
  return { id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, name, amount: "", category, dueDay: "", active: true };
}
function digitsFromEvent(event) { return event.target.value.replace(/\D/g, "").slice(0, 12); }

export default function SubscriptionsSheet({ open, onClose, onSaved }) {
  const { settings, updateSettings } = useFinance();
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setRows((settings.subscriptions || []).map((item) => ({
      id: item.id,
      name: item.name,
      amount: String(Math.round(Number(item.amount) || 0)),
      category: item.category || "tagihan",
      dueDay: item.dueDay ? String(item.dueDay) : "",
      active: item.active !== false,
    })));
    setError("");
  }, [open, settings.subscriptions]);

  function updateRow(id, patch) { setRows((cur) => cur.map((r) => (r.id === id ? { ...r, ...patch } : r))); }
  function removeRow(id) { setRows((cur) => cur.filter((r) => r.id !== id)); }
  function addRow(name = "", category = "tagihan") { setRows((cur) => [...cur, newRow(name, category)].slice(0, 30)); }

  function handleSubmit(event) {
    event.preventDefault();
    const cleaned = rows.map((row) => ({
      id: row.id,
      name: String(row.name || "").trim(),
      amount: Math.max(Math.round(Number(row.amount) || 0), 0),
      category: row.category,
      dueDay: row.dueDay ? Math.min(28, Math.max(1, Math.round(Number(row.dueDay) || 0))) : null,
      active: row.active !== false,
    })).filter((r) => r.name || r.amount > 0);
    const invalid = cleaned.find((r) => !r.name || r.amount <= 0);
    if (invalid) { setError("Isi nama dan nominal tiap langganan, atau hapus baris yang kosong."); return; }
    updateSettings({ subscriptions: normalizeSubscriptions(cleaned) });
    setError("");
    onSaved?.(`Langganan disimpan (${cleaned.length} item).`);
    onClose();
  }

  return (
    <SheetShell open={open} onClose={onClose} eyebrow="Langganan & tagihan rutin" title="Langganan." description="Catat langganan/tagihan berulang agar mudah dipantau dan diingat jatuh temponya." size="md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center gap-2 rounded-[16px] border border-white/[0.07] bg-white/[0.03] px-3 py-2.5 text-[10.5px] text-slate-400">
          <Tv size={14} className="shrink-0 text-glacier" />
          <span>Langganan aktif ikut dipantau sebagai pengingat jatuh tempo (seperti pengeluaran tetap).</span>
        </div>

        <div className="space-y-2">
          {rows.map((row) => (
            <div key={row.id} className={`rounded-[16px] border px-3 py-3 ${row.active ? "border-white/[0.08] bg-white/[0.03]" : "border-white/[0.05] bg-white/[0.015] opacity-70"}`}>
              <div className="flex items-center gap-2">
                <input value={row.name} onChange={(e) => updateRow(row.id, { name: e.target.value.slice(0, 40) })} placeholder="Nama (Netflix, Listrik...)" className="min-w-0 flex-1 rounded-[10px] border border-white/[0.08] bg-[#0B1520] px-2.5 py-2 text-[11px] text-white outline-none placeholder:text-slate-600 focus:border-sky-200/30" />
                <button type="button" onClick={() => updateRow(row.id, { active: !row.active })} className={`shrink-0 rounded-full px-2.5 py-1.5 text-[9px] font-semibold ${row.active ? "bg-mint/15 text-mint" : "bg-white/[0.06] text-slate-400"}`}>{row.active ? "Aktif" : "Nonaktif"}</button>
                <button type="button" onClick={() => removeRow(row.id)} className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] border border-rose-200/10 bg-rose-400/10 text-rose-200"><Trash2 size={13} /></button>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                <label className="block">
                  <span className="mb-1 block text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-500">Nominal</span>
                  <div className="flex items-center gap-1.5 rounded-[10px] border border-white/[0.08] bg-[#0B1520] px-2.5 py-2">
                    <span className="text-[10px] font-semibold text-slate-500">Rp</span>
                    <input type="text" inputMode="numeric" value={formatDigits(row.amount)} onChange={(e) => updateRow(row.id, { amount: digitsFromEvent(e) })} placeholder="0" className="min-w-0 flex-1 bg-transparent text-[11px] text-white outline-none tabular-nums placeholder:text-slate-600" />
                  </div>
                </label>
                <label className="block">
                  <span className="mb-1 block text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-500">Tgl jatuh tempo</span>
                  <input type="number" min="1" max="28" value={row.dueDay} onChange={(e) => updateRow(row.id, { dueDay: e.target.value })} placeholder="1-28" className="w-full rounded-[10px] border border-white/[0.08] bg-[#0B1520] px-2.5 py-2 text-[11px] text-white outline-none placeholder:text-slate-600 focus:border-sky-200/30" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-500">Kategori</span>
                  <select value={row.category} onChange={(e) => updateRow(row.id, { category: e.target.value })} className="w-full rounded-[10px] border border-white/[0.08] bg-[#0B1520] px-2.5 py-2 text-[11px] text-white outline-none focus:border-sky-200/30">
                    {SUB_CATEGORIES.map((key) => <option key={key} value={key}>{categoryMeta[key]?.label || key}</option>)}
                  </select>
                </label>
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => addRow()} className="inline-flex items-center gap-1.5 rounded-full border border-sky-200/25 bg-sky-300/[0.1] px-3 py-2 text-[10px] font-semibold text-sky-100">
            <Plus size={12} /> Tambah langganan
          </button>
          {PRESETS.filter((p) => !rows.some((r) => r.name.toLowerCase() === p.name.toLowerCase())).slice(0, 4).map((p) => (
            <button key={p.name} type="button" onClick={() => addRow(p.name, p.category)} className="rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[10px] font-medium text-slate-300">
              + {p.name}
            </button>
          ))}
        </div>

        {rows.length > 0 && (
          <p className="text-[10.5px] text-slate-500">Total aktif: <span className="font-semibold text-slate-300">{formatRupiah(rows.filter((r)=>r.active).reduce((s,r)=>s+ (Number(r.amount)||0),0))}</span>/bulan</p>
        )}

        {error && <ErrorNote message={error} />}
        <div className="flex gap-2.5 pt-1">
          <CancelButton onClick={onClose} />
          <SubmitButton label="Simpan langganan" />
        </div>
      </form>
    </SheetShell>
  );
}
