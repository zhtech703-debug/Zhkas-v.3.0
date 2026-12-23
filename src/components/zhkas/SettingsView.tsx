import React, { useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Download,
  FileJson,
  FileSpreadsheet,
  Lock,
  Moon,
  PieChart,
  RotateCcw,
  Sun,
  Upload,
} from 'lucide-react';
import { ThemeMode } from '../../lib/themeContext';
import {
  ACCENT_PRESETS,
  AccentId,
  AppSettings,
  CardDesign,
  FoldMode,
  UserProfile,
} from '../../data/zhkasData';
import { formatRupiah } from '../../lib/format';
import {
  ANDROID_TIERS,
  AndroidTier,
  BACKDROP_OPTIONS,
  BackdropId,
  DEFAULT_GLASS_CONFIG,
  GlassConfig,
} from '../../types/glass';
import { LiquidGlassSurface } from '../LiquidGlassSurface';

interface SettingsViewProps {
  profile: UserProfile;
  settings: AppSettings;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  totalBudget: number;
  transactionCount: number;
  cardDesign: CardDesign;
  onChangeCardDesign: (design: CardDesign) => void;
  accentId: AccentId;
  onChangeAccent: (id: AccentId) => void;
  foldMode: FoldMode;
  onChangeFoldMode: (mode: FoldMode) => void;
  themeMode: ThemeMode;
  onChangeThemeMode: (mode: ThemeMode) => void;
  onBack: () => void;
  onOpenBudget: () => void;
  onOpenImportExcel: () => void;
  onExportExcel: () => void;
  onExportJson: () => void;
  onExportCsv: () => void;
  onResetAllData: () => void;
  config: GlassConfig;
  onChangeConfig: (next: GlassConfig) => void;
  tier: AndroidTier;
  onChangeTier: (tier: AndroidTier) => void;
  backdropId: BackdropId;
  onChangeBackdrop: (id: BackdropId) => void;
}

const CARD_DESIGN_OPTIONS: { id: CardDesign; label: string; desc: string; swatch: string }[] = [
  {
    id: 'kaca',
    label: 'Kaca',
    desc: 'Tembus cahaya',
    swatch: 'linear-gradient(135deg, #1a497d 0%, #0d2a54 55%, #060f22 100%)',
  },
  {
    id: 'sumi',
    label: 'Sumi gelap',
    desc: 'Arang matte',
    swatch: 'linear-gradient(135deg, #1f2430 0%, #0c0d12 100%)',
  },
  {
    id: 'washi',
    label: 'Washi terang',
    desc: 'Kertas hangat',
    swatch: 'linear-gradient(135deg, #f6f3eb 0%, #dfd7c4 100%)',
  },
  {
    id: 'sage',
    label: 'Hijau Sage',
    desc: 'Olive tenang',
    swatch: 'linear-gradient(135deg, #4b5d47 0%, #232c22 100%)',
  },
  {
    id: 'cobalt',
    label: 'Biru Malam',
    desc: 'Safir dalam',
    swatch: 'linear-gradient(135deg, #1d4ed8 0%, #0c1c44 100%)',
  },
  {
    id: 'terracotta',
    label: 'Tembaga',
    desc: 'Perunggu hangat',
    swatch: 'linear-gradient(135deg, #9a5237 0%, #4c261a 100%)',
  },
];

const FOLD_MODE_OPTIONS: { id: FoldMode; label: string; desc: string }[] = [
  { id: 'folded', label: 'Lipat (Cover)', desc: 'Fold 7 ~412px' },
  { id: 'standard', label: 'Standar', desc: 'Responsif otomatis' },
  { id: 'unfolded', label: 'Terbuka (Dalam)', desc: 'Rail · Fold 7' },
];

