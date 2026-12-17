import { useEffect, useMemo, useState } from "react";
import { Lightbulb, Plus, RotateCcw, Sparkles, Trash2, Wallet } from "lucide-react";
import { budgetCategoryKeys, budgetLimits, categoryMeta } from "../data";
import {
  addMonths,
  endOfMonth,
  startOfMonth,
  summarize,
} from "../lib/analytics";
import { normalizeFixedExpenses } from "../lib/backup.js";
import {
  suggestCategoryBudgets,
  summarizeBudgetPlan,
} from "../lib/budgetPlan.js";
import { formatRupiah, formatRupiahCompact } from "../lib/format";
import { useFinance } from "../lib/store";
import {
  CancelButton,
  ErrorNote,
  InfoNote,
  SheetShell,
  SubmitButton,
  formatDigits,
} from "./SheetKit";

const FIXED_CATEGORY_KEYS = [...budgetCategoryKeys, "lainnya"];

const FIXED_PRESETS = [
  { name: "Cicilan KPR", category: "tagihan" },
  { name: "Kredit Mobil", category: "transport" },
  { name: "Listrik", category: "tagihan" },
  { name: "Internet", category: "tagihan" },
  { name: "Sekolah", category: "tagihan" },
  { name: "Asuransi", category: "kesehatan" },
];

