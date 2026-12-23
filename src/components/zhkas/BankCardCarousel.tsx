import React, { useRef, useState } from 'react';
import { Wifi } from 'lucide-react';
import { BankAccount, CardDesign } from '../../data/zhkasData';
import { formatRupiahParts } from '../../lib/format';
import { AndroidTier, GlassConfig } from '../../types/glass';
import { LiquidGlassSurface } from '../LiquidGlassSurface';

export interface AccountWithBalance extends BankAccount {
  balance: number;
}

interface BankCardCarouselProps {
  accounts: AccountWithBalance[];
  hideBalance: boolean;
  cardDesign: CardDesign;
  config: GlassConfig;
  tier: AndroidTier;
  columns?: 2 | 3;
  isCompact?: boolean;
  onSelectAccount?: (accountId: string) => void;
}

function getCardStyle(acc: AccountWithBalance, design: CardDesign): {
  bg: string;
  textClass: string;
  subTextClass: string;
  borderClass: string;
} {
  if (design === 'sumi') {
    return {
      bg: 'linear-gradient(145deg, rgba(16,18,24,0.92) 0%, rgba(10,11,16,0.95) 55%, rgba(28,31,42,0.88) 100%)',
      textClass: 'text-white',
      subTextClass: 'text-white/65',
      borderClass: 'border-white/12',
    };
  }
  if (design === 'washi') {
    return {
      bg: 'linear-gradient(145deg, rgba(246,243,235,0.92) 0%, rgba(235,230,218,0.9) 55%, rgba(248,245,239,0.94) 100%)',
      textClass: 'text-slate-900',
      subTextClass: 'text-slate-600',
      borderClass: 'border-slate-900/12',
    };
  }
  if (design === 'sage') {
    return {
      bg: 'linear-gradient(145deg, rgba(58,72,56,0.94) 0%, rgba(35,44,34,0.96) 55%, rgba(74,90,68,0.9) 100%)',
      textClass: 'text-white',
      subTextClass: 'text-white/75',
      borderClass: 'border-white/15',
    };
  }
  if (design === 'cobalt') {
    return {
      bg: 'linear-gradient(145deg, rgba(22,52,112,0.94) 0%, rgba(12,28,68,0.96) 58%, rgba(34,76,148,0.9) 100%)',
      textClass: 'text-white',
      subTextClass: 'text-white/75',
      borderClass: 'border-white/15',
    };
  }
  if (design === 'terracotta') {
    return {
      bg: 'linear-gradient(145deg, rgba(122,68,48,0.94) 0%, rgba(76,38,26,0.96) 58%, rgba(146,86,62,0.9) 100%)',
      textClass: 'text-white',
      subTextClass: 'text-white/75',
      borderClass: 'border-white/15',
    };
  }
  return {
    bg: acc.gradient,
    textClass: 'text-white',
    subTextClass: 'text-white/75',
    borderClass: 'border-white/15',
  };
}

