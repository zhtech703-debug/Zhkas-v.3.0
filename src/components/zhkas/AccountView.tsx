import React from 'react';
import {
  Bell,
  ChevronRight,
  Cloud,
  Database,
  Plus,
  Repeat,
  Settings,
  Tag,
} from 'lucide-react';
import {
  CardDesign,
  DebtItem,
  PosTemplate,
  SubscriptionItem,
} from '../../data/zhkasData';
import { formatRupiahCompact } from '../../lib/format';
import { AndroidTier, GlassConfig } from '../../types/glass';
import { LiquidGlassSurface } from '../LiquidGlassSurface';
import { AccountWithBalance, BankCardCarousel } from './BankCardCarousel';

interface AccountViewProps {
  profileName: string;
  accounts: AccountWithBalance[];
  hideBalance: boolean;
  cardDesign: CardDesign;
  isCompact?: boolean;
  notificationCount: number;
  notificationRulesCount: number;
  blockedOtp: number;
  templates: PosTemplate[];
  subscriptions: SubscriptionItem[];
  debts: DebtItem[];
  lastSyncLabel: string;
  autoSync: boolean;
  config: GlassConfig;
  tier: AndroidTier;
  onSelectAccount: (accountId: string) => void;
  onOpenAddAccount: () => void;
  onOpenNotifications: () => void;
  onOpenNotificationRules: () => void;
  onOpenSubscriptions: () => void;
  onOpenTemplates: () => void;
  onOpenCloud: () => void;
  onOpenData: () => void;
  onOpenSettings: () => void;
  onOpenPinjaman: () => void;
}

export function AccountView({
  profileName,
  accounts,
  hideBalance,
  cardDesign,
  isCompact = false,
  notificationCount,
  notificationRulesCount,
  blockedOtp,
  templates,
  subscriptions,
  debts,
  lastSyncLabel,
  autoSync,
  config,
  tier,
  onSelectAccount,
  onOpenAddAccount,
  onOpenNotifications,
  onOpenNotificationRules,
  onOpenSubscriptions,
  onOpenTemplates,
  onOpenCloud,
  onOpenData,
  onOpenSettings,
  onOpenPinjaman,
}: AccountViewProps) {
  const activeSubsTotal = subscriptions
    .filter((s) => s.active)
    .reduce((sum, s) => sum + s.amount, 0);
  const activeDebtCount = debts.filter((d) => d.paidAmount < d.amount).length;

  const menuRows = [
    {
      icon: Bell,
      title: 'Kotak Notifikasi',
      sub:
        blockedOtp > 0
          ? `${notificationCount} perlu dicek · ${blockedOtp} OTP disaring`
          : notificationCount > 0
            ? `${notificationCount} transaksi menunggu konfirmasi`
            : 'Belum ada notifikasi transaksi baru',
      badge: notificationCount > 0 ? String(notificationCount) : undefined,
      color: 'text-white',
      onClick: onOpenNotifications,
    },
    {
      icon: Tag,
      title: 'Atur Judul & Kategori',
      sub:
        notificationRulesCount > 0
          ? `${notificationRulesCount} aturan otomatis notifikasi`
          : 'Buat aturan judul & kategori untuk notifikasi transaksi',
      color: 'text-sky-300',
      onClick: onOpenNotificationRules,
    },
    {
      icon: Repeat,
      title: 'Langganan Rutin',
      sub:
        subscriptions.length > 0
          ? `${subscriptions.length} pengingat · ${formatRupiahCompact(activeSubsTotal)}/bln`
          : 'Belum ada pengingat langganan',
      color: 'text-emerald-300',
      onClick: onOpenSubscriptions,
    },
    {
      icon: Tag,
      title: 'Template Catat Cepat',
      sub:
        templates.length > 0
          ? `${templates.length} template (${templates.slice(0, 2).map((t) => t.title || t.name).join(', ')}${templates.length > 2 ? ', ...' : ''})`
          : 'Belum ada template catat cepat',
      color: 'text-amber-200',
      onClick: onOpenTemplates,
    },
    {
      icon: Cloud,
      title: 'Cadangan Google Drive',
      sub: `${autoSync ? 'Otomatis' : 'Manual'} · Terakhir ${lastSyncLabel}`,
      color: 'text-sky-200',
      onClick: onOpenCloud,
    },
    {
      icon: Database,
      title: 'Impor, Ekspor & Data Lokal',
      sub: 'Impor Excel/CSV, unduh .xlsx, backup JSON, atau reset',
      color: 'text-purple-200',
      onClick: onOpenData,
    },
    {
      icon: Settings,
      title: 'Pengaturan',
      sub: 'Profil, warna aksen, kartu, mode layar, & kaca',
      color: 'text-white',
      onClick: onOpenSettings,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Profile & Wallets Header */}
      <LiquidGlassSurface config={config} tier={tier} radius={28} className="p-5 text-white">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight">Akun</h1>
            <p className="text-xs text-white/75">
              {profileName} · {accounts.length} dompet aktif
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAddAccount}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/25 bg-white/18 px-4 py-2 text-xs font-semibold text-white hover:bg-white/25"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Akun</span>
          </button>
        </div>
      </LiquidGlassSurface>

      {/* Wallet Card Carousel (3 designs) */}
      <BankCardCarousel
        accounts={accounts}
        hideBalance={hideBalance}
        cardDesign={cardDesign}
        config={config}
        tier={tier}
        isCompact={isCompact}
        onSelectAccount={onSelectAccount}
      />

      {/* Quick Link to Pinjaman */}
      <button type="button" onClick={onOpenPinjaman} className="w-full text-left">
        <LiquidGlassSurface
          config={config}
          tier={tier}
          radius={22}
          className="flex items-center justify-between px-5 py-3.5 text-white transition-colors hover:bg-white/12"
        >
          <div>
            <p className="font-display text-sm font-semibold">Buku Pinjaman</p>
            <p className="text-xs text-white/70 tabular-nums">
              {activeDebtCount > 0
                ? `${activeDebtCount} catatan belum lunas · kelola hutang & piutang`
                : 'Belum ada catatan · kelola hutang & piutang'}
            </p>
          </div>
          <ChevronRight className="h-4 w-4 text-white/60" />
        </LiquidGlassSurface>
      </button>

      {/* Management Menu Rows */}
      <LiquidGlassSurface config={config} tier={tier} radius={26} className="divide-y divide-white/10 p-2 text-white">
        {menuRows.map((row) => {
          const Icon = row.icon;
          return (
            <button
              key={row.title}
              type="button"
              onClick={row.onClick}
              className="flex w-full items-center gap-3.5 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-white/8"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10">
                <Icon className={`h-4 w-4 ${row.color}`} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white">{row.title}</p>
                <p className="truncate text-xs text-white/65">{row.sub}</p>
              </div>
              {row.badge && (
                <span className="zh-badge-solid flex h-5 min-w-[20px] items-center justify-center rounded-full bg-emerald-500 px-1.5 text-[10px] font-bold text-white tabular-nums">
                  {row.badge}
                </span>
              )}
              <ChevronRight className="h-4 w-4 shrink-0 text-white/50" />
            </button>
          );
        })}
      </LiquidGlassSurface>
    </div>
  );
}
