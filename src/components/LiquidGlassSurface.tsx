import React, { useEffect, useRef, useState } from 'react';
import { buildSnellLensDataUrl } from '../lib/liqueOptics';
import { useThemeMode } from '../lib/themeContext';
import { AndroidTier, GlassConfig } from '../types/glass';

/**
 * Mount once at the app root to provide SVG displacement (refraction),
 * subtle optical lens distortion, and liquid metaball fusion filters.
 */
export function LiquidGlassSvgFilters() {
  const [snellHref, setSnellHref] = useState<string>('');

  useEffect(() => {
    const url = buildSnellLensDataUrl(76, 52, 26);
    if (url) setSnellHref(url);
  }, []);

  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none fixed h-0 w-0 overflow-hidden"
    >
      <defs>
        {/* Lique-inspired Snell's law normal-map refraction (n = 1.48 bevel) */}
        <filter
          id="liquid-glass-snell-pill"
          x="0%"
          y="0%"
          width="100%"
          height="100%"
          colorInterpolationFilters="sRGB"
        >
          {snellHref && (
            <feImage
              href={snellHref}
              x="0"
              y="0"
              width="100%"
              height="100%"
              preserveAspectRatio="none"
              result="normals"
            />
          )}
          <feDisplacementMap
            in="SourceGraphic"
            in2={snellHref ? 'normals' : 'SourceGraphic'}
            scale={snellHref ? '14' : '0'}
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>

        {/* Subtle organic liquid edge refraction filter for Android 13+ simulation */}
        <filter id="liquid-glass-refract-soft" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.015 0.015"
            numOctaves="2"
            seed="7"
            result="noise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale="6"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>

        {/* Strong lens bending filter */}
        <filter id="liquid-glass-refract-strong" x="-12%" y="-12%" width="124%" height="124%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.012 0.012"
            numOctaves="2"
            seed="3"
            result="noise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale="13"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>

        {/* Gooey metaball merge filter for GlassContainer droplets */}
        <filter id="liquid-glass-gooey">
          <feGaussianBlur in="SourceGraphic" stdDeviation="10" result="blur" />
          <feColorMatrix
            in="blur"
            mode="matrix"
            values="
              1 0 0 0 0
              0 1 0 0 0
              0 0 1 0 0
              0 0 0 22 -9"
            result="goo"
          />
          <feComposite in="SourceGraphic" in2="goo" operator="atop" />
        </filter>
      </defs>
    </svg>
  );
}

interface LiquidGlassSurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  config: GlassConfig;
  tier: AndroidTier;
  radius?: number | string;
  interactive?: boolean;
  allowOverflow?: boolean;
  themeMode?: 'light' | 'dark';
  children?: React.ReactNode;
  accentColor?: string;
}