function WalletCard({
  acc,
  hideBalance,
  cardDesign,
  config,
  tier,
  onSelect,
}: {
  acc: AccountWithBalance;
  hideBalance: boolean;
  cardDesign: CardDesign;
  config: GlassConfig;
  tier: AndroidTier;
  onSelect?: () => void;
}) {
  const parts = formatRupiahParts(acc.balance);
  const style = getCardStyle(acc, cardDesign);
  const [sheen, setSheen] = useState({ x: 30, y: 20, active: false });

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setSheen({
      x: ((e.clientX - r.left) / r.width) * 100,
      y: ((e.clientY - r.top) / r.height) * 100,
      active: true,
    });
  };

  const inner = (
    <div
      onPointerMove={handleMove}
      onPointerLeave={() => setSheen((s) => ({ ...s, active: false }))}
      className="relative overflow-hidden rounded-[26px]"
    >
      <LiquidGlassSurface
        config={{
          ...config,
          darkGlass: cardDesign !== 'washi' && cardDesign !== 'kaca',
          tintOpacity:
            cardDesign === 'kaca'
              ? Math.max(0.06, config.tintOpacity * 0.8)
              : cardDesign === 'washi'
                ? 0.04
                : 0.18,
        }}
        tier={tier}
        radius={26}
        interactive={false}
        themeMode={cardDesign === 'washi' ? 'light' : 'dark'}
        className={`relative p-5 ${cardDesign === 'washi' ? '' : 'zh-keep-dark'} ${style.textClass}`}
        style={{ backgroundImage: style.bg }}
      >
        {/* Subtle pointer-reactive sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: sheen.active ? 1 : 0,
            background: `radial-gradient(220px circle at ${sheen.x}% ${sheen.y}%, rgba(255,255,255,${cardDesign === 'washi' ? '0.45' : '0.18'}), transparent 65%)`,
          }}
        />

        <div className="relative z-10 flex items-start justify-between">
          <div>
            <p className="font-display text-lg font-bold tracking-tight">{acc.bank}</p>
            <p className={`text-[11px] ${style.subTextClass}`}>
              {acc.kind} · {acc.cardType}
            </p>
          </div>
          <Wifi className={`h-4 w-4 rotate-90 ${style.subTextClass}`} />
        </div>

        <div className="relative z-10 mt-6">
          <p className={`text-[11px] ${style.subTextClass}`}>Saldo tersedia</p>
          <div className="mt-1 flex items-baseline gap-1 font-display tabular-nums">
            {hideBalance ? (
              <span className="text-2xl font-bold tracking-widest opacity-85">
                ••••••••
              </span>
            ) : (
              <>
                <span className={`text-sm font-semibold ${style.subTextClass}`}>
                  {parts.prefix}
                </span>
                <span className="text-2xl font-bold tracking-tight">
                  {parts.body}
                </span>
              </>
            )}
          </div>
        </div>

        <div
          className={`relative z-10 mt-5 flex items-center justify-between border-t pt-3 text-[11px] ${style.borderClass} ${style.subTextClass}`}
        >
          <span className="font-mono tracking-wider">{acc.cardNumber}</span>
          <span className="font-display font-bold tracking-wide">{acc.network}</span>
        </div>
      </LiquidGlassSurface>
    </div>
  );

  if (!onSelect) return inner;

  return (
    <button
      type="button"
      onClick={onSelect}
      className="group w-full text-left transition-transform duration-200 hover:-translate-y-0.5 active:scale-[0.99]"
    >
      {inner}
    </button>
  );
}

export function BankCardCarousel({
  accounts,
  hideBalance,
  cardDesign,
  config,
  tier,
  columns = 3,
  isCompact = false,
  onSelectAccount,
}: BankCardCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [dragOffset, setDragOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startXRef = useRef(0);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    setDragging(true);
    startXRef.current = e.clientX;
    setDragOffset(0);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    setDragOffset(e.clientX - startXRef.current);
  };

  const finishDrag = () => {
    if (!dragging) return;
    if (dragOffset < -46 && activeIndex < accounts.length - 1) {
      setActiveIndex((i) => i + 1);
    } else if (dragOffset > 46 && activeIndex > 0) {
      setActiveIndex((i) => i - 1);
    }
    setDragging(false);
    setDragOffset(0);
  };

  return (
    <div className="space-y-3">
      {/* Desktop / Unfolded Grid */}
      {!isCompact && (
        <div
          className={`hidden gap-4 lg:grid ${
            columns === 2 ? 'lg:grid-cols-2' : 'lg:grid-cols-3'
          }`}
        >
          {accounts.map((acc) => (
            <WalletCard
              key={acc.id}
              acc={acc}
              hideBalance={hideBalance}
              cardDesign={cardDesign}
              config={config}
              tier={tier}
              onSelect={onSelectAccount ? () => onSelectAccount(acc.id) : undefined}
            />
          ))}
        </div>
      )}

      {/* Mobile / Folded Swipeable Carousel */}
      <div className={isCompact ? 'block' : 'lg:hidden'}>
        <div
          className="overflow-hidden touch-pan-y"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
        >
          <div
            className={`flex ${
              dragging
                ? 'transition-none'
                : 'transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'
            }`}
            style={{
              transform: `translate3d(calc(-${activeIndex * 100}% + ${dragOffset}px), 0, 0)`,
            }}
          >
            {accounts.map((acc) => (
              <div key={acc.id} className="w-full shrink-0 px-0.5">
                <WalletCard
                  acc={acc}
                  hideBalance={hideBalance}
                  cardDesign={cardDesign}
                  config={config}
                  tier={tier}
                  onSelect={onSelectAccount ? () => onSelectAccount(acc.id) : undefined}
                />
              </div>
            ))}
          </div>
        </div>

        <div className="mt-2 flex items-center justify-center gap-1">
          {accounts.map((acc, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={acc.id}
                type="button"
                aria-label={`Lihat kartu ${acc.bank}`}
                onClick={() => setActiveIndex(idx)}
                className="flex h-8 items-center justify-center px-1.5"
              >
                <span
                  className={`block h-1.5 rounded-full transition-all duration-200 ${
                    active ? 'w-6 bg-white' : 'w-1.5 bg-white/35 hover:bg-white/60'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
