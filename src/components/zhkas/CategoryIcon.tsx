import React from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  Car,
  Clapperboard,
  Handshake,
  HeartPulse,
  Receipt,
  ShoppingBag,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { CATEGORY_META, CategoryKey } from '../../data/zhkasData';
import { useThemeMode } from '../../lib/themeContext';

const LIGHT_CATEGORY_STYLE: Record<CategoryKey, { color: string; bg: string }> = {
  makan: { color: '#0369a1', bg: 'rgba(2, 132, 199, 0.12)' },
  transport: { color: '#4338ca', bg: 'rgba(79, 70, 229, 0.12)' },
  belanja: { color: '#be185d', bg: 'rgba(219, 39, 119, 0.12)' },
  tagihan: { color: '#b45309', bg: 'rgba(217, 119, 6, 0.13)' },
  hiburan: { color: '#7e22ce', bg: 'rgba(147, 51, 234, 0.12)' },
  kesehatan: { color: '#be123c', bg: 'rgba(225, 29, 72, 0.12)' },
  hutang: { color: '#c2410c', bg: 'rgba(234, 88, 12, 0.12)' },
  pemasukan: { color: '#047857', bg: 'rgba(5, 150, 105, 0.12)' },
  transfer: { color: '#6d28d9', bg: 'rgba(124, 58, 237, 0.12)' },
  lainnya: { color: '#334155', bg: 'rgba(71, 85, 105, 0.12)' },
};

interface CategoryIconProps {
  category: CategoryKey;
  size?: 'sm' | 'md';
}

export function CategoryIcon({ category, size = 'md' }: CategoryIconProps) {
  const isLight = useThemeMode() === 'light';
  const meta = CATEGORY_META[category] ?? CATEGORY_META.lainnya;
  const lightStyle = LIGHT_CATEGORY_STYLE[category] ?? LIGHT_CATEGORY_STYLE.lainnya;
  const box = size === 'sm' ? 'h-9 w-9 rounded-xl' : 'h-10 w-10 rounded-2xl';
  const iconCls = size === 'sm' ? 'h-4 w-4' : 'h-[18px] w-[18px]';

  const renderGlyph = () => {
    switch (category) {
      case 'makan':
        return <Utensils className={iconCls} />;
      case 'transport':
        return <Car className={iconCls} />;
      case 'belanja':
        return <ShoppingBag className={iconCls} />;
      case 'tagihan':
        return <Receipt className={iconCls} />;
      case 'hiburan':
        return <Clapperboard className={iconCls} />;
      case 'kesehatan':
        return <HeartPulse className={iconCls} />;
      case 'hutang':
        return <Handshake className={iconCls} />;
      case 'pemasukan':
        return <ArrowDownLeft className={iconCls} />;
      case 'transfer':
        return <ArrowLeftRight className={iconCls} />;
      default:
        return <Sparkles className={iconCls} />;
    }
  };

  return (
    <div
      className={`flex shrink-0 items-center justify-center border backdrop-blur-md ${
        isLight ? 'border-slate-900/8' : 'border-white/15'
      } ${box}`}
      style={{
        backgroundColor: isLight ? lightStyle.bg : meta.soft,
        color: isLight ? lightStyle.color : meta.accent,
      }}
    >
      {renderGlyph()}
    </div>
  );
}

