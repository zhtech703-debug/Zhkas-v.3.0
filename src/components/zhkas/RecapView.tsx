import React, { useMemo, useState } from 'react';
import {
  CATEGORY_META,
  CategoryKey,
  TransactionItem,
} from '../../data/zhkasData';
import { formatRupiah, formatRupiahCompact } from '../../lib/format';
import { useThemeMode } from '../../lib/themeContext';
import { AndroidTier, GlassConfig } from '../../types/glass';
import { LiquidGlassSurface } from '../LiquidGlassSurface';
import { CategoryIcon } from './CategoryIcon';

type PeriodKey = 'week' | 'month' | 'year';

interface RecapViewProps {
  transactions: TransactionItem[];
  hideBalance: boolean;
  accentColor: string;
  isCompact?: boolean;
  config: GlassConfig;
  tier: AndroidTier;
}

export function RecapView({
  transactions,
  hideBalance,
  accentColor,
  isCompact = false,
  config,
  tier,
}: RecapViewProps) {
  const isLight = useThemeMode() === 'light';
  const [period, setPeriod] = useState<PeriodKey>('month');

  const scopedTx = useMemo(() => {
    const days = period === 'week' ? 7 : period === 'month' ? 30 : 365;
    const cutoff = new Date();
    cutoff.setHours(0, 0, 0, 0);
    cutoff.setDate(cutoff.getDate() - (days - 1));
    return transactions.filter((t) => new Date(t.date) >= cutoff && t.type !== 'transfer');
  }, [transactions, period]);

  const stats = useMemo(() => {
    const income = scopedTx
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + t.amount, 0);
    const expense = scopedTx
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);
    const net = income - expense;
    const savingRate = income > 0 ? Math.max(0, Math.round((net / income) * 100)) : 0;

    const catMap = new Map<CategoryKey, number>();
    scopedTx
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        catMap.set(t.category, (catMap.get(t.category) ?? 0) + t.amount);
      });
    const categories = Array.from(catMap.entries())
      .map(([category, amount]) => ({
        category,
        amount,
        share: expense > 0 ? Math.round((amount / expense) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    const merchMap = new Map<string, { amount: number; count: number; category: CategoryKey }>();
    scopedTx
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        const curr = merchMap.get(t.name) ?? { amount: 0, count: 0, category: t.category };
        merchMap.set(t.name, {
          amount: curr.amount + t.amount,
          count: curr.count + 1,
          category: t.category,
        });
      });
    const merchants = Array.from(merchMap.entries())
      .map(([name, info]) => ({ name, ...info }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);

    return { income, expense, net, savingRate, categories, merchants };
  }, [scopedTx]);

  // Bucket cashflow series for bar chart
  const buckets = useMemo(() => {
    const now = new Date();
    if (period === 'week') {
      const fmtDay = new Intl.DateTimeFormat('id-ID', { weekday: 'short' });
      return Array.from({ length: 7 }, (_, i) => {
        const d = new Date(now);
        d.setHours(0, 0, 0, 0);
        d.setDate(now.getDate() - (6 - i));
        const next = new Date(d);
        next.setDate(d.getDate() + 1);
        const list = scopedTx.filter((t) => {
          const td = new Date(t.date);
          return td >= d && td < next;
        });
        return {
          label: fmtDay.format(d).replace('.', ''),
          income: list.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0),
          expense: list.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0),
        };
      });
    }
    if (period === 'month') {
      return Array.from({ length: 4 }, (_, i) => {
        const end = new Date(now);
        end.setHours(23, 59, 59, 999);
        end.setDate(now.getDate() - (3 - i) * 7);
        const start = new Date(end);
        start.setDate(end.getDate() - 6);
        start.setHours(0, 0, 0, 0);
        const list = scopedTx.filter((t) => {
          const td = new Date(t.date);
          return td >= start && td <= end;
        });
        return {
          label: `M${i + 1}`,
          income: list.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0),
          expense: list.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0),
        };
      });
    }
    const fmtMonth = new Intl.DateTimeFormat('id-ID', { month: 'short' });
    return Array.from({ length: 6 }, (_, i) => {
      const m = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
      const next = new Date(m.getFullYear(), m.getMonth() + 1, 1);
      const list = scopedTx.filter((t) => {
        const td = new Date(t.date);
        return td >= m && td < next;
      });
      return {
        label: fmtMonth.format(m).replace('.', ''),
        income: list.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0),
        expense: list.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0),
      };
    });
  }, [scopedTx, period]);

  const maxBucket = Math.max(
    100_000,
    ...buckets.flatMap((b) => [b.income, b.expense])
  );

  // Donut chart segments
  const donutRadius = 56;
  const donutCircumference = 2 * Math.PI * donutRadius;
  let cumulativeShare = 0;

  const topCat = stats.categories[0];
  const insight = topCat
    ? `Pengeluaran terbesar pada periode ini berasal dari ${CATEGORY_META[topCat.category].label} (${topCat.share}% · ${formatRupiahCompact(topCat.amount)}). Transfer antar rekening tidak dihitung.`
    : 'Belum ada pengeluaran pada periode ini. Semua transaksi dihitung langsung dari tanggal nyata.';

  return (
    <div className="space-y-5">
      {/* Header + Period Segmented Control */}
      <LiquidGlassSurface config={config} tier={tier} radius={28} className="p-5 text-white">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight">Statistik</h1>
            <p className="text-xs text-white/75">Ringkasan arus kas & porsi kategori</p>
          </div>

          <div
            role="tablist"
            aria-label="Periode statistik"
            className="inline-flex rounded-full border border-white/20 bg-white/10 p-1"
          >
            {(
              [
                { id: 'week', label: 'Minggu' },
                { id: 'month', label: 'Bulan' },
                { id: 'year', label: 'Tahun' },
              ] as const
            ).map((opt) => {
              const active = period === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setPeriod(opt.id)}
                  className={`whitespace-nowrap rounded-full px-3.5 py-1 text-xs font-semibold transition-colors ${
                    active ? 'bg-white/28 text-white shadow-sm' : 'text-white/75 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Summary KPIs */}
        <div
          className={`mt-5 grid gap-4 border-t border-white/15 pt-4 tabular-nums ${
            isCompact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'
          }`}
        >
          <div>
            <p className="text-[11px] text-white/75">Pemasukan</p>
            <p className="mt-0.5 font-display text-lg font-bold text-emerald-300">
              {hideBalance ? '•••' : formatRupiahCompact(stats.income)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-white/75">Pengeluaran</p>
            <p className="mt-0.5 font-display text-lg font-bold text-white">
              {hideBalance ? '•••' : formatRupiahCompact(stats.expense)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-white/75">Selisih Kas</p>
            <p
              className={`mt-0.5 font-display text-lg font-bold ${
                stats.net >= 0 ? 'text-white' : 'text-amber-300'
              }`}
            >
              {hideBalance ? '•••' : formatRupiahCompact(stats.net)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-white/75">Rasio Tabung</p>
            <p className="mt-0.5 font-display text-lg font-bold text-white">
              {stats.savingRate}%
            </p>
          </div>
        </div>

        {/* Cashflow Bucket Bars */}
        <div className="mt-5 border-t border-white/15 pt-4">
          <div className="mb-2 flex items-center justify-between text-[11px] text-white/75">
            <span>Arus kas per waktu</span>
            <span className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-300" />
                Masuk
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: accentColor }} />
                Keluar
              </span>
            </span>
          </div>

          <div
            className="grid h-36 items-end gap-2"
            style={{ gridTemplateColumns: `repeat(${buckets.length}, minmax(0, 1fr))` }}
          >
            {buckets.map((b) => {
              const incH = b.income > 0 ? Math.max(8, Math.round((b.income / maxBucket) * 100)) : 4;
              const expH = b.expense > 0 ? Math.max(8, Math.round((b.expense / maxBucket) * 100)) : 4;
              return (
                <div key={b.label} className="flex h-full flex-col items-center justify-end gap-1.5">
                  <div className="flex h-28 w-full items-end justify-center gap-1">
                    <div
                      className="w-2.5 rounded-t-md bg-emerald-300/85 transition-all duration-300 sm:w-3"
                      style={{ height: `${incH}%` }}
                    />
                    <div
                      className="w-2.5 rounded-t-md transition-all duration-300 sm:w-3"
                      style={{ height: `${expH}%`, backgroundColor: accentColor }}
                    />
                  </div>
                  <span className="text-[10px] text-white/75">{b.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </LiquidGlassSurface>

      {/* Donut + Breakdown & Top Merchants */}
      <div className={`grid grid-cols-1 gap-5 ${isCompact ? '' : 'lg:grid-cols-12'}`}>
        <LiquidGlassSurface
          config={config}
          tier={tier}
          radius={26}
          className={`p-5 text-white ${isCompact ? '' : 'lg:col-span-7'}`}
        >
          <h2 className="font-display text-sm font-semibold">Porsi kategori</h2>

          <div className={`mt-4 flex items-center gap-5 ${isCompact ? 'flex-col' : 'flex-col sm:flex-row sm:items-start'}`}>
            {/* SVG Donut Chart */}
            <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
              <svg viewBox="0 0 140 140" className="h-36 w-36 -rotate-90">
                <circle
                  cx="70"
                  cy="70"
                  r={donutRadius}
                  fill="none"
                  stroke={isLight ? 'rgba(15,23,42,0.1)' : 'rgba(255,255,255,0.12)'}
                  strokeWidth="16"
                />
                {stats.categories.map((cat) => {
                  const pct = stats.expense > 0 ? cat.amount / stats.expense : 0;
                  const dash = pct * donutCircumference;
                  const offset = -cumulativeShare * donutCircumference;
                  cumulativeShare += pct;
                  return (
                    <circle
                      key={cat.category}
                      cx="70"
                      cy="70"
                      r={donutRadius}
                      fill="none"
                      stroke={CATEGORY_META[cat.category].accent}
                      strokeWidth="16"
                      strokeDasharray={`${dash} ${donutCircumference}`}
                      strokeDashoffset={offset}
                    />
                  );
                })}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center tabular-nums">
                <span className="text-[10px] text-white/65">Keluar</span>
                <span className="font-display text-sm font-bold text-white">
                  {hideBalance ? '•••' : formatRupiahCompact(stats.expense)}
                </span>
              </div>
            </div>

            <div className="w-full flex-1 space-y-3">
              {stats.categories.length === 0 ? (
                <p className="text-xs text-white/70">Belum ada pengeluaran pada periode ini.</p>
              ) : (
                stats.categories.map((item) => {
                  const meta = CATEGORY_META[item.category];
                  return (
                    <div key={item.category}>
                      <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: meta.accent }}
                          />
                          <span className="font-medium text-white">{meta.label}</span>
                        </div>
                        <div className="flex items-baseline gap-2 tabular-nums">
                          <span className="font-semibold text-white">
                            {hideBalance ? '•••' : formatRupiah(item.amount)}
                          </span>
                          <span className="text-[11px] text-white/65">{item.share}%</span>
                        </div>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/12">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.max(4, item.share)}%`,
                            background: meta.bar,
                          }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <p className="mt-4 border-t border-white/12 pt-3 text-xs leading-relaxed text-white/75">
            {insight}
          </p>
        </LiquidGlassSurface>

        <LiquidGlassSurface
          config={config}
          tier={tier}
          radius={26}
          className={`p-5 text-white ${isCompact ? '' : 'lg:col-span-5'}`}
        >
          <h2 className="font-display text-sm font-semibold">Merchant terbesar</h2>
          <div className="mt-3 divide-y divide-white/10">
            {stats.merchants.length === 0 ? (
              <p className="py-4 text-xs text-white/70">Belum ada data merchant.</p>
            ) : (
              stats.merchants.map((m) => (
                <div key={m.name} className="flex items-center gap-3 py-3">
                  <CategoryIcon category={m.category} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{m.name}</p>
                    <p className="text-[11px] text-white/65 tabular-nums">
                      {m.count}× transaksi
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold text-white tabular-nums">
                    {hideBalance ? '•••' : formatRupiahCompact(m.amount)}
                  </span>
                </div>
              ))
            )}
          </div>
        </LiquidGlassSurface>
      </div>
    </div>
  );
}
