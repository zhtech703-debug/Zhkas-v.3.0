import React from 'react';
import { Camera, Eye, EyeOff, Handshake, Mic, Plus } from 'lucide-react';
import { useThemeMode } from '../../lib/themeContext';
import { AndroidTier, GlassConfig } from '../../types/glass';
import { LiquidGlassSurface } from '../LiquidGlassSurface';

interface ShortcutDeckProps {
  budgetPct: number;
  activeDebtCount: number;
  hideBalance: boolean;
  accentColor: string;
  isCompact?: boolean;
  config: GlassConfig;
  tier: AndroidTier;
  onToggleHideBalance: () => void;
  onOpenBudget: () => void;
  onOpenPinjaman: () => void;
  onQuickExpense: () => void;
  onScanReceipt: () => void;
  onVoiceEntry: () => void;
}

/**
 * Modern sculpted shortcut deck inspired by the tactile bento reference:
 * - Vertical liquid-fill capsule meter (Budget remaining)
 * - Centered tactile pulse shortcut (Catat Cepat / Scan / Suara)
 * - Compact Privacy toggle tile (Hide/Show balance)
 * - Circular ring counter tile (Active loans)
 */
export function ShortcutDeck({
  budgetPct,
  activeDebtCount,
  hideBalance,
  accentColor,
  isCompact = false,
  config,
  tier,
  onToggleHideBalance,
  onOpenBudget,
  onOpenPinjaman,
  onQuickExpense,
  onScanReceipt,
  onVoiceEntry,
}: ShortcutDeckProps) {
  const isLight = useThemeMode() === 'light';
  const remainingPct = Math.max(0, Math.min(100, 100 - budgetPct));
  const fillColor = budgetPct >= 85 ? (isLight ? '#d97706' : '#fbbf24') : accentColor;

  const ringRadius = 18;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringRatio = activeDebtCount === 0 ? 1 : Math.min(0.88, Math.max(0.22, activeDebtCount / 6));
  const ringOffset = ringCirc * (1 - ringRatio);

  const wellBg = isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(2, 6, 23, 0.42)';
  const wellBorder = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.1)';

  return (
    <div
      className={`grid gap-3 ${
        isCompact ? 'grid-cols-3' : 'grid-cols-3 sm:grid-cols-12'
      }`}
    >
      {/* 1. Vertical Liquid-Fill Capsule Meter — Sisa Budget */}
      <button
        type="button"
        onClick={onOpenBudget}
        aria-label={`Sisa budget ${remainingPct}%`}
        className={`group text-left transition-transform duration-200 hover:-translate-y-0.5 active:scale-[0.98] ${
          isCompact ? 'col-span-1' : 'col-span-1 sm:col-span-3'
        }`}
      >
        <LiquidGlassSurface
          config={config}
          tier={tier}
          radius={26}
          interactive={false}
          className="flex h-[156px] flex-col items-center justify-between p-3.5 text-white"
        >
          <div className="text-center">
            <p className="font-display text-sm font-bold tabular-nums leading-none">
              {remainingPct}%
            </p>
            <p className="mt-1 text-[10px] font-medium text-white/70">sisa budget</p>
          </div>

          <div
            className="relative flex h-[78px] w-[32px] items-end overflow-hidden rounded-full border p-[3px]"
            style={{ backgroundColor: wellBg, borderColor: wellBorder }}
          >
            <div
              className="w-full rounded-full transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                height: `${Math.max(12, remainingPct)}%`,
                background: `linear-gradient(180deg, ${fillColor} 0%, ${fillColor}cc 100%)`,
                boxShadow: isLight ? 'none' : `0 -2px 12px ${fillColor}66`,
              }}
            />
          </div>
        </LiquidGlassSurface>
      </button>

      {/* 2. Center Sculpted Quick-Capture Pad — Catat Cepat / Scan / Suara */}
      <div className={isCompact ? 'col-span-1' : 'col-span-1 sm:col-span-5'}>
        <LiquidGlassSurface
          config={config}
          tier={tier}
          radius={26}
          interactive={false}
          className="flex h-[156px] flex-col items-center justify-between p-3.5 text-white"
        >
          <p className="text-[11px] font-semibold text-white/80">Pintasan</p>

          <button
            type="button"
            onClick={onQuickExpense}
            aria-label="Catat transaksi cepat"
            className="group relative flex h-[60px] w-[60px] items-center justify-center rounded-full border transition-transform duration-200 hover:scale-105 active:scale-95"
            style={{
              backgroundColor: wellBg,
              borderColor: wellBorder,
              boxShadow: isLight
                ? 'inset 0 2px 6px rgba(15,23,42,0.08)'
                : 'inset 0 2px 10px rgba(0,0,0,0.45)',
            }}
          >
            <span
              className="flex h-10 w-10 items-center justify-center rounded-full transition-transform duration-200 group-hover:scale-105"
              style={{
                background: `radial-gradient(circle at 35% 30%, #ffffff55 0%, ${accentColor} 58%, ${accentColor}cc 100%)`,
                boxShadow: isLight ? `0 3px 10px ${accentColor}55` : `0 0 18px ${accentColor}88`,
              }}
            >
              <Plus className="h-5 w-5 text-slate-950" />
            </span>
          </button>

          <div className="flex w-full items-center justify-center gap-2">
            <button
              type="button"
              onClick={onScanReceipt}
              aria-label="Scan struk"
              title="Scan Struk"
              className="flex h-8 flex-1 items-center justify-center gap-1 rounded-full border border-white/15 bg-white/10 px-2 text-[10.5px] font-semibold text-white hover:bg-white/20"
            >
              <Camera className="h-3.5 w-3.5 shrink-0" />
              {!isCompact && <span className="hidden sm:inline">Scan</span>}
            </button>
            <button
              type="button"
              onClick={onVoiceEntry}
              aria-label="Catat suara"
              title="Catat Suara"
              className="flex h-8 flex-1 items-center justify-center gap-1 rounded-full border border-white/15 bg-white/10 px-2 text-[10.5px] font-semibold text-white hover:bg-white/20"
            >
              <Mic className="h-3.5 w-3.5 shrink-0" />
              {!isCompact && <span className="hidden sm:inline">Suara</span>}
            </button>
          </div>
        </LiquidGlassSurface>
      </div>

      {/* 3. Right Stacked Tiles — Privacy Switch + Active Loans Dial */}
      <div
        className={`flex h-[156px] flex-col gap-3 ${
          isCompact ? 'col-span-1' : 'col-span-1 sm:col-span-4'
        }`}
      >
        {/* Privacy Toggle Tile */}
        <button
          type="button"
          onClick={onToggleHideBalance}
          aria-label={hideBalance ? 'Tampilkan saldo' : 'Sembunyikan saldo'}
          className="flex-1 text-left transition-transform duration-150 active:scale-[0.98]"
        >
          <LiquidGlassSurface
            config={config}
            tier={tier}
            radius={22}
            interactive={false}
            className="flex h-full flex-col justify-between px-3.5 py-2.5 text-white"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-[10.5px] font-semibold text-white/80">
                Privasi
              </span>
              {hideBalance ? (
                <EyeOff className="h-3.5 w-3.5 shrink-0 text-amber-300" />
              ) : (
                <Eye className="h-3.5 w-3.5 shrink-0 text-white/60" />
              )}
            </div>
            <div
              className="flex h-6 w-11 items-center rounded-full border p-0.5 transition-colors"
              style={{
                backgroundColor: hideBalance ? accentColor : wellBg,
                borderColor: hideBalance ? accentColor : wellBorder,
              }}
            >
              <span
                className={`block h-4 w-4 rounded-full bg-white shadow transition-transform duration-200 ${
                  hideBalance ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </div>
          </LiquidGlassSurface>
        </button>

        {/* Active Loans Ring Counter Tile */}
        <button
          type="button"
          onClick={onOpenPinjaman}
          aria-label={`Buka Buku Pinjaman (${activeDebtCount} aktif)`}
          className="flex-1 text-left transition-transform duration-150 active:scale-[0.98]"
        >
          <LiquidGlassSurface
            config={config}
            tier={tier}
            radius={22}
            interactive={false}
            className="flex h-full items-center justify-between gap-2 px-3.5 py-2 text-white"
          >
            <div className="min-w-0">
              <p className="flex items-center gap-1 truncate text-[10.5px] font-semibold text-white/80">
                <Handshake className="h-3.5 w-3.5 shrink-0" />
                {!isCompact && <span className="hidden sm:inline">Pinjaman</span>}
              </p>
              <p className="text-[10px] text-white/65">
                {activeDebtCount > 0 ? `${activeDebtCount} aktif` : 'Lunas'}
              </p>
            </div>
            <div className="relative flex h-11 w-11 shrink-0 items-center justify-center">
              <svg viewBox="0 0 44 44" className="h-11 w-11 -rotate-90">
                <circle
                  cx="22"
                  cy="22"
                  r={ringRadius}
                  fill="none"
                  stroke={isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.16)'}
                  strokeWidth="4"
                />
                <circle
                  cx="22"
                  cy="22"
                  r={ringRadius}
                  fill="none"
                  stroke={activeDebtCount > 0 ? (isLight ? '#0369a1' : accentColor) : '#10b981'}
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <span className="absolute font-display text-xs font-bold tabular-nums">
                {activeDebtCount}
              </span>
            </div>
          </LiquidGlassSurface>
        </button>
      </div>
    </div>
  );
}
