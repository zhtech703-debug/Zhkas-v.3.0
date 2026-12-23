import React, { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { AndroidTier, GlassConfig } from '../types/glass';
import { LiquidGlassSurface } from './LiquidGlassSurface';

export interface DraggableNavItem {
  id: string;
  label: string;
  badge?: number;
  renderIcon: (opts: { active: boolean; proximity: number; triggerCount: number }) => React.ReactNode;
}

interface DraggableLiquidNavbarProps {
  items: DraggableNavItem[];
  selectedIndex: number;
  onSelect: (index: number) => void;
  config: GlassConfig;
  tier: AndroidTier;
  orientation?: 'horizontal' | 'vertical';
  showLabels?: boolean;
  showPill?: boolean;
  themeMode?: 'light' | 'dark';
  accentTextClass?: string;
  className?: string;
}

/**
 * Crystal-Clear iOS 26 / ZhKas Kotlin Demo Draggable Liquid Glass Navbar:
 * - Free 2D droplet pulling: hold and drag the clear glass lens freely out of the
 *   bar in both X and Y with requestAnimationFrame spring-damper inertia.
 * - Supports both horizontal bottom dock (Lipat / Standar) and vertical side rail
 *   (Terbuka / Foldable unfolded mode).
 * - Nearest tab lights up as a drop target with light haptic tick; releasing far
 *   away from the bar springs the droplet gracefully back to its home tab.
 */
export function DraggableLiquidNavbar({
  items,
  selectedIndex,
  onSelect,
  config,
  tier,
  orientation = 'horizontal',
  showLabels = true,
  showPill = true,
  themeMode = 'dark',
  accentTextClass = 'text-white',
  className = '',
}: DraggableLiquidNavbarProps) {
  const isLight = themeMode === 'light';
  const isVertical = orientation === 'vertical';
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const [dropTargetIdx, setDropTargetIdx] = useState<number>(-1);
  const [triggers, setTriggers] = useState<number[]>(() =>
    items.map((_, i) => (i === selectedIndex ? 1 : 0))
  );

  // Physics state in pixel space relative to the track origin (for true 2D free drag)
  const physicsRef = useRef({
    pos: selectedIndex, // logical slot index along main axis
    vel: 0,
    targetPos: selectedIndex,
    freeX: 0, // free 2D pull offset away from track slot center
    freeY: 0,
    freeVx: 0,
    freeVy: 0,
    targetFreeX: 0,
    targetFreeY: 0,
    lift: 0,
    liftVel: 0,
    targetLift: 0,
  });

  const [renderState, setRenderState] = useState({
    pos: selectedIndex,
    vel: 0,
    freeX: 0,
    freeY: 0,
    lift: 0,
  });

  const count = items.length;
  const draggingRef = useRef(false);
  const lastHoverRef = useRef(-1);
  const homeIdxRef = useRef(selectedIndex);
  const pointerStartRef = useRef({ startX: 0, startY: 0, moved: false });

  useEffect(() => {
    if (!draggingRef.current) {
      physicsRef.current.targetPos = selectedIndex;
      physicsRef.current.targetFreeX = 0;
      physicsRef.current.targetFreeY = 0;
    }
  }, [selectedIndex]);

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.032, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;

      const p = physicsRef.current;
      const elasticFactor = Math.max(0.35, Math.min(1.6, config.elasticity || 1));

      const stiffness = draggingRef.current ? 310 : 205 * elasticFactor;
      const damping = draggingRef.current ? 26 : 16.5;

      // Primary axis slot spring
      const forcePos = (p.targetPos - p.pos) * stiffness;
      p.vel += (forcePos - p.vel * damping) * dt;
      p.pos += p.vel * dt;

      // Free 2D pull offset spring
      const freeStiff = draggingRef.current ? 340 : 220 * elasticFactor;
      const freeDamp = draggingRef.current ? 26 : 17;
      p.freeVx += ((p.targetFreeX - p.freeX) * freeStiff - p.freeVx * freeDamp) * dt;
      p.freeX += p.freeVx * dt;
      p.freeVy += ((p.targetFreeY - p.freeY) * freeStiff - p.freeVy * freeDamp) * dt;
      p.freeY += p.freeVy * dt;

      // Lift spring
      p.liftVel += ((p.targetLift - p.lift) * 260 - p.liftVel * 19) * dt;
      p.lift += p.liftVel * dt;

      const settled =
        !draggingRef.current &&
        Math.abs(p.targetPos - p.pos) < 0.001 &&
        Math.abs(p.vel) < 0.002 &&
        Math.abs(p.freeX) < 0.15 &&
        Math.abs(p.freeY) < 0.15 &&
        Math.abs(p.targetLift - p.lift) < 0.002;

      setRenderState({
        pos: p.pos,
        vel: p.vel,
        freeX: p.freeX,
        freeY: p.freeY,
        lift: Math.max(0, Math.min(1.25, p.lift)),
      });

      if (!settled || draggingRef.current) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [dragging, selectedIndex, config.elasticity]);

  const reduceMotion = () =>
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  const applyRubberBand = (rawIndex: number) => {
    if (rawIndex < 0) return rawIndex * 0.25;
    if (rawIndex > count - 1) return count - 1 + (rawIndex - (count - 1)) * 0.25;
    return rawIndex;
  };

  const mapPointer = (clientX: number, clientY: number) => {
    const el = trackRef.current;
    if (!el) {
      return { index: selectedIndex, hoverIdx: -1, freeX: 0, freeY: 0, tooFar: false };
    }
    const rect = el.getBoundingClientRect();
    if (isVertical) {
      const slotH = rect.height / count;
      const rawIdx = (clientY - rect.top - slotH * 0.5) / slotH;
      const clampedIdx = applyRubberBand(rawIdx);
      const offX = clientX - (rect.left + rect.width / 2);
      const rubberX = Math.sign(offX) * Math.min(92, Math.abs(offX) * 0.72);
      const offY = clientY - (rect.top + (Math.max(0, Math.min(count - 1, rawIdx)) + 0.5) * slotH);
      const tooFar = Math.abs(offX) > rect.width * 1.45;
      const hoverIdx = tooFar ? -1 : Math.max(0, Math.min(count - 1, Math.round(rawIdx)));
      return {
        index: clampedIdx,
        hoverIdx,
        freeX: rubberX,
        freeY: Math.max(-28, Math.min(28, offY * 0.35)),
        tooFar,
      };
    }

    const slotW = rect.width / count;
    const rawIdx = (clientX - rect.left - slotW * 0.5) / slotW;
    const clampedIdx = applyRubberBand(rawIdx);
    const offY = clientY - (rect.top + rect.height / 2);
    const rubberY = Math.sign(offY) * Math.min(92, Math.abs(offY) * 0.72);
    const offX = clientX - (rect.left + (Math.max(0, Math.min(count - 1, rawIdx)) + 0.5) * slotW);
    const tooFar = Math.abs(offY) > rect.height * 1.85;
    const hoverIdx = tooFar ? -1 : Math.max(0, Math.min(count - 1, Math.round(rawIdx)));
    return {
      index: clampedIdx,
      hoverIdx,
      freeX: Math.max(-28, Math.min(28, offX * 0.35)),
      freeY: rubberY,
      tooFar,
    };
  };

  const triggerTabAnim = (idx: number) => {
    if (!config.postTouchMicroAnim || reduceMotion()) return;
    setTriggers((prev) => items.map((_, i) => (prev[i] ?? 0) + (i === idx ? 1 : 0)));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    homeIdxRef.current = selectedIndex;
    setDragging(true);
    pointerStartRef.current = { startX: e.clientX, startY: e.clientY, moved: false };
    const mapped = mapPointer(e.clientX, e.clientY);
    physicsRef.current.targetPos = mapped.index;
    physicsRef.current.targetFreeX = 0;
    physicsRef.current.targetFreeY = 0;
    physicsRef.current.targetLift = 1;
    lastHoverRef.current = mapped.hoverIdx;
    setDropTargetIdx(mapped.hoverIdx);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const dx = Math.abs(e.clientX - pointerStartRef.current.startX);
    const dy = Math.abs(e.clientY - pointerStartRef.current.startY);
    if (dx > 3 || dy > 3) pointerStartRef.current.moved = true;

    const mapped = mapPointer(e.clientX, e.clientY);
    physicsRef.current.targetPos = mapped.index;
    physicsRef.current.targetFreeX = mapped.freeX;
    physicsRef.current.targetFreeY = mapped.freeY;

    if (mapped.hoverIdx !== lastHoverRef.current) {
      lastHoverRef.current = mapped.hoverIdx;
      setDropTargetIdx(mapped.hoverIdx);
      if (mapped.hoverIdx >= 0 && !reduceMotion() && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(7);
        } catch {
          // Ignore vibrate restrictions
        }
      }
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const mapped = mapPointer(e.clientX, e.clientY);
    const targetIdx =
      mapped.tooFar || mapped.hoverIdx < 0 ? homeIdxRef.current : mapped.hoverIdx;

    draggingRef.current = false;
    setDragging(false);
    setDropTargetIdx(-1);
    lastHoverRef.current = -1;

    physicsRef.current.targetPos = targetIdx;
    physicsRef.current.targetFreeX = 0;
    physicsRef.current.targetFreeY = 0;
    physicsRef.current.targetLift = 0;

    if (targetIdx !== homeIdxRef.current || !pointerStartRef.current.moved) {
      onSelect(targetIdx);
      triggerTabAnim(targetIdx);
    }
  };

  const activePos = renderState.pos;
  const lift = renderState.lift;
  const elastic = Math.max(0.25, Math.min(1.6, config.elasticity || 1));

  // Hydrodynamic stretch proportional to spring velocity
  const velMagnitude = Math.min(0.32, Math.abs(renderState.vel) * 0.032 * elastic);
  const scaleX = isVertical
    ? 1 + lift * 0.24 * elastic - velMagnitude * 0.36
    : 1 + lift * 0.22 * elastic + velMagnitude;
  const scaleY = isVertical
    ? 1 + lift * 0.22 * elastic + velMagnitude
    : 1 + lift * 0.28 * elastic - velMagnitude * 0.42;
  const tiltDeg = Math.max(
    -6,
    Math.min(6, (isVertical ? -renderState.vel : renderState.vel) * 0.45)
  );

  // Specular highlight tracks drag pull vector
  const shineShiftX = 50 + Math.max(-35, Math.min(35, renderState.freeX * 0.6));
  const shineShiftY = 20 + Math.max(-20, Math.min(45, renderState.freeY * 0.5));

  const supportsRefraction = tier === 'android13+';
  const dispersion = supportsRefraction ? Math.max(0.28, config.dispersion) : 0;
  const shine = Math.max(0.55, config.shine);
  const dropletBlur =
    tier === 'android7_11' || tier === 'low_ram'
      ? 0
      : lift > 0.1
        ? 0.4
        : Math.min(1.8, config.frost * 0.75);

  return (
    <LiquidGlassSurface
      config={
        isLight
          ? {
              ...config,
              darkGlass: false,
              frost: Math.max(8, config.frost),
              tintOpacity: Math.max(0.28, config.tintOpacity),
              shadow: Math.max(0.45, config.shadow),
            }
          : config
      }
      tier={tier}
      themeMode={themeMode}
      radius={isVertical ? 34 : 999}
      interactive={false}
      allowOverflow={true}
      className={`select-none touch-none p-1.5 ${
        isLight ? 'border border-slate-900/12 shadow-[0_12px_32px_-10px_rgba(15,23,42,0.28)]' : ''
      } ${className}`}
    >
      <div
        ref={trackRef}
        data-interactive="true"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        className="relative grid cursor-grab items-center active:cursor-grabbing"
        style={
          isVertical
            ? { gridTemplateRows: `repeat(${count}, minmax(0, 1fr))` }
            : { gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }
        }
      >
        {/* Crystal-Clear iOS 26 Free-2D Liquid Glass Droplet Loupe (sits behind z-10 tab icons!) */}
        {showPill && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute z-0 p-[1px]"
            style={
              isVertical
                ? {
                    left: 0,
                    right: 0,
                    top: 0,
                    height: `${100 / count}%`,
                    transform: `translate3d(${renderState.freeX}px, calc(${activePos * 100}% + ${renderState.freeY}px), 0) scale(${scaleX}, ${scaleY}) rotate(${tiltDeg}deg)`,
                    willChange: 'transform',
                  }
                : {
                    top: 0,
                    bottom: 0,
                    left: 0,
                    width: `${100 / count}%`,
                    transform: `translate3d(calc(${activePos * 100}% + ${renderState.freeX}px), ${renderState.freeY - lift * 3.5}px, 0) scale(${scaleX}, ${scaleY}) rotate(${tiltDeg}deg)`,
                    willChange: 'transform',
                  }
            }
          >
            <div
              className={`relative h-full w-full overflow-hidden rounded-full ${
                isLight ? 'border border-slate-900/10' : ''
              }`}
              style={{
                backgroundColor: isLight
                  ? lift > 0.15
                    ? 'rgba(255, 255, 255, 0.72)'
                    : 'rgba(255, 255, 255, 0.96)'
                  : tier === 'low_ram'
                    ? 'rgba(255, 255, 255, 0.28)'
                    : lift > 0.15
                      ? 'rgba(255, 255, 255, 0.03)'
                      : 'rgba(255, 255, 255, 0.09)',
                backdropFilter:
                  dropletBlur > 0
                    ? `blur(${dropletBlur}px) saturate(${supportsRefraction ? 1.88 : 1.25}) contrast(${supportsRefraction ? 1.12 : 1.04}) brightness(${1.06 + lift * 0.09})`
                    : `saturate(${supportsRefraction ? 1.85 : 1.1}) brightness(${1.05 + lift * 0.06})`,
                WebkitBackdropFilter:
                  dropletBlur > 0
                    ? `blur(${dropletBlur}px) saturate(${supportsRefraction ? 1.88 : 1.25}) contrast(${supportsRefraction ? 1.12 : 1.04}) brightness(${1.06 + lift * 0.09})`
                    : `saturate(${supportsRefraction ? 1.85 : 1.1}) brightness(${1.05 + lift * 0.06})`,
                boxShadow: [
                  `inset 0 1.5px 1px rgba(255, 255, 255, ${(isLight ? 0.96 : 0.75 + lift * 0.24).toFixed(2)})`,
                  isLight
                    ? `inset 0 -1px 2px rgba(15, 23, 42, 0.08)`
                    : `inset 0 -1.5px 2px rgba(255, 255, 255, ${(0.35 + lift * 0.35).toFixed(2)})`,
                  dispersion > 0 && !isLight
                    ? `inset ${2 + lift * 1.6}px 0 ${5 + lift * 3}px rgba(56, 189, 248, ${(dispersion * (0.58 + lift * 0.42)).toFixed(2)})`
                    : '',
                  dispersion > 0 && !isLight
                    ? `inset -${2 + lift * 1.6}px 0 ${5 + lift * 3}px rgba(251, 146, 60, ${(dispersion * (0.52 + lift * 0.38)).toFixed(2)})`
                    : '',
                  isLight
                    ? `0 ${Math.round(3 + lift * 8)}px ${Math.round(12 + lift * 14)}px -3px rgba(15, 23, 42, ${(0.14 + lift * 0.14).toFixed(2)})`
                    : `0 ${Math.round(5 + lift * 12)}px ${Math.round(14 + lift * 20)}px -4px rgba(2, 6, 23, ${(0.24 + lift * 0.28).toFixed(2)})`,
                ]
                  .filter(Boolean)
                  .join(', '),
              }}
            >
              {/* Fresnel Glass Perimeter Ring */}
              <div
                className="absolute inset-0 rounded-full"
                style={{
                  padding: '1.25px',
                  background: `linear-gradient(155deg, rgba(255,255,255,${(0.78 + shine * 0.22).toFixed(2)}) 0%, rgba(255,255,255,0.14) 36%, rgba(255,255,255,0.06) 62%, rgba(255,255,255,${(0.68 + lift * 0.24).toFixed(2)}) 100%)`,
                  WebkitMask:
                    'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
                  WebkitMaskComposite: 'xor',
                  maskComposite: 'exclude',
                }}
              />

              {/* Pointer-reactive specular catchlight inside the droplet */}
              <div
                className="absolute inset-0 rounded-full"
                style={{
                  background: `radial-gradient(ellipse 68% 48% at ${shineShiftX}% ${shineShiftY}%, rgba(255,255,255,${(0.32 + lift * 0.3).toFixed(2)}) 0%, rgba(255,255,255,0.04) 55%, rgba(255,255,255,0) 80%)`,
                }}
              />

              {/* Bottom total-internal-reflection caustic */}
              <div
                className="absolute inset-x-2 bottom-0 h-[32%] rounded-full"
                style={{
                  background: `radial-gradient(ellipse 75% 65% at 50% 100%, rgba(255,255,255,${(0.24 + lift * 0.3).toFixed(2)}) 0%, rgba(255,255,255,0) 75%)`,
                }}
              />
            </div>
          </div>
        )}

        {/* Tab Items */}
        {items.map((item, idx) => {
          const proximity = Math.max(0, 1 - Math.abs(activePos - idx));
          const isDropTarget = dragging && dropTargetIdx === idx;
          const isTarget = dragging ? isDropTarget : selectedIndex === idx;
          const itemScale = 1 + proximity * (0.06 + lift * 0.14) + (isDropTarget ? 0.06 : 0);

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (!dragging) {
                  onSelect(idx);
                  triggerTabAnim(idx);
                }
              }}
              className={`relative z-10 flex min-h-[48px] flex-col items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-2 ${
                isLight ? 'focus-visible:ring-slate-900/50' : 'focus-visible:ring-white/70'
              } ${
                isVertical ? 'px-2 py-2.5' : 'px-1 py-1.5'
              } ${
                isTarget
                  ? isLight
                    ? 'text-slate-950'
                    : accentTextClass
                  : isLight
                    ? 'text-slate-700 hover:text-slate-950'
                    : 'text-white/80 hover:text-white'
              }`}
              style={{
                transform: `scale(${itemScale})`,
                transition: dragging
                  ? 'color 100ms ease, background-color 120ms ease'
                  : 'transform 220ms cubic-bezier(0.22,1.28,0.36,1), color 150ms ease',
                backgroundColor: isDropTarget
                  ? isLight
                    ? 'rgba(15,23,42,0.08)'
                    : 'rgba(255,255,255,0.12)'
                  : 'transparent',
              }}
            >
              <div className={`relative ${isLight ? '' : 'drop-shadow-[0_1px_2px_rgba(0,0,0,0.38)]'}`}>
                {item.renderIcon({
                  active: isTarget,
                  proximity,
                  triggerCount: triggers[idx] ?? 0,
                })}
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="zh-badge-solid absolute -right-2 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-500 px-1 text-[9.5px] font-bold text-white tabular-nums shadow">
                    {item.badge}
                  </span>
                )}
              </div>
              {showLabels && (
                <span
                  className={`mt-0.5 max-w-full truncate text-[10.5px] font-semibold leading-tight tracking-tight ${
                    isLight ? '' : 'drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]'
                  }`}
                >
                  {item.label}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </LiquidGlassSurface>
  );
}

