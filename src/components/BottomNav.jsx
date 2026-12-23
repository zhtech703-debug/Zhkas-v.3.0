import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  BookOpen,
  LayoutDashboard,
  PieChart,
  Settings as SettingsIcon,
} from "lucide-react";
import { LiquidGlassSurface } from "./liquid-glass/LiquidGlass";
import { useGlassTier } from "../lib/glassTier";

const tabs = [
  { id: "overview", label: "Beranda", icon: LayoutDashboard },
  { id: "transactions", label: "Transaksi", icon: ArrowLeftRight },
  { id: "recap", label: "Rekap", icon: PieChart },
  { id: "debts", label: "Hutang", icon: BookOpen },
  { id: "settings", label: "Atur", icon: SettingsIcon },
];

const TRACK_HEIGHT = 62;
const SPRING_DRAG = { k: 460, c: 36 };
const SPRING_RELEASE = { k: 300, c: 30 };
const LIFT_SPRING = { k: 420, c: 32 };

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

export default function BottomNav({ activeTab, onChange, wide = false }) {
  const index = Math.max(
    tabs.findIndex((tab) => tab.id === activeTab),
    0,
  );
  const tabCount = tabs.length;
  const barRef = useRef(null);
  const loupeRef = useRef(null);
  const tabRefs = useRef([]);
  const popTimer = useRef(0);
  const suppressClick = useRef(false);
  const { tier, lowRam, reduceMotion } = useGlassTier();
  const simpleMotion = reduceMotion || lowRam;

  const [trackWidth, setTrackWidth] = useState(372);
  const [dragging, setDragging] = useState(false);
  const [pop, setPop] = useState({ id: null, n: 0 });

  const tabWidth = trackWidth / tabCount;
  const metrics = useRef({ tabWidth, tabCount });
  metrics.current = { tabWidth, tabCount };

  const phys = useRef({
    active: false,
    moved: false,
    snapping: false,
    pointerId: null,
    downIdx: index,
    homeIdx: index,
    pos: index,
    vel: 0,
    target: index,
    y: 0,
    vy: 0,
    ty: 0,
    lift: 0,
    vlift: 0,
    lastT: 0,
    raf: 0,
    startX: 0,
    startY: 0,
    hover: -1,
    reduceMotion,
  });

  const triggerPop = useCallback((id) => {
    setPop((prev) => ({ id, n: prev.n + 1 }));
    window.clearTimeout(popTimer.current);
    popTimer.current = window.setTimeout(() => {
      setPop((prev) => (prev.id === id ? { ...prev, id: null } : prev));
    }, 760);
  }, []);

  const activate = useCallback(
    (id) => {
      onChange(id);
      triggerPop(id);
    },
    [onChange, triggerPop],
  );

  useEffect(() => {
    const el = barRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect?.width;
      if (width && width > 0) setTrackWidth(width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const paint = useCallback(() => {
    const loupe = loupeRef.current;
    const p = phys.current;
    const { tabWidth: tw, tabCount: count } = metrics.current;
    if (!loupe || !tw) return;
    const last = count - 1;
    const baseW = Math.max(64, tw + 10);
    const baseH = TRACK_HEIGHT - 8;
    const x = tw * 0.5 + clamp(p.pos, 0, last) * tw;
    const lift = clamp(p.lift, 0, 1.14);
    const velocityPx = p.vel * tw;
    const stretch = clamp(Math.abs(velocityPx) / 3200, 0, 0.12) * lift;
    const sx = 1 + 0.09 * lift + stretch;
    const sy = 1 + 0.12 * lift - stretch * 0.4;
    const rot = clamp(velocityPx * 0.0012, -0.8, 0.8) * lift;
    loupe.style.width = `${baseW}px`;
    loupe.style.height = `${baseH}px`;
    loupe.style.transform = `translate3d(${(x - baseW / 2).toFixed(2)}px, ${(
      (TRACK_HEIGHT - baseH) / 2 + p.y - 1.5 * lift
    ).toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
    loupe.style.setProperty("--loupe-lift", lift.toFixed(3));
    loupe.style.opacity = p.active || p.snapping ? "1" : "0";

    tabRefs.current.forEach((btn, i) => {
      if (!btn) return;
      const prox = smooth(clamp(1 - Math.abs(clamp(p.pos, 0, last) - i), 0, 1));
      btn.style.setProperty("--prox", prox.toFixed(3));
    });

    const hover = p.active && p.moved ? clamp(Math.round(clamp(p.pos, 0, last)), 0, last) : -1;
    if (hover !== p.hover) {
      p.hover = hover;
      tabRefs.current.forEach((btn, i) => btn?.classList.toggle("nav-drop", i === hover));
      // Detent haptik ala iOS saat lensa melewati tab (Android WebView mendukung vibrate).
      if (hover >= 0 && !p.reduceMotion && navigator.vibrate) {
        try { navigator.vibrate(5); } catch { /* opsional */ }
      }
    }
  }, []);

  const step = useCallback(
    (now) => {
      const p = phys.current;
      const time = now / 1000;
      const dt = p.lastT ? clamp(time - p.lastT, 0.001, 0.032) : 0.016;
      p.lastT = time;
      const spring = p.active ? SPRING_DRAG : SPRING_RELEASE;
      p.vel += ((p.target - p.pos) * spring.k - p.vel * spring.c) * dt;
      p.pos += p.vel * dt;
      p.vy += ((p.ty - p.y) * spring.k - p.vy * spring.c) * dt;
      p.y += p.vy * dt;
      const liftTarget = p.active ? (p.moved ? 1 : 0.62) : 0;
      p.vlift +=
        ((liftTarget - p.lift) * LIFT_SPRING.k - p.vlift * LIFT_SPRING.c) * dt;
      p.lift += p.vlift * dt;
      paint();
      const settled =
        !p.active &&
        Math.abs(p.vel) < 0.01 &&
        Math.abs(p.target - p.pos) < 0.004 &&
        Math.abs(p.vy) < 0.01 &&
        Math.abs(p.y) < 0.2 &&
        p.lift < 0.01;
      if (settled) {
        p.pos = p.target;
        p.vel = 0;
        p.y = 0;
        p.vy = 0;
        p.lift = 0;
        p.vlift = 0;
        p.raf = 0;
        p.snapping = false;
        if (loupeRef.current) loupeRef.current.style.opacity = "0";
        paint();
        return;
      }
      p.raf = requestAnimationFrame(step);
    },
    [paint],
  );

  const ensureLoop = useCallback(() => {
    const p = phys.current;
    if (simpleMotion) return;
    if (p.raf) return;
    p.lastT = 0;
    p.raf = requestAnimationFrame(step);
  }, [simpleMotion, step]);

  useEffect(() => {
    if (!phys.current.active && !phys.current.snapping) {
      phys.current.pos = index;
      phys.current.target = index;
      phys.current.vel = 0;
      paint();
    }
  }, [index, trackWidth, simpleMotion, paint]);

  useEffect(
    () => () => {
      cancelAnimationFrame(phys.current.raf);
      window.clearTimeout(popTimer.current);
    },
    [],
  );

  function localPoint(e) {
    const rect = barRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function handlePointerDown(e) {
    if (wide || (e.button !== undefined && e.button !== 0)) return;
    const p = phys.current;
    const { x, y } = localPoint(e);
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // pointer capture opsional
    }
    const nearest = clamp(
      Math.round((x - tabWidth / 2) / (tabWidth || 1)),
      0,
      tabCount - 1,
    );
    p.active = true;
    p.moved = false;
    p.snapping = false;
    p.pointerId = e.pointerId;
    p.startX = x;
    p.startY = y;
    p.downIdx = nearest;
    p.homeIdx = index;
    p.pos = index;
    p.vel = 0;
    p.target = index;
    p.y = 0;
    p.vy = 0;
    p.ty = 0;
    p.lift = 0;
    p.vlift = 0;
    p.hover = -1;
    if (loupeRef.current) loupeRef.current.style.opacity = "1";
    paint();
    ensureLoop();
  }

  function handlePointerMove(e) {
    if (wide || !phys.current.active || e.pointerId !== phys.current.pointerId) return;
    const p = phys.current;
    const { x, y } = localPoint(e);
    if (!p.moved && Math.hypot(x - p.startX, y - p.startY) > 4) {
      p.moved = true;
      setDragging(true);
    }
    const last = tabCount - 1;
    let raw = (x - tabWidth / 2) / (tabWidth || 1);
    if (raw < 0) raw *= 0.25;
    else if (raw > last) raw = last + (raw - last) * 0.25;
    p.target = raw;
    // Tetap di dalam navbar: gerakan hanya sepanjang sumbu bar.
    p.ty = 0;
    if (simpleMotion) {
      p.pos = p.target;
      p.y = p.ty;
      p.lift = p.moved ? 1 : 0.62;
      paint();
    }
  }

  function finishScrub(e) {
    if (wide || !phys.current.active) return;
    const p = phys.current;
    if (e.pointerId !== undefined && e.pointerId !== p.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
    const last = tabCount - 1;
    const targetIdx = p.moved
      ? clamp(Math.round(clamp(p.pos, 0, last)), 0, last)
      : clamp(p.downIdx, 0, last);
    p.active = false;
    p.pointerId = null;
    p.target = targetIdx;
    p.ty = 0;
    p.snapping = true;
    setDragging(false);
    activate(tabs[targetIdx].id);
    if (p.moved) {
      suppressClick.current = true;
      window.setTimeout(() => {
        suppressClick.current = false;
      }, 250);
    }
    if (simpleMotion) {
      p.pos = targetIdx;
      p.y = 0;
      p.lift = 0;
      p.snapping = false;
      paint();
    } else {
      ensureLoop();
    }
  }

  const handleTabClick = (e, tab) => {
    if (suppressClick.current) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (wide) activate(tab.id);
  };

  const refractionToken = 1.4;
  const refractionScale =
    tier === "full" && !lowRam ? Math.round(refractionToken * 10) : 0;
  const blur = tier === "full" ? 0 : tier === "frost" ? 12 : 0;
  const saturation = tier === "full" ? 190 : tier === "frost" ? 145 : 150;
  const tint =
    tier === "tint" || lowRam
      ? "rgba(255,255,255,0.14)"
      : "var(--nav-tint, rgba(255,255,255,0.08))";

  return (
    <LiquidGlassSurface
      as="nav"
      aria-label="Navigasi utama"
      variant="clear"
      radius={wide ? 26 : 999}
      blur={blur}
      saturation={saturation}
      refractionScale={refractionScale}
      bezelWidth={16}
      dispersion={0.45}
      shine={0.85}
      elasticity={1.2}
      tintOpacity={0.08}
      interactive={false}
      className={`main-nav relative ${wide ? "h-[330px] w-full p-1.5" : "mx-auto max-w-[412px] p-1"}`}
      style={{ "--lg-tint-bg": tint }}
    >
      <div
        ref={barRef}
        className={`relative ${
          wide ? "h-full" : "cursor-grab select-none active:cursor-grabbing"
        }`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishScrub}
        onPointerCancel={finishScrub}
        style={{
          height: wide ? "100%" : `${TRACK_HEIGHT}px`,
          touchAction: wide ? "auto" : "none",
        }}
      >
        {wide && (
          <div
            aria-hidden="true"
            className="nav-indicator absolute left-1.5 right-1.5 rounded-[19px] border"
            style={{
              top: 6,
              width: "calc(100% - 12px)",
              height: "calc((100% - 12px) / 5)",
              transform: `translate3d(0, ${index * 100}%, 0)`,
              transition:
                "transform 420ms cubic-bezier(0.32, 0.72, 0, 1), width 300ms ease, height 300ms ease",
            }}
          >
            <span className="absolute inset-x-3 top-0 h-px bg-white/45" />
            <span className="absolute left-1/2 top-1/2 h-5 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--accent)]/18 blur-md" />
          </div>
        )}

        <div
          className={`relative z-10 grid h-full ${
            wide ? "grid-cols-1 grid-rows-5" : "grid-cols-5"
          }`}
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            const popping = pop.id === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tabs.indexOf(tab)] = el;
                }}
                type="button"
                data-tab={tab.id}
                onClick={(e) => handleTabClick(e, tab)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    activate(tab.id);
                  }
                }}
                aria-current={active ? "page" : undefined}
                className={`nav-item relative flex min-w-0 items-center rounded-[19px] transition-colors duration-200 ${
                  wide
                    ? "min-h-[44px] justify-start gap-3 px-3.5 text-[12.5px]"
                    : "flex-col justify-center gap-1 px-0.5 py-2 text-[10.5px] leading-none"
                } ${active ? "nav-tab-active font-semibold text-white" : "font-medium text-slate-400 hover:text-slate-200"}`}
              >
                <span className="nav-tab-ico">
                  <span
                    key={`${tab.id}-${popping ? pop.n : 0}`}
                    className={`nav-tab-glyph ${popping ? "is-popping" : ""}`}
                    data-kind={tab.id}
                  >
                    <Icon
                      size={wide ? 18 : 18}
                      strokeWidth={active ? 2.2 : 1.8}
                      className={active ? "nav-icon-active" : ""}
                    />
                    {tab.id === "settings" && (
                      <span className="tactile tactile-dial" aria-hidden="true" />
                    )}
                    {tab.id === "recap" && (
                      <span className="tactile tactile-sweep" aria-hidden="true" />
                    )}
                    {tab.id === "transactions" && (
                      <span className="tactile tactile-domino" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                        <i />
                      </span>
                    )}
                    {tab.id === "overview" && (
                      <span className="tactile tactile-arc" aria-hidden="true" />
                    )}
                  </span>
                </span>
                <span className="block max-w-full truncate tracking-[0.01em]">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>

        {!wide && (
          <div
            ref={loupeRef}
            aria-hidden="true"
            className={`nav-loupe ${dragging ? "is-dragging" : ""} ${
              tier === "tint" ? "is-tint" : ""
            }`}
          />
        )}
      </div>
    </LiquidGlassSurface>
  );
}
