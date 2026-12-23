import { useEffect, useState } from "react";

/* Deteksi kemampuan kaca dari lingkungan nyata (web/Capacitor WebView):
   - level API Android dari user agent (13+ / 12 / 7-11)
   - perangkat RAM rendah (deviceMemory / hardwareConcurrency)
   - preferensi gerak dikurangi
   Di luar Android (desktop/iOS) dianggap tier penuh. */
export function detectGlassTier() {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
  const match = ua.match(/Android\s+(\d+)/i);
  const level = match ? Number(match[1]) : null;
  const memory = typeof navigator !== "undefined" ? navigator.deviceMemory : undefined;
  const cores = typeof navigator !== "undefined" ? navigator.hardwareConcurrency : undefined;
  const lowRam = Boolean((memory && memory <= 2) || (cores && cores <= 2));
  const reduceMotion =
    typeof window !== "undefined" &&
    Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  const tier = level === null ? "full" : level >= 13 ? "full" : level === 12 ? "frost" : "tint";
  return { tier, level, lowRam, reduceMotion };
}

export function useGlassTier() {
  const [value, setValue] = useState(detectGlassTier);

  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const next = detectGlassTier();
      setValue(next);
      root.dataset.glassTier = next.tier;
      root.dataset.lowRam = next.lowRam ? "true" : "false";
    };
    apply();
    const motion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    motion?.addEventListener?.("change", apply);
    window.addEventListener("resize", apply);
    return () => {
      motion?.removeEventListener?.("change", apply);
      window.removeEventListener("resize", apply);
    };
  }, []);

  return value;
}
