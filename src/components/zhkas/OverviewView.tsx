import React, { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronRight,
} from 'lucide-react';
import {
  CardDesign,
  CATEGORY_META,
  TransactionItem,
  TransactionType,
  ZhKasTab,
} from '../../data/zhkasData';
import {
  formatHeaderDate,
  formatRupiah,
  formatRupiahCompact,
  formatTime,
} from '../../lib/format';
import { useThemeMode } from '../../lib/themeContext';
import { AndroidTier, GlassConfig } from '../../types/glass';
import { LiquidGlassSurface } from '../LiquidGlassSurface';
import { AccountWithBalance, BankCardCarousel } from './BankCardCarousel';
import { CategoryIcon } from './CategoryIcon';
import { ShortcutDeck } from './ShortcutDeck';

interface OverviewViewProps {
  profileName: string;
  accounts: AccountWithBalance[];
  totalBalance: number;
  hideBalance: boolean;
  onToggleHideBalance: () => void;
  monthIncome: number;
  monthExpense: number;
  totalBudget: number;
  totalBudgetSpent: number;
  savingsPct: number;
  payday: number;
  last7DaysSeries: { label: string; expense: number; income: number }[];
  recentTransactions: TransactionItem[];
  debtSummary: { piutang: number; hutang: number; net: number; activeCount: number };
  cardDesign: CardDesign;
  accentColor: string;
  isCompact?: boolean;
  config: GlassConfig;
  tier: AndroidTier;
  onQuickAdd: (type: TransactionType, capture?: 'scan' | 'voice') => void;
  onNavigateTab: (tab: ZhKasTab) => void;
  onSelectAccount: (accountId: string) => void;
  onOpenBudget: () => void;
  onSelectTransaction: (tx: TransactionItem) => void;
}