export function LiquidGlassSurface({
  config,
  tier,
  radius,
  interactive = true,
  allowOverflow = false,
  themeMode,
  children,
  className = '',
  style,
  accentColor,
  onPointerMove,
  onPointerLeave,
  onPointerDown,
  onPointerUp,
  ...rest
}: LiquidGlassSurfaceProps) {
  const ctxTheme = useThemeMode();
  const effectiveTheme = themeMode ?? ctxTheme;
  const surfaceRef = useRef<HTMLDivElement>(null);
  const [pointer, setPointer] = useState({ x: 0.25, y: 0.18, active: false });
  const [pressed, setPressed] = useState(false);

  const effectiveFrost =
    tier === 'android7_11' || tier === 'low_ram'
      ? 0
      : config.frost;

  const supportsRefraction = tier === 'android13+';
  const effectiveRefraction = supportsRefraction ? config.refraction : 0;
  const effectiveDispersion = supportsRefraction ? config.dispersion : 0;
  const effectiveTilt = config.tiltShine && tier !== 'low_ram';

  const isLight = effectiveTheme === 'light';
  // Low-RAM mode automatically increases tint opacity for readability without blur
  const tintAlpha = isLight && !config.darkGlass
    ? Math.max(tier === 'low_ram' ? 0.9 : 0.72, Math.min(0.92, config.tintOpacity + 0.56))
    : tier === 'low_ram'
      ? Math.max(0.74, config.tintOpacity + 0.45)
      : tier === 'android7_11'
        ? Math.max(0.42, config.tintOpacity + 0.18)
        : config.tintOpacity;

  const tintRgb = config.darkGlass ? '14, 19, 30' : '255, 255, 255';
  const baseFill = accentColor
    ? accentColor
    : `rgba(${tintRgb}, ${tintAlpha.toFixed(2)})`;

  // Specular rim angle reacts to pointer when tiltShine is active
  const shineAngle = effectiveTilt
    ? Math.round(115 + (pointer.x - 0.5) * 90 + (pointer.y - 0.5) * 40)
    : 132;

  const rimAlpha = Math.min(0.95, 0.22 + config.shine * 0.72);
  const depthAlpha = isLight && !config.darkGlass ? config.depth * 0.12 : config.depth * 0.36;
  const blurPx =
    isLight && !config.darkGlass && tier !== 'android7_11' && tier !== 'low_ram'
      ? Math.max(12, effectiveFrost <= 1 ? effectiveFrost * 12 : effectiveFrost * 2.8)
      : effectiveFrost <= 1
        ? effectiveFrost * 1.4
        : effectiveFrost * 2.4;
  const satBoost = supportsRefraction ? (isLight ? 1.38 : 1.62) : tier === 'android12' ? 1.24 : 1.0;
  const contrastBoost = supportsRefraction ? (isLight ? 1.02 : 1.06) : 1.0;

  // Scale transform gently on press when interactive & elasticity > 0
  const elasticScale =
    interactive && config.elasticity > 0 && pressed
      ? 1 + 0.025 * Math.min(config.elasticity, 1.8)
      : interactive && config.elasticity > 0 && pointer.active
        ? 1 + 0.008 * Math.min(config.elasticity, 1.8)
        : 1;

  const resolvedRadius =
    radius !== undefined ? radius : `${config.cornerRadius}px`;

  // Build chromatic dispersion edge box-shadows when Android 13+ & dispersion > 0
  const dispersionSpread = Math.max(0.5, effectiveDispersion * 2.2);
  const dispersionShadows =
    effectiveDispersion > 0.04
      ? [
          `inset ${dispersionSpread}px ${dispersionSpread * 0.6}px ${Math.max(2, config.edge * 0.35)}px rgba(56, 189, 248, ${(effectiveDispersion * 0.42).toFixed(2)})`,
          `inset -${dispersionSpread}px -${dispersionSpread * 0.6}px ${Math.max(2, config.edge * 0.35)}px rgba(251, 146, 60, ${(effectiveDispersion * 0.36).toFixed(2)})`,
        ]
      : [];

  const innerDepthShadow =
    config.depth > 0.02
      ? `inset 0 0 ${Math.max(8, config.edge * 1.1)}px rgba(0, 0, 0, ${depthAlpha.toFixed(2)})`
      : '';

  const dropShadow =
    config.shadow > 0.02
      ? isLight && !config.darkGlass
        ? `0 ${Math.round(6 + config.shadow * 14)}px ${Math.round(18 + config.shadow * 28)}px -8px rgba(15, 23, 42, ${(0.08 + config.shadow * 0.12).toFixed(2)})`
        : `0 ${Math.round(8 + config.shadow * 18)}px ${Math.round(18 + config.shadow * 34)}px -6px rgba(2, 6, 23, ${(0.18 + config.shadow * 0.42).toFixed(2)})`
      : '';

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (effectiveTilt && surfaceRef.current) {
      const rect = surfaceRef.current.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setPointer({
          x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
          y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
          active: true,
        });
      }
    }
    onPointerMove?.(e);
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    setPointer((prev) => ({ ...prev, active: false }));
    setPressed(false);
    onPointerLeave?.(e);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (interactive) setPressed(true);
    onPointerDown?.(e);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    setPressed(false);
    onPointerUp?.(e);
  };

  return (
    <div
      ref={surfaceRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      className={`relative isolate ${allowOverflow ? 'overflow-visible' : 'overflow-hidden'} transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] motion-safe-spring ${className}`}
      style={{
        borderRadius: resolvedRadius,
        boxShadow: dropShadow || undefined,
        transform: `scale(${elasticScale})`,
        ...style,
      }}
      {...rest}
    >
      {/* Clipped Optical Glass Layer (Backdrop blur, tint, inner dispersion, Fresnel rim) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
        style={{
          borderRadius: resolvedRadius,
          backgroundColor: baseFill,
          backdropFilter:
            blurPx > 0
              ? `blur(${blurPx.toFixed(1)}px) saturate(${satBoost}) contrast(${contrastBoost})`
              : `saturate(${satBoost}) contrast(${contrastBoost})`,
          WebkitBackdropFilter:
            blurPx > 0
              ? `blur(${blurPx.toFixed(1)}px) saturate(${satBoost}) contrast(${contrastBoost})`
              : `saturate(${satBoost}) contrast(${contrastBoost})`,
          boxShadow: [
            `inset 0 1px 0 rgba(255, 255, 255, ${(isLight && !config.darkGlass ? 0.92 : 0.28 + config.shine * 0.6).toFixed(2)})`,
            `inset 0 -1px 0 ${isLight && !config.darkGlass ? 'rgba(15, 23, 42, 0.06)' : `rgba(255, 255, 255, ${(0.1 + config.shine * 0.22).toFixed(2)})`}`,
            ...dispersionShadows,
            innerDepthShadow,
          ]
            .filter(Boolean)
            .join(', '),
        }}
      >
        {/* Specular Fresnel Edge Ring */}
        <div
          className="absolute inset-0"
          style={{
            borderRadius: resolvedRadius,
            padding: '1px',
            background: `linear-gradient(${shineAngle}deg, rgba(255,255,255,${rimAlpha.toFixed(2)}) 0%, rgba(255,255,255,0.14) 36%, rgba(255,255,255,0.04) 64%, rgba(255,255,255,${(rimAlpha * 0.72).toFixed(2)}) 100%)`,
            WebkitMask:
              'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            WebkitMaskComposite: 'xor',
            maskComposite: 'exclude',
          }}
        />

        {/* Android 13+ Caustic Lens Ring */}
        {supportsRefraction && Math.abs(effectiveRefraction) > 0.05 && (
          <div
            className="absolute inset-0"
            style={{
              borderRadius: resolvedRadius,
              border: `${Math.max(2, Math.round(config.edge * 0.35))}px solid transparent`,
              background:
                effectiveRefraction > 0
                  ? `radial-gradient(circle at ${Math.round(pointer.x * 100)}% ${Math.round(pointer.y * 100)}%, rgba(255,255,255,${(0.14 * config.shine).toFixed(2)}) 0%, rgba(255,255,255,0.02) 55%, rgba(255,255,255,${(0.12 * Math.min(1.5, Math.abs(effectiveRefraction))).toFixed(2)}) 100%)`
                  : `radial-gradient(circle at 50% 50%, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0) 70%)`,
              mixBlendMode: 'screen',
            }}
          />
        )}
      </div>

      {children}
    </div>
  );
}