export function SettingsView({
  profile,
  settings,
  onUpdateProfile,
  onUpdateSettings,
  totalBudget,
  transactionCount,
  cardDesign,
  onChangeCardDesign,
  accentId,
  onChangeAccent,
  foldMode,
  onChangeFoldMode,
  themeMode,
  onChangeThemeMode,
  onBack,
  onOpenBudget,
  onOpenImportExcel,
  onExportExcel,
  onExportJson,
  onExportCsv,
  onResetAllData,
  config,
  onChangeConfig,
  tier,
  onChangeTier,
  backdropId,
  onChangeBackdrop,
}: SettingsViewProps) {
  const [showAdvancedGlass, setShowAdvancedGlass] = useState(false);

  const update = <K extends keyof GlassConfig>(k: K, v: GlassConfig[K]) => {
    onChangeConfig({ ...config, [k]: v });
  };

  return (
    <div className="space-y-5">
      {/* Header & Profil */}
      <LiquidGlassSurface config={config} tier={tier} radius={28} className="p-5 text-white">
        <button
          type="button"
          onClick={onBack}
          className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-white/85 hover:bg-white/20"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Kembali ke Akun</span>
        </button>

        <h1 className="font-display text-2xl font-bold tracking-tight">Pengaturan</h1>
        <p className="mt-0.5 text-xs text-white/75">
          Atur profil, warna tampilan, ukuran layar, dan privasi data.
        </p>

        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-white/15 pt-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-white/75">Nama panggilan</label>
            <input
              type="text"
              value={profile.name}
              onChange={(e) => onUpdateProfile({ name: e.target.value })}
              className="w-full rounded-2xl border border-white/20 bg-white/10 px-3.5 py-2 text-sm text-white focus:border-white/50 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-white/75">
              Target gaji bulanan (Rp)
            </label>
            <input
              type="number"
              step={500000}
              value={profile.incomeTarget}
              onChange={(e) => onUpdateProfile({ incomeTarget: Number(e.target.value) })}
              className="w-full rounded-2xl border border-white/20 bg-white/10 px-3.5 py-2 font-mono text-sm text-white tabular-nums focus:border-white/50 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/12 pt-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10">
              <PieChart className="h-4 w-4 text-white/90" />
            </span>
            <div>
              <p className="text-xs font-semibold text-white">Rencana budget aktif</p>
              <p className="text-[11px] text-white/75 tabular-nums">
                {formatRupiah(totalBudget)} · Tabung {settings.savingsPct}% · Gajian tgl {settings.payday}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenBudget}
            className="rounded-full border border-white/25 bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/25"
          >
            Edit Budget
          </button>
        </div>
      </LiquidGlassSurface>

      {/* Tampilan: Mode Tema, Mode Layar, Aksen, & Kartu */}
      <LiquidGlassSurface config={config} tier={tier} radius={26} className="space-y-5 p-5 text-white">
        {/* Theme Mode */}
        <div>
          <h2 className="font-display text-sm font-semibold">Mode Tema</h2>
          <p className="mt-0.5 text-xs text-white/75">
            Mode terang nyaman untuk siang hari & luar ruangan; mode gelap cocok untuk malam hari.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onChangeThemeMode('light')}
              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border px-3 py-2.5 text-xs font-semibold transition-all ${
                themeMode === 'light'
                  ? 'border-white/60 bg-white/24 text-white'
                  : 'border-white/15 bg-white/5 text-white/75 hover:bg-white/12'
              }`}
            >
              <Sun className="h-4 w-4" />
              <span>Terang (Default)</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeThemeMode('dark')}
              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border px-3 py-2.5 text-xs font-semibold transition-all ${
                themeMode === 'dark'
                  ? 'border-white/60 bg-white/24 text-white'
                  : 'border-white/15 bg-white/5 text-white/75 hover:bg-white/12'
              }`}
            >
              <Moon className="h-4 w-4" />
              <span>Gelap</span>
            </button>
          </div>
        </div>

        {/* Fold / Screen Mode (moved out of main header for general-user clarity) */}
        <div className="border-t border-white/15 pt-4">
          <h2 className="font-display text-sm font-semibold">Ukuran Layar (Pratinjau)</h2>
          <p className="mt-0.5 text-xs text-white/75">
            Ubah tampilan antara ponsel lipat sempit, standar, atau layar lebar dengan rail samping.
          </p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {FOLD_MODE_OPTIONS.map((opt) => {
              const active = opt.id === foldMode;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeFoldMode(opt.id)}
                  className={`rounded-2xl border px-3 py-2.5 text-left transition-all ${
                    active
                      ? 'border-white/60 bg-white/20 text-white'
                      : 'border-white/15 bg-white/5 text-white/75 hover:bg-white/12'
                  }`}
                >
                  <p className="text-xs font-semibold">{opt.label}</p>
                  <p className="mt-0.5 text-[10px] text-white/70">{opt.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Accent Swatches */}
        <div className="border-t border-white/15 pt-4">
          <h2 className="font-display text-sm font-semibold">Warna Aksen</h2>
          <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-8">
            {ACCENT_PRESETS.map((a) => {
              const active = a.id === accentId;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => onChangeAccent(a.id)}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-2 text-[10px] font-medium transition-all ${
                    active
                      ? 'border-white/60 bg-white/18 text-white'
                      : 'border-white/12 bg-white/5 text-white/75 hover:bg-white/12'
                  }`}
                >
                  <span
                    className={`h-5 w-5 rounded-full ${
                      active ? 'ring-2 ring-white ring-offset-1 ring-offset-slate-900' : ''
                    }`}
                    style={{ backgroundColor: a.color }}
                  />
                  <span className="truncate">{a.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Card Designs (6 curated materials) */}
        <div className="border-t border-white/15 pt-4">
          <h2 className="font-display text-sm font-semibold">Desain Kartu Dompet</h2>
          <p className="mt-0.5 text-xs text-white/75">
            Pilih material kartu yang nyaman di mode terang maupun gelap.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {CARD_DESIGN_OPTIONS.map((opt) => {
              const active = opt.id === cardDesign;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeCardDesign(opt.id)}
                  className={`flex items-center gap-2.5 rounded-2xl border p-2.5 text-left transition-all ${
                    active
                      ? 'border-white/60 bg-white/20 text-white'
                      : 'border-white/15 bg-white/5 text-white/75 hover:bg-white/12'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-9 w-7 shrink-0 rounded-lg border border-white/20 shadow-sm"
                    style={{ backgroundImage: opt.swatch }}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold">{opt.label}</p>
                    <p className="truncate text-[10px] text-white/70">{opt.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </LiquidGlassSurface>

      {/* Gaya Kaca & Latar (Simple presets first, advanced sliders collapsed) */}
      <LiquidGlassSurface config={config} tier={tier} radius={26} className="p-5 text-white">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-semibold">Latar & Kejernihan Kaca</h2>
            <p className="text-xs text-white/75">Pilih suasana latar dan kejernihan panel.</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() =>
                onChangeConfig({
                  ...DEFAULT_GLASS_CONFIG,
                  frost: 1,
                  tintOpacity: 0.08,
                  dispersion: 0.45,
                  shine: 0.85,
                  darkGlass: false,
                })
              }
              className={`rounded-full border px-3 py-1 text-xs font-medium ${
                config.frost <= 1 && !config.darkGlass
                  ? 'border-white/60 bg-white/25 text-white'
                  : 'border-white/20 bg-white/5 text-white/75 hover:bg-white/15'
              }`}
            >
              Bening
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeConfig({
                  ...config,
                  frost: 5,
                  tintOpacity: 0.2,
                  dispersion: 0.2,
                  shine: 0.6,
                  darkGlass: false,
                })
              }
              className={`rounded-full border px-3 py-1 text-xs font-medium ${
                config.frost >= 4 && !config.darkGlass
                  ? 'border-white/60 bg-white/25 text-white'
                  : 'border-white/20 bg-white/5 text-white/75 hover:bg-white/15'
              }`}
            >
              Buram
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeConfig({
                  ...config,
                  frost: 2,
                  tintOpacity: 0.3,
                  dispersion: 0.35,
                  shine: 0.8,
                  darkGlass: true,
                })
              }
              className={`rounded-full border px-3 py-1 text-xs font-medium ${
                config.darkGlass
                  ? 'border-white/60 bg-white/25 text-white'
                  : 'border-white/20 bg-white/5 text-white/75 hover:bg-white/15'
              }`}
            >
              Gelap
            </button>
          </div>
        </div>

        {/* Backdrop Picker (8 options: 5 lightweight adaptive gradients + 3 photos) */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {BACKDROP_OPTIONS.map((bg) => {
            const active = bg.id === backdropId;
            const gradientSwatch: Partial<Record<BackdropId, string>> = {
              aurora:
                themeMode === 'light'
                  ? 'radial-gradient(circle at 15% 20%, rgba(139,92,246,0.68), transparent 65%), radial-gradient(circle at 86% 22%, rgba(34,211,238,0.72), transparent 65%), radial-gradient(circle at 82% 85%, rgba(244,114,182,0.65), transparent 65%), #e8e2ff'
                  : 'radial-gradient(circle at 15% 20%, rgba(139,92,246,0.85), transparent 65%), radial-gradient(circle at 86% 22%, rgba(34,211,238,0.72), transparent 65%), radial-gradient(circle at 82% 85%, rgba(244,114,182,0.75), transparent 65%), #120d3a',
              ocean:
                themeMode === 'light'
                  ? 'radial-gradient(circle at 20% 25%, rgba(56,189,248,0.7), transparent 65%), radial-gradient(circle at 85% 75%, rgba(20,184,166,0.55), transparent 65%), #e0f2fe'
                  : 'radial-gradient(circle at 20% 25%, rgba(14,165,233,0.55), transparent 65%), radial-gradient(circle at 85% 75%, rgba(13,148,136,0.5), transparent 65%), #07192b',
              sage_mist:
                themeMode === 'light'
                  ? 'radial-gradient(circle at 25% 20%, rgba(163,184,153,0.65), transparent 68%), radial-gradient(circle at 80% 80%, rgba(209,213,186,0.72), transparent 65%), #f1f3ec'
                  : 'radial-gradient(circle at 25% 20%, rgba(141,160,114,0.4), transparent 68%), radial-gradient(circle at 80% 80%, rgba(74,90,68,0.45), transparent 65%), #141711',
              sunset:
                themeMode === 'light'
                  ? 'radial-gradient(circle at 18% 20%, rgba(253,186,116,0.65), transparent 68%), radial-gradient(circle at 82% 82%, rgba(244,114,182,0.48), transparent 68%), #fff1eb'
                  : 'radial-gradient(circle at 18% 20%, rgba(217,119,6,0.36), transparent 68%), radial-gradient(circle at 82% 82%, rgba(157,23,77,0.42), transparent 68%), #1b111c',
              minimal:
                themeMode === 'light'
                  ? 'linear-gradient(180deg, #f8fafc 0%, #e2e8f0 100%)'
                  : 'linear-gradient(180deg, #0b0f17 0%, #05070b 100%)',
            };
            const swatchBg = gradientSwatch[bg.id];
            return (
              <button
                key={bg.id}
                type="button"
                onClick={() => onChangeBackdrop(bg.id)}
                className={`overflow-hidden rounded-2xl border text-left transition-all ${
                  active ? 'border-white/70 ring-2 ring-white/30' : 'border-white/15'
                }`}
              >
                {swatchBg ? (
                  <div className="h-14 w-full" style={{ background: swatchBg }} />
                ) : (
                  <img
                    src={bg.src}
                    alt={bg.label}
                    referrerPolicy="no-referrer"
                    className="h-14 w-full object-cover"
                  />
                )}
                <div className="bg-black/45 px-2.5 py-1.5">
                  <p className="truncate text-[11px] font-semibold text-white">{bg.label}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Collapsible Advanced Optics */}
        <div className="mt-4 border-t border-white/15 pt-3">
          <button
            type="button"
            onClick={() => setShowAdvancedGlass((v) => !v)}
            className="flex w-full items-center justify-between py-1 text-xs font-medium text-white/80 hover:text-white"
          >
            <span>Kalibrasi kaca & kompatibilitas Android (lanjutan)</span>
            {showAdvancedGlass ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>

          {showAdvancedGlass && (
            <div className="mt-3 space-y-4">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {ANDROID_TIERS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeTier(item.id)}
                    className={`rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                      tier === item.id
                        ? 'border-white/60 bg-white/20 text-white'
                        : 'border-white/15 bg-white/5 text-white/75 hover:bg-white/15'
                    }`}
                  >
                    {item.shortLabel}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {[
                  { label: 'Tingkat Buram', key: 'frost' as const, min: 0, max: 10, step: 1, val: config.frost },
                  { label: 'Kepekatan Lapisan', key: 'tintOpacity' as const, min: 0.04, max: 0.45, step: 0.02, val: config.tintOpacity },
                  { label: 'Bias Warna Tepi', key: 'dispersion' as const, min: 0, max: 1, step: 0.05, val: config.dispersion },
                  { label: 'Kilau Garis Tepi', key: 'shine' as const, min: 0.1, max: 1, step: 0.05, val: config.shine },
                ].map((s) => (
                  <div key={s.key}>
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="text-white/80">{s.label}</span>
                      <span className="font-mono text-white tabular-nums">{s.val}</span>
                    </div>
                    <input
                      type="range"
                      min={s.min}
                      max={s.max}
                      step={s.step}
                      value={s.val}
                      onChange={(e) => update(s.key, Number(e.target.value))}
                      className="h-1.5 w-full cursor-pointer accent-white"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </LiquidGlassSurface>

      {/* Keamanan & Privasi */}
      <LiquidGlassSurface config={config} tier={tier} radius={26} className="p-5 text-white">
        <div className="mb-3 flex items-center gap-2">
          <Lock className="h-4 w-4 text-white/85" />
          <h2 className="font-display text-sm font-semibold">Privasi & Cadangan</h2>
        </div>

        <div className="divide-y divide-white/10 text-xs">
          {[
            {
              label: 'Kunci aplikasi dengan biometrik / PIN',
              checked: settings.appLock,
              onChange: (v: boolean) => onUpdateSettings({ appLock: v }),
            },
            {
              label: 'Sembunyikan nominal saat baru dibuka',
              checked: settings.hideOnOpen,
              onChange: (v: boolean) => onUpdateSettings({ hideOnOpen: v }),
            },
            {
              label: 'Cadangkan otomatis ke Google Drive',
              checked: settings.autoSync,
              onChange: (v: boolean) => onUpdateSettings({ autoSync: v }),
            },
          ].map((row) => (
            <label
              key={row.label}
              className="flex cursor-pointer items-center justify-between py-2.5"
            >
              <span className="text-white/85">{row.label}</span>
              <input
                type="checkbox"
                checked={row.checked}
                onChange={(e) => row.onChange(e.target.checked)}
                className="h-4 w-4 rounded accent-white"
              />
            </label>
          ))}
        </div>
      </LiquidGlassSurface>

      {/* Data Lokal */}
      <LiquidGlassSurface config={config} tier={tier} radius={26} className="p-5 text-white">
        <div>
          <h2 className="font-display text-sm font-semibold">Data Lokal</h2>
          <p className="text-xs text-white/75 tabular-nums">
            {transactionCount} transaksi tersimpan aman di perangkat ini
          </p>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={onOpenImportExcel}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:brightness-105 sm:col-span-2"
            style={{ backgroundColor: 'var(--zh-accent, #7DD3FC)' }}
          >
            <Upload className="h-3.5 w-3.5" />
            Impor Excel / CSV (.xlsx, .xls, .csv)
          </button>
          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/20"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-300" />
            Unduh Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/20"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh CSV
          </button>
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/20"
          >
            <FileJson className="h-3.5 w-3.5" />
            Backup JSON
          </button>
          <button
            type="button"
            onClick={onResetAllData}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-rose-400/30 bg-rose-500/15 px-4 py-2.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Hapus Semua Data
          </button>
        </div>
      </LiquidGlassSurface>
    </div>
  );
}
