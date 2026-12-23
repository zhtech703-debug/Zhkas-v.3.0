import React, { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, Pencil, Plus, Trash2 } from 'lucide-react';
import { DebtDirection, DebtItem } from '../../data/zhkasData';
import { formatRupiah, formatRupiahCompact, formatShortDate } from '../../lib/format';
import { AndroidTier, GlassConfig } from '../../types/glass';
import { LiquidGlassSurface } from '../LiquidGlassSurface';

interface DebtsViewProps {
  debts: DebtItem[];
  hideBalance: boolean;
  isCompact?: boolean;
  config: GlassConfig;
  tier: AndroidTier;
  onAddDebt: () => void;
  onEditDebt: (debt: DebtItem) => void;
  onOpenPayment: (debt: DebtItem) => void;
  onDeleteDebt: (id: string) => void;
  onBack?: () => void;
}

export function DebtsView({
  debts,
  hideBalance,
  isCompact = false,
  config,
  tier,
  onAddDebt,
  onEditDebt,
  onOpenPayment,
  onDeleteDebt,
  onBack,
}: DebtsViewProps) {
  const [filter, setFilter] = useState<'all' | DebtDirection>('all');

  const summary = useMemo(() => {
    const piutang = debts
      .filter((d) => d.direction === 'piutang')
      .reduce((s, d) => s + Math.max(0, d.amount - d.paidAmount), 0);
    const hutang = debts
      .filter((d) => d.direction === 'hutang')
      .reduce((s, d) => s + Math.max(0, d.amount - d.paidAmount), 0);
    return { piutang, hutang, net: piutang - hutang };
  }, [debts]);

  const filtered = useMemo(
    () => (filter === 'all' ? debts : debts.filter((d) => d.direction === filter)),
    [debts, filter]
  );

  return (
    <div className="space-y-5">
      <LiquidGlassSurface config={config} tier={tier} radius={28} className="p-5 text-white">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="mb-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3.5 text-xs font-medium text-white/85 hover:bg-white/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Kembali</span>
          </button>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight">Pinjaman</h1>
            <p className="text-xs text-white/70">
              Hutang, piutang, cicilan sebagian, & selisih bersih
            </p>
          </div>
          <button
            type="button"
            onClick={onAddDebt}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/25 bg-white/18 px-4 py-2 text-xs font-semibold text-white hover:bg-white/25"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah catatan</span>
          </button>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-3 border-t border-white/15 pt-4 tabular-nums">
          <div>
            <p className="text-[11px] text-white/65">Piutang</p>
            <p className="mt-0.5 font-display text-base font-bold text-emerald-300 sm:text-lg">
              {hideBalance ? '•••' : formatRupiahCompact(summary.piutang)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-white/65">Hutang</p>
            <p className="mt-0.5 font-display text-base font-bold text-amber-300 sm:text-lg">
              {hideBalance ? '•••' : formatRupiahCompact(summary.hutang)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-white/65">Selisih Bersih</p>
            <p
              className={`mt-0.5 font-display text-base font-bold sm:text-lg ${
                summary.net >= 0 ? 'text-white' : 'text-rose-200'
              }`}
            >
              {hideBalance
                ? '•••'
                : `${summary.net >= 0 ? '+' : '−'}${formatRupiahCompact(Math.abs(summary.net))}`}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-white/20 bg-white/10 p-1">
            {(
              [
                { id: 'all', label: 'Semua' },
                { id: 'piutang', label: 'Piutang' },
                { id: 'hutang', label: 'Hutang' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`whitespace-nowrap rounded-full px-3.5 py-1 text-xs font-semibold transition-colors ${
                  filter === opt.id
                    ? 'bg-white/28 text-white'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </LiquidGlassSurface>

      {/* Debt Cards */}
      {filtered.length === 0 ? (
        <LiquidGlassSurface config={config} tier={tier} radius={26} className="p-8 text-center text-white">
          <p className="text-sm font-semibold">
            {filter === 'all' ? 'Belum ada catatan pinjaman' : `Tidak ada ${filter} aktif`}
          </p>
          <p className="mt-1 text-xs text-white/70">
            Catat hutang atau piutang agar jatuh tempo dan cicilan mudah dipantau.
          </p>
          <button
            type="button"
            onClick={onAddDebt}
            className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-full px-5 text-xs font-semibold text-slate-950 transition hover:brightness-105"
            style={{ backgroundColor: 'var(--zh-accent, #7DD3FC)' }}
          >
            Tambah catatan pinjaman
          </button>
        </LiquidGlassSurface>
      ) : (
        <div className={`grid grid-cols-1 gap-4 ${isCompact ? '' : 'md:grid-cols-2'}`}>
          {filtered.map((d) => {
            const remaining = Math.max(0, d.amount - d.paidAmount);
            const settled = remaining === 0;
            const pct = d.amount > 0 ? Math.min(100, Math.round((d.paidAmount / d.amount) * 100)) : 100;
            const isPiutang = d.direction === 'piutang';

            return (
              <LiquidGlassSurface
                key={d.id}
                config={config}
                tier={tier}
                radius={24}
                className="flex flex-col justify-between p-5 text-white"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-medium text-white/70">
                        {isPiutang ? 'Piutang' : 'Hutang'} · Jatuh tempo {formatShortDate(d.dueDate)}
                      </p>
                      <h3 className="mt-0.5 font-display text-base font-semibold">{d.person}</h3>
                    </div>
                    <span
                      className={`text-sm font-bold tabular-nums ${
                        settled
                          ? 'text-white/60'
                          : isPiutang
                            ? 'text-emerald-300'
                            : 'text-amber-300'
                      }`}
                    >
                      {hideBalance ? '•••' : formatRupiah(remaining)}
                    </span>
                  </div>

                  {d.note && <p className="mt-2 text-xs text-white/75">{d.note}</p>}

                  <div className="mt-4">
                    <div className="mb-1 flex justify-between text-[11px] text-white/65 tabular-nums">
                      <span>Terbayar {formatRupiahCompact(d.paidAmount)}</span>
                      <span>Total {formatRupiahCompact(d.amount)}</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isPiutang ? 'bg-emerald-400' : 'bg-amber-300'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/12 pt-3">
                  <div className="flex items-center gap-2">
                    {settled ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                        <CheckCircle2 className="h-4 w-4" />
                        Lunas
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenPayment(d)}
                        className="min-h-[40px] rounded-full border border-white/25 bg-white/15 px-4 py-1.5 text-xs font-semibold text-white hover:bg-white/25"
                      >
                        Catat Bayar
                      </button>
                    )}

                    <button
                      type="button"
                      aria-label={`Edit ${d.person}`}
                      onClick={() => onEditDebt(d)}
                      className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/8 text-white/75 hover:bg-white/20 hover:text-white"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    aria-label={`Hapus catatan ${d.person}`}
                    onClick={() => onDeleteDebt(d.id)}
                    className="flex h-10 w-10 items-center justify-center rounded-full text-white/60 transition-colors hover:bg-rose-500/20 hover:text-rose-200"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </LiquidGlassSurface>
            );
          })}
        </div>
      )}
    </div>
  );
}
