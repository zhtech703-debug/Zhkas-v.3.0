import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  BankAccount,
  CATEGORY_META,
  TransactionItem,
  TransactionType,
} from '../../data/zhkasData';
import {
  formatFriendlyDateKey,
  formatGroupDate,
  formatMonthYear,
  formatRupiah,
  formatRupiahCompact,
  formatTime,
} from '../../lib/format';
import { useThemeMode } from '../../lib/themeContext';
import { AndroidTier, GlassConfig } from '../../types/glass';
import { LiquidGlassSurface } from '../LiquidGlassSurface';
import { CategoryIcon } from './CategoryIcon';

interface TransactionsViewProps {
  transactions: TransactionItem[];
  accounts: BankAccount[];
  hideBalance: boolean;
  accountFilter: string | null;
  onClearAccountFilter: () => void;
  config: GlassConfig;
  tier: AndroidTier;
  onQuickAdd: (type: TransactionType) => void;
  onSelectTransaction: (tx: TransactionItem) => void;
}

const TYPE_FILTERS: { id: 'all' | TransactionType; label: string }[] = [
  { id: 'all', label: 'Semua' },
  { id: 'expense', label: 'Keluar' },
  { id: 'income', label: 'Masuk' },
  { id: 'transfer', label: 'Transfer' },
];

const WEEKDAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function dateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function TransactionsView({
  transactions,
  accounts,
  hideBalance,
  accountFilter,
  onClearAccountFilter,
  config,
  tier,
  onQuickAdd,
  onSelectTransaction,
}: TransactionsViewProps) {
  const isLight = useThemeMode() === 'light';
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [calExpanded, setCalExpanded] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [calCursor, setCalCursor] = useState(() => {
    const d = new Date();
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 48);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const accountName = (id: string) =>
    id === 'later'
      ? 'Diatur nanti'
      : accounts.find((a) => a.id === id)?.bank ?? id.toUpperCase();

  // Map daily flow markers for calendar dots
  const dayFlowMap = useMemo(() => {
    const map = new Map<string, { income: boolean; expense: boolean; transfer: boolean }>();
    for (const tx of transactions) {
      const k = dateKey(new Date(tx.date));
      const curr = map.get(k) ?? { income: false, expense: false, transfer: false };
      if (tx.type === 'income') curr.income = true;
      else if (tx.type === 'transfer') curr.transfer = true;
      else curr.expense = true;
      map.set(k, curr);
    }
    return map;
  }, [transactions]);

  // Calendar grid (exact 35 or 42 cells so 30/31 never get truncated, OR 7 focused week days)
  const calendarDays = useMemo(() => {
    const todayKey = dateKey(new Date());
    if (!calExpanded) {
      const anchor = selectedDateKey ? new Date(`${selectedDateKey}T00:00:00`) : new Date();
      anchor.setHours(0, 0, 0, 0);
      const start = new Date(anchor);
      start.setDate(anchor.getDate() - anchor.getDay());
      return Array.from({ length: 7 }, (_, i) => {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        const k = dateKey(d);
        return { date: d, key: k, inMonth: true, isToday: k === todayKey };
      });
    }

    const first = new Date(calCursor);
    const startOffset = first.getDay();
    const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const cells = startOffset + daysInMonth > 35 ? 42 : 35;
    const start = new Date(first);
    start.setDate(1 - startOffset);
    return Array.from({ length: cells }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const k = dateKey(d);
      return {
        date: d,
        key: k,
        inMonth: d.getMonth() === calCursor.getMonth(),
        isToday: k === todayKey,
      };
    });
  }, [calExpanded, calCursor, selectedDateKey]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (accountFilter) {
        const matchSrc = tx.accountId === accountFilter;
        const matchDst = tx.toAccountId === accountFilter;
        if (!matchSrc && !matchDst) return false;
      }
      if (selectedDateKey) {
        if (dateKey(new Date(tx.date)) !== selectedDateKey) return false;
      }
      if (!q) return true;
      const srcName = accountName(tx.accountId).toLowerCase();
      const dstName = tx.toAccountId ? accountName(tx.toAccountId).toLowerCase() : '';
      return (
        tx.name.toLowerCase().includes(q) ||
        (tx.note ?? '').toLowerCase().includes(q) ||
        srcName.includes(q) ||
        dstName.includes(q) ||
        CATEGORY_META[tx.category].label.toLowerCase().includes(q)
      );
    });
  }, [transactions, query, typeFilter, accountFilter, selectedDateKey, accounts]);

  const summary = useMemo(() => {
    const income = filtered
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + t.amount, 0);
    const expense = filtered
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);
    return { income, expense };
  }, [filtered]);

  const grouped = useMemo(() => {
    const map = new Map<string, TransactionItem[]>();
    for (const tx of filtered) {
      const label = formatGroupDate(tx.date);
      const bucket = map.get(label) ?? [];
      bucket.push(tx);
      map.set(label, bucket);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const shiftMonth = (delta: number) => {
    setCalCursor((prev) => {
      const next = new Date(prev);
      next.setMonth(prev.getMonth() + delta);
      return next;
    });
  };

  const activeNet = summary.income - summary.expense;

  return (
    <div className="space-y-4">
      {/* Curved Sticky Calendar Strip + High-Contrast Focus Band (Threads EXKYtBwhF Scroll UI) */}
      <div className="sticky top-[74px] z-20 transition-all duration-300">
        <div
          className={`overflow-hidden rounded-[30px] shadow-sm transition-all duration-300 ${
            isLight
              ? 'border border-slate-900/10 bg-[#0b2a22]'
              : 'border border-white/15 bg-[#0f172a]'
          }`}
        >
          {/* Upper curved glass day-strip */}
          <LiquidGlassSurface
            config={{
              ...config,
              darkGlass: !isLight,
              frost: Math.max(6, config.frost),
              tintOpacity: isLight ? 0.96 : 0.72,
            }}
            tier={tier}
            themeMode={isLight ? 'light' : 'dark'}
            radius={28}
            interactive={false}
            className={`transition-all duration-300 ${
              isScrolled ? 'px-4 py-2.5' : 'px-5 pb-4 pt-4'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h1
                  className={`font-display font-bold tracking-tight transition-all duration-200 ${
                    isScrolled ? 'text-lg' : 'text-2xl'
                  }`}
                >
                  Aktivitas
                </h1>
                {!isScrolled && (
                  <p className="text-xs text-white/70 tabular-nums">
                    {filtered.length} catatan · {selectedDateKey ? formatFriendlyDateKey(selectedDateKey) : 'Semua tanggal'}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCalExpanded((v) => !v)}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-white/15 bg-white/10 px-3 text-[11px] font-semibold text-white/85 hover:bg-white/20"
                >
                  <span>{calExpanded ? 'Minggu' : 'Bulan'}</span>
                  {calExpanded ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onQuickAdd('expense')}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-full px-3.5 text-xs font-semibold text-slate-950 transition hover:brightness-105"
                  style={{ backgroundColor: 'var(--zh-accent, #7DD3FC)' }}
                >
                  <Plus className="h-4 w-4" />
                  <span className="hidden sm:inline">Catat</span>
                </button>
              </div>
            </div>

            {calExpanded && (
              <div className="mt-2 flex items-center justify-between">
                <button
                  type="button"
                  aria-label="Bulan sebelumnya"
                  onClick={() => shiftMonth(-1)}
                  className="flex h-10 w-10 items-center justify-center rounded-full text-white/75 hover:bg-white/15"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="font-display text-xs font-semibold">
                  {formatMonthYear(calCursor)}
                </span>
                <button
                  type="button"
                  aria-label="Bulan berikutnya"
                  onClick={() => shiftMonth(1)}
                  className="flex h-10 w-10 items-center justify-center rounded-full text-white/75 hover:bg-white/15"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Day Strip with Popped Calendar-Tab Active Day */}
            <div className={`grid grid-cols-7 gap-1 text-center ${isScrolled ? 'mt-2' : 'mt-3'}`}>
              {(!isScrolled || calExpanded) &&
                WEEKDAYS.map((w) => (
                  <span key={w} className="py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white/55">
                    {w}
                  </span>
                ))}
              {calendarDays.map((cell) => {
                const markers = dayFlowMap.get(cell.key);
                const selected = selectedDateKey === cell.key;
                const highlight = selected || (!selectedDateKey && cell.isToday);
                return (
                  <button
                    key={cell.key}
                    type="button"
                    onClick={() =>
                      setSelectedDateKey((prev) => (prev === cell.key ? null : cell.key))
                    }
                    className={`flex flex-col items-center justify-center overflow-hidden rounded-2xl transition-all duration-200 tabular-nums ${
                      highlight
                        ? isLight
                          ? 'zh-keep-dark -translate-y-0.5 bg-slate-900 text-white shadow-md'
                          : '-translate-y-0.5 bg-white text-slate-950 shadow-md'
                        : cell.inMonth
                          ? 'text-white/85 hover:bg-white/10'
                          : 'text-white/30 hover:bg-white/5'
                    } ${isScrolled ? 'py-1' : 'py-1.5'}`}
                  >
                    <span className="text-xs font-bold leading-tight">{cell.date.getDate()}</span>
                    <div className="mt-0.5 flex h-1.5 items-center gap-0.5">
                      {markers?.income && (
                        <span
                          className={`h-1 w-1 rounded-full ${
                            highlight ? 'bg-emerald-400' : 'bg-emerald-300'
                          }`}
                        />
                      )}
                      {markers?.expense && (
                        <span
                          className={`h-1 w-1 rounded-full ${
                            highlight ? 'bg-sky-400' : 'bg-sky-300'
                          }`}
                        />
                      )}
                      {markers?.transfer && (
                        <span
                          className={`h-1 w-1 rounded-full ${
                            highlight ? 'bg-purple-400' : 'bg-purple-300'
                          }`}
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </LiquidGlassSurface>

          {/* High-Contrast Focus Summary Band tucked underneath the curved day strip */}
          <div className={`zh-keep-dark px-5 text-white transition-all duration-300 ${isScrolled ? 'py-2.5' : 'py-3.5'}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-lime-300" />
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-lime-200">
                  {selectedDateKey ? formatFriendlyDateKey(selectedDateKey) : 'Fokus Kas'}
                </span>
              </div>
              <span className="text-[11px] font-medium text-white/75 tabular-nums">
                {filtered.length} catatan
              </span>
            </div>

            <div className={`flex flex-wrap items-end justify-between gap-3 ${isScrolled ? 'mt-1' : 'mt-2'}`}>
              <p className={`font-display font-bold tracking-tight text-white tabular-nums ${isScrolled ? 'text-base' : 'text-xl'}`}>
                {hideBalance
                  ? 'Rp••••'
                  : `${activeNet >= 0 ? '+' : '−'}${formatRupiahCompact(Math.abs(activeNet))}`}
              </p>
              <div className="flex items-center gap-3 text-[11px] tabular-nums">
                <span className="text-emerald-300 font-semibold">
                  +{hideBalance ? '•••' : formatRupiahCompact(summary.income)}
                </span>
                <span className="text-white/50">·</span>
                <span className="text-sky-200 font-semibold">
                  −{hideBalance ? '•••' : formatRupiahCompact(summary.expense)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Elevated Search & Type Filter Card */}
      <LiquidGlassSurface config={config} tier={tier} radius={26} className="p-4 text-white">
        {/* Active filter banners (Date / Account) */}
        {(selectedDateKey || accountFilter) && (
          <div className="mb-3 flex flex-wrap gap-2">
            {selectedDateKey && (
              <button
                type="button"
                onClick={() => setSelectedDateKey(null)}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/16 px-3 py-1 text-[11px] font-medium text-white hover:bg-white/24"
              >
                <span>{formatFriendlyDateKey(selectedDateKey)}</span>
                <X className="h-3 w-3" />
              </button>
            )}
            {accountFilter && (
              <button
                type="button"
                onClick={onClearAccountFilter}
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/40 bg-emerald-400/20 px-3 py-1 text-[11px] font-medium text-white"
              >
                <span>Rekening: {accountName(accountFilter)}</span>
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        )}

        {/* Search Input */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/60" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari merchant, catatan, atau rekening tujuan..."
            className="w-full rounded-2xl border border-white/20 bg-white/10 py-2.5 pl-10 pr-9 text-sm text-white placeholder-white/55 focus:border-sky-300 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Hapus pencarian"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-white/70 hover:bg-white/15 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Type Filter Chips */}
        <div className="no-scrollbar mt-3 flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {TYPE_FILTERS.map((opt) => {
            const active = typeFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTypeFilter(opt.id)}
                className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-white/50 bg-white/25 text-white'
                    : 'border-white/15 bg-white/5 text-white/75 hover:bg-white/15 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </LiquidGlassSurface>

      {/* Daily Grouped List */}
      {grouped.length === 0 ? (
        <LiquidGlassSurface config={config} tier={tier} radius={26} className="p-8 text-center text-white">
          <p className="text-sm font-semibold">
            {transactions.length === 0 ? 'Belum ada aktivitas' : 'Tidak ada transaksi yang cocok'}
          </p>
          <p className="mt-1 text-xs text-white/70">
            {transactions.length === 0
              ? 'Catat pemasukan atau pengeluaran pertamamu supaya ringkasan kas mulai terisi.'
              : 'Coba ubah kata kunci pencarian, jenis transaksi, atau tanggal yang dipilih.'}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {(query || typeFilter !== 'all' || selectedDateKey || accountFilter) && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setTypeFilter('all');
                  setSelectedDateKey(null);
                  onClearAccountFilter();
                }}
                className="min-h-[44px] rounded-full border border-white/25 bg-white/12 px-4 text-xs font-semibold text-white hover:bg-white/20"
              >
                Reset filter
              </button>
            )}
            <button
              type="button"
              onClick={() => onQuickAdd('expense')}
              className="min-h-[44px] rounded-full px-5 text-xs font-semibold text-slate-950 transition hover:brightness-105"
              style={{ backgroundColor: 'var(--zh-accent, #7DD3FC)' }}
            >
              Catat transaksi
            </button>
          </div>
        </LiquidGlassSurface>
      ) : (
        <div className="space-y-4">
          {grouped.map(([dayLabel, items]) => {
            const dayNet = items.reduce(
              (s, t) =>
                s + (t.type === 'transfer' ? 0 : t.type === 'income' ? t.amount : -t.amount),
              0
            );
            return (
              <LiquidGlassSurface
                key={dayLabel}
                config={config}
                tier={tier}
                radius={24}
                className="p-4 text-white"
              >
                <div className="mb-2 flex items-center justify-between px-1 text-xs">
                  <span className="font-semibold text-white/90">{dayLabel}</span>
                  <span
                    className={`font-mono font-medium tabular-nums ${
                      dayNet > 0
                        ? 'text-emerald-300'
                        : dayNet < 0
                          ? 'text-white/70'
                          : 'text-purple-200/80'
                    }`}
                  >
                    {dayNet === 0
                      ? 'Netral'
                      : `${dayNet > 0 ? '+' : '−'}${hideBalance ? '•••' : formatRupiahCompact(Math.abs(dayNet))}`}
                  </span>
                </div>

                <div className="divide-y divide-white/10">
                  {items.map((tx) => {
                    const isIncome = tx.type === 'income';
                    const isTransfer = tx.type === 'transfer';
                    return (
                      <button
                        key={tx.id}
                        type="button"
                        onClick={() => onSelectTransaction(tx)}
                        className="flex w-full items-center gap-3 rounded-xl px-1 py-2.5 text-left transition-colors hover:bg-white/6"
                      >
                        <CategoryIcon category={tx.category} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-white">
                            {tx.name}
                          </p>
                          <p className="truncate text-xs text-white/65">
                            {isTransfer
                              ? `${accountName(tx.accountId)} → ${accountName(tx.toAccountId ?? '')}`
                              : `${CATEGORY_META[tx.category].label} · ${accountName(tx.accountId)}`}{' '}
                            · {formatTime(tx.date)}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 text-sm font-semibold tabular-nums ${
                            isTransfer
                              ? 'text-purple-200'
                              : isIncome
                                ? 'text-emerald-300'
                                : 'text-white'
                          }`}
                        >
                          {isTransfer ? '' : isIncome ? '+' : '−'}
                          {hideBalance ? '•••' : formatRupiah(tx.amount)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </LiquidGlassSurface>
            );
          })}
        </div>
      )}
    </div>
  );
}
