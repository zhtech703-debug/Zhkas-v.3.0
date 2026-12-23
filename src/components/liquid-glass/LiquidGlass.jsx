import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createMeniscusDisplacementDataUrl } from "./displacement-map";

export function LiquidGlassSurface({
  as: Tag = "div",
  variant = "clear",
  refractionScale = 24,
  bezelWidth = 22,
  blur,
  saturation,
  radius = 28,
  specularIntensity,
  dispersion = 0.45,
  shine,
  elasticity = 1.2,
  tintOpacity,
  interactive = false,
  className = "",
  style,
  children,
  onPointerMove,
  ...rest
}) {
  const uid = useId().replace(/:/g, "");
  const filterId = `lg-filter-${uid}`;
  const containerRef = useRef(null);
  const [size, setSize] = useState({ width: 320, height: 180 });
  const [pointer, setPointer] = useState({ x: 24, y: 16 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setSize({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const displacementHref = useMemo(() => {
    if (refractionScale <= 0) return "";
    return createMeniscusDisplacementDataUrl({
      width: size.width,
      height: size.height,
      radius,
      bezelWidth,
    });
  }, [size.width, size.height, radius, bezelWidth, refractionScale]);

  const handlePointerMove = (event) => {
    if (interactive && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const x = ((event.clientX - rect.left) / rect.width) * 100;
      const y = ((event.clientY - rect.top) / rect.height) * 100;
      setPointer({ x: Math.round(x), y: Math.round(y) });
    }
    onPointerMove?.(event);
  };

  const resolvedBlur = blur ?? (variant === "clear" ? 7 : 14);
  const resolvedSaturation = saturation ?? (variant === "clear" ? 195 : 185);
  const resolvedSpecular = specularIntensity ?? shine ?? 0.72;

  const fallbackFilter = `blur(${resolvedBlur}px) saturate(${resolvedSaturation}%) contrast(106%)`;
  const supportsSvgBackdrop =
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    CSS.supports("backdrop-filter", "url(#x) blur(1px)");
  const filterValue =
    displacementHref && supportsSvgBackdrop
      ? `url(#${filterId}) ${fallbackFilter}`
      : fallbackFilter;

  return (
    <>
      {displacementHref ? (
        <svg
          aria-hidden="true"
          width="0"
          height="0"
          style={{ position: "absolute", width: 0, height: 0, pointerEvents: "none" }}
        >
          <defs>
            <filter
              id={filterId}
              x="0%"
              y="0%"
              width="100%"
              height="100%"
              colorInterpolationFilters="sRGB"
            >
              <feImage
                href={displacementHref}
                x="0"
                y="0"
                width={size.width}
                height={size.height}
                result="displacementMap"
                preserveAspectRatio="none"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="displacementMap"
                scale={refractionScale}
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
          </defs>
        </svg>
      ) : null}
      <Tag
        ref={containerRef}
        onPointerMove={handlePointerMove}
        className={`liquid-glass liquid-glass--${variant} ${interactive ? "liquid-glass--interactive" : ""} ${className}`.trim()}
        style={{
          "--lg-radius": `${radius}px`,
          "--lg-blur": `${resolvedBlur}px`,
          "--lg-saturate": `${resolvedSaturation}%`,
          "--lg-specular-alpha": resolvedSpecular,
          "--lg-dispersion": dispersion,
          "--lg-elasticity": elasticity,
          ...(tintOpacity !== undefined
            ? { "--lg-tint-bg": `rgba(255, 255, 255, ${tintOpacity})` }
            : {}),
          "--lg-pointer-x": `${pointer.x}%`,
          "--lg-pointer-y": `${pointer.y}%`,
          backdropFilter: filterValue,
          WebkitBackdropFilter: filterValue,
          ...style,
        }}
        {...rest}
      >
        {children}
      </Tag>
    </>
  );
}