function newFixedRow(name = "", category = "tagihan") {
  return {
    id: `fx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    amount: "",
    category,
  };
}

function digitsFromEvent(event) {
  return event.target.value.replace(/\D/g, "").slice(0, 12);
}

export default function BudgetSheet({ open, onClose, onSaved }) {
  const {
    budgetCategories,
    budgets,
    settings,
    transactions,
    updateBudgets,
    updateSettings,
  } = useFinance();
  const [values, setValues] = useState({});
  const [salary, setSalary] = useState("");
  const [paydayDay, setPaydayDay] = useState("1");
  const [savingsPct, setSavingsPct] = useState("20");
  const [fixedRows, setFixedRows] = useState([]);
  const [error, setError] = useState("");
  const [hint, setHint] = useState("");

  useEffect(() => {
    if (!open) return;
    setValues(
      Object.fromEntries(
        budgetCategoryKeys.map((category) => [
          category,
          String(Math.round(budgets[category] ?? 0)),
        ]),
      ),
    );
    setSalary(String(Math.round(Number(settings.incomeTarget) || 0)));
    setPaydayDay(String(Math.round(Number(settings.paydayDay) || 1)));
    setSavingsPct(String(Math.round(Number(settings.savingsTargetPercent) || 20)));
    setFixedRows(
      (settings.fixedExpenses ?? []).map((item) => ({
        id: item.id,
        name: item.name,
        amount: String(Math.round(Number(item.amount) || 0)),
        category: item.category,
        dueDay: item.dueDay ? String(item.dueDay) : "",
      })),
    );
    setError("");
    setHint("");
  }, [open, budgets, settings]);

  const spentByCategory = useMemo(
    () =>
      Object.fromEntries(
        budgetCategories.map((budget) => [budget.category, budget.spent]),
      ),
    [budgetCategories],
  );

  const total = budgetCategoryKeys.reduce(
    (sum, category) => sum + Number(values[category] || 0),
    0,
  );

  const plan = useMemo(
    () =>
      summarizeBudgetPlan({
        salary: Number(salary || 0),
        fixedExpenses: fixedRows.map((row) => ({ amount: Number(row.amount || 0) })),
        savingsPercent: Number(savingsPct || 0),
      }),
    [salary, savingsPct, fixedRows],
  );

  const overBudget =
    plan.salary > 0 && total + plan.fixedTotal > plan.salary;

  function updateFixedRow(id, patch) {
    setFixedRows((rows) => rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
    setError("");
    setHint("");
  }

  function applySalarySuggestion() {
    const income = Number(salary || 0);
    if (income <= 0) {
      setError("Isi gaji per bulan di atas dulu agar saran bisa dihitung.");
      return;
    }
    const next = suggestCategoryBudgets(plan.distributable);
    setValues(
      Object.fromEntries(
        budgetCategoryKeys.map((category) => [category, String(next[category])]),
      ),
    );
    setError("");
    setHint(
      `Dari sisa ${formatRupiah(plan.distributable)} setelah pengeluaran tetap ${formatRupiah(plan.fixedTotal)} dan tabungan ${savingsPct || 0}%.`,
    );
  }

  function applyAverageSuggestion() {
    const now = new Date();
    const totals = Object.fromEntries(
      budgetCategoryKeys.map((category) => [category, 0]),
    );
    let monthsWithData = 0;

    for (let index = 0; index < 3; index += 1) {
      const month = addMonths(now, -index);
      const summary = summarize(
        transactions,
        startOfMonth(month),
        endOfMonth(month),
      );
      if (summary.count > 0) monthsWithData += 1;
      summary.items.forEach((transaction) => {
        if (transaction.type !== "expense") return;
        if (totals[transaction.category] === undefined) return;
        totals[transaction.category] += transaction.amount;
      });
    }

    if (monthsWithData === 0) {
      setError("Belum ada transaksi untuk menghitung rata-rata 3 bulan.");
      return;
    }

    const next = Object.fromEntries(
      budgetCategoryKeys.map((category) => [
        category,
        String(Math.max(Math.round((totals[category] / monthsWithData) * 1.05 / 10000) * 10000, 0)),
      ]),
    );

    setValues(next);
    setError("");
    setHint(
      "Budget disesuaikan dari rata-rata 3 bulan terakhir + 5% ruang aman.",
    );
  }

  function handleSubmit(event) {
    event.preventDefault();
    const patch = Object.fromEntries(
      budgetCategoryKeys.map((category) => [
        category,
        Math.max(Math.round(Number(values[category] || 0)), 0),
      ]),
    );

    updateBudgets(patch);
    updateSettings({
      incomeTarget: Math.max(Math.round(Number(salary || 0)), 0),
      savingsTargetPercent: Math.min(Math.max(Math.round(Number(savingsPct || 0)), 0), 100),
      paydayDay: Math.min(28, Math.max(1, Math.round(Number(paydayDay) || 1))),
      fixedExpenses: normalizeFixedExpenses(
        fixedRows.map((row) => ({
          id: row.id,
          name: row.name,
          amount: Number(row.amount || 0),
          category: row.category,
          dueDay: row.dueDay === "" || row.dueDay === undefined ? null : Number(row.dueDay),
        })),
      ),
    });
    onSaved?.(
      `Budget tersimpan. Gaji ${formatRupiah(plan.salary)} · Tetap ${formatRupiah(plan.fixedTotal)} · Sisa ${formatRupiah(plan.remainder)}.`,
    );
    onClose();
  }

  function handleReset() {
    setValues(
      Object.fromEntries(
        budgetCategoryKeys.map((category) => [
          category,
          String(budgetLimits[category]),
        ]),
      ),
    );
    setHint("Nilai budget contoh dipulihkan. Tekan simpan untuk menerapkan.");
    setError("");
  }

  return (
    <SheetShell
      open={open}
      onClose={onClose}
      label="Atur budget bulanan"
      title="Atur budget"
      subtitle="Mulai dari gaji, kurangi pengeluaran tetap, lalu bagi sisanya per kategori."
      badge={
        <span className="inline-flex items-center gap-1 rounded-full border border-sky-200/15 bg-sky-300/[0.08] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-glacier">
          <Wallet size={11} strokeWidth={2.1} />
          {Math.min(28, Math.max(1, Math.round(Number(paydayDay) || 1))) === 1
            ? "Bulan berjalan"
            : `Periode gajian tgl ${Math.min(28, Math.max(1, Math.round(Number(paydayDay) || 1)))}`}
        </span>
      }
    >
      <div className="mt-4 rounded-[22px] border border-white/[0.07] bg-[linear-gradient(150deg,rgba(255,255,255,.05),rgba(255,255,255,.015))] px-4 py-3.5">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
              Total budget kategori
            </p>
            <p className="mt-1 text-[21px] font-semibold leading-none tracking-[-0.04em] text-white tabular-nums">
              {formatRupiah(total)}
            </p>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="flex items-center gap-1 rounded-full border border-white/[0.07] bg-white/[0.03] px-3 py-1.5 text-[10px] font-semibold text-slate-400 transition hover:text-slate-200"
          >
            <RotateCcw size={11} strokeWidth={2} />
            Contoh
          </button>
        </div>
        <p className="mt-1.5 text-[10px] text-slate-400">
          {plan.salary > 0
            ? `Gaji ${formatRupiahCompact(plan.salary)} · Tetap ${formatRupiahCompact(plan.fixedTotal)} · Sisa ${formatRupiahCompact(plan.remainder)}`
            : "Isi gaji di bawah untuk melihat sisa setelah pengeluaran tetap."}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-4">
        <section>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-300">
            1. Gaji & tabungan
          </p>
          <div className="mt-2 grid grid-cols-[1fr_96px_96px] gap-2">
            <div className="flex items-center gap-2 rounded-[13px] border border-white/[0.06] bg-white/[0.025] px-2.5 py-2 focus-within:border-sky-200/25">
              <span className="text-[11px] font-medium text-slate-400">Rp</span>
              <input
                type="text"
                inputMode="numeric"
                value={formatDigits(salary)}
                onChange={(event) => {
                  setSalary(digitsFromEvent(event));
                  setError("");
                  setHint("");
                }}
                aria-label="Gaji per bulan"
                placeholder="Gaji per bulan"
                className="w-full bg-transparent text-[12.5px] font-semibold text-white tabular-nums outline-none placeholder:text-slate-600"
              />
            </div>
            <div className="flex items-center gap-2 rounded-[13px] border border-white/[0.06] bg-white/[0.025] px-2.5 py-2 focus-within:border-sky-200/25">
              <span className="text-[11px] font-medium text-slate-400">Tab.</span>
              <input
                type="text"
                inputMode="numeric"
                value={savingsPct}
                onChange={(event) => {
                  setSavingsPct(event.target.value.replace(/\D/g, "").slice(0, 3));
                  setError("");
                  setHint("");
                }}
                aria-label="Target tabungan persen"
                placeholder="20"
                className="w-full bg-transparent text-[12.5px] font-semibold text-white tabular-nums outline-none placeholder:text-slate-600"
              />
              <span className="text-[11px] font-medium text-slate-400">%</span>
            </div>
            <div className="flex items-center gap-2 rounded-[13px] border border-white/[0.06] bg-white/[0.025] px-2.5 py-2 focus-within:border-sky-200/25">
              <span className="text-[11px] font-medium text-slate-400">Gajian</span>
              <input
                type="text"
                inputMode="numeric"
                value={paydayDay}
                onChange={(event) => {
                  setPaydayDay(event.target.value.replace(/\D/g, "").slice(0, 2));
                  setError("");
                  setHint("");
                }}
                aria-label="Tanggal gajian"
                placeholder="1"
                className="w-full bg-transparent text-[12.5px] font-semibold text-white tabular-nums outline-none placeholder:text-slate-600"
              />
              <span className="text-[11px] font-medium text-slate-400">tgl</span>
            </div>
          </div>
          <p className="mt-1.5 text-[10px] leading-relaxed text-slate-500">
            Periode budget berjalan mengikuti tanggal gajian (1 = bulan kalender).
          </p>
        </section>

        <section className="mt-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-300">
              2. Pengeluaran tetap
            </p>
            {plan.fixedTotal > 0 && (
              <span className="text-[10.5px] font-semibold tabular-nums text-slate-300">
                Total {formatRupiahCompact(plan.fixedTotal)}
              </span>
            )}
          </div>
          <p className="mt-1 text-[10.5px] leading-relaxed text-slate-500">
            Cicilan dan kewajiban rutin. Pembayarannya tetap dicatat sebagai
            transaksi seperti biasa sesuai kategorinya.
          </p>

          <div className="mt-2 flex flex-wrap gap-1.5">
            {FIXED_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => {
                  setFixedRows((rows) => [...rows, newFixedRow(preset.name, preset.category)]);
                  setError("");
                  setHint("");
                }}
                className="rounded-full border border-white/[0.09] bg-white/[0.035] px-2.5 py-1.5 text-[10.5px] font-semibold text-slate-300 transition hover:bg-white/[0.08] active:scale-[0.97]"
              >
                + {preset.name}
              </button>
            ))}
          </div>

          <div className="mt-2 space-y-2">
            {fixedRows.map((row) => (
              <div
                key={row.id}
                className="rounded-[16px] border border-white/[0.06] bg-white/[0.022] px-3 py-2.5"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={row.name}
                    onChange={(event) => updateFixedRow(row.id, { name: event.target.value })}
                    aria-label="Nama pengeluaran tetap"
                    placeholder="Nama, mis. Cicilan KPR"
                    className="min-w-0 flex-1 bg-transparent text-[12px] font-semibold text-white outline-none placeholder:text-slate-600"
                  />
                  <button
                    type="button"
                    aria-label={`Hapus ${row.name || "pengeluaran tetap"}`}
                    onClick={() => setFixedRows((rows) => rows.filter((r) => r.id !== row.id))}
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-slate-500 transition hover:text-[#FFC2C2]"
                  >
                    <Trash2 size={13} strokeWidth={2} />
                  </button>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <div className="flex flex-1 items-center gap-2 rounded-[11px] border border-white/[0.06] bg-white/[0.025] px-2.5 py-1.5 focus-within:border-sky-200/25">
                    <span className="text-[11px] font-medium text-slate-400">Rp</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={formatDigits(row.amount)}
                      onChange={(event) =>
                        updateFixedRow(row.id, { amount: digitsFromEvent(event) })
                      }
                      aria-label={`Nominal ${row.name || "pengeluaran tetap"}`}
                      placeholder="0"
                      className="w-full bg-transparent text-[12px] font-semibold text-white tabular-nums outline-none placeholder:text-slate-600"
                    />
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={row.dueDay ?? ""}
                    onChange={(event) =>
                      updateFixedRow(row.id, { dueDay: event.target.value.replace(/\D/g, "").slice(0, 2) })
                    }
                    placeholder="Tgl"
                    aria-label={`Tanggal jatuh tempo ${row.name || "pengeluaran tetap"}`}
                    title="Tanggal jatuh tempo (opsional)"
                    className="w-14 shrink-0 rounded-[11px] border border-white/[0.06] bg-white/[0.025] px-2 py-1.5 text-center text-[11px] font-semibold tabular-nums text-white outline-none placeholder:text-slate-600"
                  />
                  <select
                    value={row.category}
                    onChange={(event) => updateFixedRow(row.id, { category: event.target.value })}
                    aria-label="Kategori pengeluaran tetap"
                    className="rounded-[11px] border border-white/[0.06] bg-[#0B1520] px-2 py-1.5 text-[11px] font-medium text-slate-200 outline-none"
                  >
                    {FIXED_CATEGORY_KEYS.map((key) => (
                      <option key={key} value={key}>
                        {categoryMeta[key]?.label ?? key}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setFixedRows((rows) => [...rows, newFixedRow()])}
            className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-[14px] border border-dashed border-white/[0.12] py-2.5 text-[11px] font-semibold text-slate-300 transition hover:bg-white/[0.04] active:scale-[0.99]"
          >
            <Plus size={13} strokeWidth={2.2} />
            Tambah pengeluaran tetap
          </button>

          {plan.salary > 0 && (
            <p className="mt-2 text-[10.5px] font-medium tabular-nums text-slate-400">
              Gaji {formatRupiahCompact(plan.salary)} − tetap {formatRupiahCompact(plan.fixedTotal)} = sisa{" "}
              <span className={plan.remainder < 0 ? "font-semibold text-[#FFC2C2]" : "font-semibold text-slate-200"}>
                {formatRupiahCompact(plan.remainder)}
              </span>
              {plan.savingsAmount > 0 && (
                <> · target tabungan {formatRupiahCompact(plan.savingsAmount)}</>
              )}
            </p>
          )}
        </section>

        <section className="mt-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-300">
            3. Budget per kategori
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={applySalarySuggestion}
              className="flex items-start gap-2 rounded-[16px] border border-sky-200/[0.1] bg-sky-300/[0.05] px-3 py-2.5 text-left transition hover:bg-sky-300/[0.09]"
            >
              <Sparkles size={14} className="mt-0.5 shrink-0 text-glacier" />
              <span>
                <span className="block text-[11px] font-semibold text-slate-200">
                  Saran dari sisa gaji
                </span>
                <span className="mt-0.5 block text-[10px] leading-relaxed text-slate-400">
                  Setelah tetap & tabungan
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={applyAverageSuggestion}
              className="flex items-start gap-2 rounded-[16px] border border-mint/[0.1] bg-mint/[0.04] px-3 py-2.5 text-left transition hover:bg-mint/[0.08]"
            >
              <Lightbulb size={14} className="mt-0.5 shrink-0 text-mint" />
              <span>
                <span className="block text-[11px] font-semibold text-slate-200">
                  Ikuti 3 bulan
                </span>
                <span className="mt-0.5 block text-[10px] leading-relaxed text-slate-400">
                  Rata-rata + 5% aman
                </span>
              </span>
            </button>
          </div>

          <div className="mt-3 space-y-2">
            {budgetCategoryKeys.map((category) => {
              const meta = categoryMeta[category];
              const spent = spentByCategory[category] ?? 0;
              const limit = Number(values[category] || 0);
              const percent = limit > 0 ? Math.round((spent / limit) * 100) : 0;

              return (
                <div
                  key={category}
                  className="rounded-[18px] border border-white/[0.06] bg-white/[0.022] px-3.5 py-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ background: meta.accent }}
                      />
                      <span className="text-[11.5px] font-semibold text-slate-200">
                        {meta.label}
                      </span>
                    </span>
                    <span
                      className={`text-[10px] font-semibold tabular-nums ${
                        percent >= 100
                          ? "text-[#FFC2C2]"
                          : percent >= 80
                            ? "text-[#FFD9A8]"
                            : "text-slate-400"
                      }`}
                    >
                      {percent}% terpakai
                    </span>
                  </div>

                  <div className="mt-2 flex items-center gap-2 rounded-[13px] border border-white/[0.06] bg-white/[0.025] px-2.5 py-2 focus-within:border-sky-200/25">
                    <span className="text-[11px] font-medium text-slate-400">Rp</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={formatDigits(values[category] ?? "")}
                      onChange={(event) => {
                        setValues((current) => ({
                          ...current,
                          [category]: digitsFromEvent(event),
                        }));
                        setError("");
                        setHint("");
                      }}
                      aria-label={`Budget ${meta.label}`}
                      placeholder="0"
                      className="w-full bg-transparent text-[12.5px] font-semibold text-white tabular-nums outline-none placeholder:text-slate-600"
                    />
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[10px] font-medium text-slate-400">
                    <span>Terpakai {formatRupiahCompact(spent)}</span>
                    <span>
                      {limit > 0
                        ? `Sisa ${formatRupiahCompact(Math.max(limit - spent, 0))}`
                        : "Belum diatur"}
                    </span>
                  </div>
                  <div className="mt-1.5 h-[3px] overflow-hidden rounded-full bg-white/[0.06]">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(percent, 100)}%`,
                        background: meta.bar,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {hint && <InfoNote tone="good">{hint}</InfoNote>}
        <ErrorNote>
          {error ||
            (overBudget
              ? `Total budget kategori + pengeluaran tetap melebihi gaji sebesar ${formatRupiah(total + plan.fixedTotal - plan.salary)}. Tetap bisa disimpan, tapi sesuaikan bila perlu.`
              : "")}
        </ErrorNote>

        <InfoNote>
          Budget membantu membatasi pengeluaran, bukan mengunci rekening. Kamu
          tetap bisa mencatat transaksi apa pun.
        </InfoNote>

        <div className="mt-5 flex items-center gap-2.5">
          <CancelButton onClick={onClose} />
          <SubmitButton disabled={total <= 0 && plan.fixedTotal <= 0 && plan.salary <= 0}>
            Simpan budget
          </SubmitButton>
        </div>
      </form>
    </SheetShell>
  );
}