export function OverviewView({
  profileName,
  accounts,
  totalBalance,
  hideBalance,
  onToggleHideBalance,
  monthIncome,
  monthExpense,
  totalBudget,
  totalBudgetSpent,
  savingsPct,
  payday,
  last7DaysSeries,
  recentTransactions,
  debtSummary,
  cardDesign,
  accentColor,
  isCompact = false,
  config,
  tier,
  onQuickAdd,
  onNavigateTab,
  onSelectAccount,
  onOpenBudget,
  onSelectTransaction,
}: OverviewViewProps) {
  const themeMode = useThemeMode();
  const isLight = themeMode === 'light';
  const [heroTilt, setHeroTilt] = useState({ rx: 0, ry: 0, sx: 24, sy: 18 });

  const accountName = (id: string) =>
    id === 'later'
      ? 'Diatur nanti'
      : accounts.find((a) => a.id === id)?.bank ?? id.toUpperCase();

  const maxDayExpense = Math.max(100_000, ...last7DaysSeries.map((d) => d.expense));
  const budgetPct =
    totalBudget > 0 ? Math.min(100, Math.round((totalBudgetSpent / totalBudget) * 100)) : 0;
  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - budgetPct / 100);

  const firstName = profileName.trim().split(' ')[0] || 'Pengguna';
  const netFlow = monthIncome - monthExpense;

  const insightText =
    budgetPct >= 85
      ? `Budget sudah terpakai ${budgetPct}%. Utamakan kebutuhan pokok sampai tanggal gajian (${payday}).`
      : netFlow >= 0
        ? `Arus kas surplus ${formatRupiahCompact(netFlow)} bulan ini. Target tabung ${savingsPct}%, sisa ruang budget ${formatRupiahCompact(Math.max(0, totalBudget - totalBudgetSpent))}.`
        : `Pengeluaran melebihi pemasukan sebesar ${formatRupiahCompact(Math.abs(netFlow))}. Cek lagi pos belanja & hiburan.`;

  const handleHeroMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    setHeroTilt({
      rx: (0.5 - py) * 2.5,
      ry: (px - 0.5) * 3,
      sx: px * 100,
      sy: py * 100,
    });
  };

  return (
    <div className="space-y-5">
      {/* Hero Total Saldo Card — calm editorial glass without neon blobs */}
      <div
        onPointerMove={handleHeroMove}
        onPointerLeave={() => setHeroTilt({ rx: 0, ry: 0, sx: 24, sy: 18 })}
        style={{
          transform: `perspective(1000px) rotateX(${heroTilt.rx}deg) rotateY(${heroTilt.ry}deg)`,
          transition: 'transform 260ms cubic-bezier(0.22,1,0.36,1)',
        }}
      >
        <LiquidGlassSurface
          config={config}
          tier={tier}
          radius={28}
          className="relative overflow-hidden p-5 text-white sm:p-6"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(280px circle at ${heroTilt.sx}% ${heroTilt.sy}%, rgba(255,255,255,0.09), transparent 60%)`,
            }}
          />

          <div className="relative z-10 flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-white/80">{formatHeaderDate()}</p>
              <h1 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-[28px]">
                Halo, {firstName}
              </h1>
            </div>

            <span className="inline-flex shrink-0 items-center rounded-full border border-white/18 bg-white/10 px-3 py-1 text-[11px] font-medium text-white/80 tabular-nums">
              Gajian tgl {payday}
            </span>
          </div>

          <div className="relative z-10 mt-5 flex flex-wrap items-end justify-between gap-5 border-t border-white/15 pt-5">
            <div>
              <p className="text-xs font-medium text-white/80">
                Total saldo · {accounts.length} rekening
              </p>
              <div className="mt-1 font-display text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
                {hideBalance ? 'Rp••••••••' : formatRupiah(totalBalance)}
              </div>
            </div>

            <div className="flex items-center gap-6 text-sm tabular-nums">
              <div>
                <p className="text-[11px] text-white/75">Pemasukan</p>
                <p className="mt-0.5 font-semibold text-emerald-300">
                  {hideBalance ? '•••' : formatRupiahCompact(monthIncome)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-white/75">Pengeluaran</p>
                <p className="mt-0.5 font-semibold text-white">
                  {hideBalance ? '•••' : formatRupiahCompact(monthExpense)}
                </p>
              </div>
            </div>
          </div>

          {/* Primary Calm Action Pair (Scan, Suara, Budget, Privasi & Pinjaman live in ShortcutDeck below) */}
          <div className="relative z-10 mt-5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onQuickAdd('income')}
              className="flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-white/22 bg-white/16 px-3 py-2.5 text-xs font-semibold text-white transition-all hover:bg-white/24 active:scale-[0.98]"
            >
              <ArrowDownLeft className="h-4 w-4 text-emerald-300" />
              <span>Catat Masuk</span>
            </button>
            <button
              type="button"
              onClick={() => onQuickAdd('transfer')}
              className="flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-white/18 bg-white/10 px-3 py-2.5 text-xs font-semibold text-white transition-all hover:bg-white/20 active:scale-[0.98]"
            >
              <ArrowLeftRight className="h-4 w-4" style={{ color: isLight ? '#0369a1' : accentColor }} />
              <span>Transfer</span>
            </button>
          </div>
        </LiquidGlassSurface>
      </div>

      {/* Sculpted Tactile Shortcut Deck (Instagram DhLE5W-zuJJ inspired) */}
      <ShortcutDeck
        budgetPct={budgetPct}
        activeDebtCount={debtSummary.activeCount}
        hideBalance={hideBalance}
        accentColor={accentColor}
        isCompact={isCompact}
        config={config}
        tier={tier}
        onToggleHideBalance={onToggleHideBalance}
        onOpenBudget={onOpenBudget}
        onOpenPinjaman={() => onNavigateTab('pinjaman')}
        onQuickExpense={() => onQuickAdd('expense')}
        onScanReceipt={() => onQuickAdd('expense', 'scan')}
        onVoiceEntry={() => onQuickAdd('expense', 'voice')}
      />

      {/* Wallet Carousel (3 designs: Kaca, Sumi, Washi) */}
      <BankCardCarousel
        accounts={accounts}
        hideBalance={hideBalance}
        cardDesign={cardDesign}
        config={config}
        tier={tier}
        isCompact={isCompact}
        onSelectAccount={onSelectAccount}
      />

      {/* Analytics Row: 7-Day Trend + Budget Ring */}
      <div className={`grid grid-cols-1 gap-5 ${isCompact ? '' : 'lg:grid-cols-12'}`}>
        <LiquidGlassSurface
          config={config}
          tier={tier}
          radius={26}
          className={`p-5 text-white ${isCompact ? '' : 'lg:col-span-7'}`}
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-white">
                Pengeluaran 7 hari terakhir
              </h2>
              <p className="text-[11px] text-white/75">
                Transfer antar rekening tidak dihitung sebagai pengeluaran
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('stats')}
              className="whitespace-nowrap rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-medium text-white hover:bg-white/20"
            >
              Statistik
            </button>
          </div>

          <div className="grid h-36 grid-cols-7 items-end gap-2.5 pt-3">
            {last7DaysSeries.map((day, idx) => {
              const heightPct = Math.max(8, Math.round((day.expense / maxDayExpense) * 100));
              const isToday = idx === last7DaysSeries.length - 1;
              return (
                <div
                  key={day.label}
                  className="flex h-full flex-col items-center justify-end gap-1.5"
                >
                  <span className="text-[10px] text-white/75 tabular-nums">
                    {day.expense > 0 ? Math.round(day.expense / 1000) + 'k' : '—'}
                  </span>
                  <div className="flex h-20 w-full items-end justify-center">
                    <div
                      className="w-full max-w-[26px] rounded-t-xl transition-all duration-300"
                      style={{
                        height: `${heightPct}%`,
                        background: isToday
                          ? isLight
                            ? accentColor
                            : `linear-gradient(180deg, ${accentColor}, rgba(255,255,255,0.55))`
                          : isLight
                            ? 'rgba(15,23,42,0.14)'
                            : 'rgba(255,255,255,0.28)',
                      }}
                    />
                  </div>
                  <span
                    className={`truncate text-[10px] ${
                      isToday ? 'font-semibold text-white' : 'text-white/75'
                    }`}
                  >
                    {day.label === 'Hari ini' ? 'Kini' : day.label}
                  </span>
                </div>
              );
            })}
          </div>
        </LiquidGlassSurface>

        {/* Budget Ring & Pinjaman Summary */}
        <LiquidGlassSurface
          config={config}
          tier={tier}
          radius={26}
          className={`flex flex-col justify-between p-5 text-white ${isCompact ? '' : 'lg:col-span-5'}`}
        >
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold">Rencana Budget</h2>
              <p className="mt-1 text-xs text-white/80 tabular-nums">
                {formatRupiahCompact(totalBudgetSpent)} dari {formatRupiahCompact(totalBudget)}
              </p>
              <button
                type="button"
                onClick={onOpenBudget}
                className="mt-3 inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-medium text-white hover:bg-white/20"
              >
                Atur Budget
              </button>
            </div>

            <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
              <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
                <circle
                  cx="48"
                  cy="48"
                  r={ringRadius}
                  fill="none"
                  stroke={isLight ? 'rgba(15,23,42,0.1)' : 'rgba(255,255,255,0.16)'}
                  strokeWidth="8"
                />
                <circle
                  cx="48"
                  cy="48"
                  r={ringRadius}
                  fill="none"
                  stroke={budgetPct >= 85 ? (isLight ? '#D97706' : '#FBBF24') : accentColor}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <span className="absolute font-display text-lg font-bold tabular-nums">
                {budgetPct}%
              </span>
            </div>
          </div>

          <div className="mt-4 border-t border-white/15 pt-3.5 text-xs text-white/80">
            <p className="leading-relaxed">{insightText}</p>
            <button
              type="button"
              onClick={() => onNavigateTab('pinjaman')}
              className="mt-3 flex min-h-[44px] w-full items-center justify-between rounded-2xl border border-white/15 bg-white/8 px-3.5 py-2 text-left text-[11px] font-medium text-white/85 transition-colors hover:bg-white/15"
            >
              <span className="tabular-nums">
                Piutang <strong className="text-emerald-300">{formatRupiahCompact(debtSummary.piutang)}</strong>
                {' · '}
                Hutang <strong className="text-amber-300">{formatRupiahCompact(debtSummary.hutang)}</strong>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-white/60" />
            </button>
          </div>
        </LiquidGlassSurface>
      </div>

      {/* Recent Transactions */}
      <LiquidGlassSurface config={config} tier={tier} radius={26} className="p-5 text-white">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold">Aktivitas terbaru</h2>
          <button
            type="button"
            onClick={() => onNavigateTab('activity')}
            className="text-xs font-semibold hover:opacity-80"
            style={{ color: isLight ? '#0369a1' : accentColor }}
          >
            Semua aktivitas
          </button>
        </div>

        {recentTransactions.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-sm font-semibold text-white">Belum ada catatan transaksi</p>
            <p className="mt-1 text-xs text-white/70">
              Mulai catat pengeluaran atau pemasukan pertamamu dalam hitungan detik.
            </p>
            <button
              type="button"
              onClick={() => onQuickAdd('expense')}
              className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-full px-5 text-xs font-semibold text-slate-950 transition hover:brightness-105"
              style={{ backgroundColor: accentColor }}
            >
              Catat transaksi pertama
            </button>
          </div>
        ) : (
        <div className="divide-y divide-white/10">
          {recentTransactions.map((tx) => {
            const meta = CATEGORY_META[tx.category];
            const isIncome = tx.type === 'income';
            const isTransfer = tx.type === 'transfer';
            return (
              <button
                key={tx.id}
                type="button"
                onClick={() => onSelectTransaction(tx)}
                className="flex w-full items-center gap-3 rounded-xl px-1 py-3 text-left transition-colors hover:bg-white/6"
              >
                <CategoryIcon category={tx.category} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">{tx.name}</p>
                  <p className="truncate text-xs text-white/65">
                    {isTransfer
                      ? `${accountName(tx.accountId)} → ${accountName(tx.toAccountId ?? '')}`
                      : `${meta.label} · ${accountName(tx.accountId)}`}{' '}
                    · {formatTime(tx.date)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5 text-right tabular-nums">
                  {isTransfer ? (
                    <ArrowLeftRight className="h-3.5 w-3.5 text-purple-200" />
                  ) : isIncome ? (
                    <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-300" />
                  ) : (
                    <ArrowUpRight className="h-3.5 w-3.5 text-white/60" />
                  )}
                  <span
                    className={`text-sm font-semibold ${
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
                </div>
              </button>
            );
          })}
        </div>
        )}
      </LiquidGlassSurface>
    </div>
  );
}