interface FloatingCatatButtonProps {
  config: GlassConfig;
  tier: AndroidTier;
  themeMode?: 'light' | 'dark';
  accentColor?: string;
  onClick: () => void;
  className?: string;
}

/**
 * Floating 52px circular crystal-clear glass Catat (+) action button
 * separated from the navbar (minimum 44px+ comfortable thumb target).
 */
export function FloatingCatatButton({
  config,
  tier,
  themeMode = 'dark',
  accentColor,
  onClick,
  className = '',
}: FloatingCatatButtonProps) {
  const isLight = themeMode === 'light';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Catat transaksi"
      title="Catat transaksi"
      className={`group h-[52px] w-[52px] shrink-0 rounded-full transition-transform duration-150 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 ${
        isLight
          ? 'ring-1 ring-slate-900/12 shadow-[0_10px_26px_-8px_rgba(15,23,42,0.28)] focus-visible:ring-slate-900/50'
          : 'focus-visible:ring-white/70'
      } ${className}`}
    >
      <LiquidGlassSurface
        config={{
          ...config,
          frost: Math.max(0.5, Math.min(2, config.frost)),
          tintOpacity: isLight ? 0.85 : Math.max(0.14, config.tintOpacity),
          shine: Math.max(0.85, config.shine),
        }}
        tier={tier}
        themeMode={themeMode}
        accentColor={isLight ? accentColor || '#0f172a' : undefined}
        radius={999}
        interactive={false}
        className={`flex h-full w-full items-center justify-center ${
          isLight ? 'text-slate-950' : 'text-white'
        }`}
      >
        <Plus
          className={`h-5 w-5 transition-transform duration-200 group-hover:rotate-90 ${
            isLight ? '' : 'drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]'
          }`}
        />
      </LiquidGlassSurface>
    </button>
  );
}
