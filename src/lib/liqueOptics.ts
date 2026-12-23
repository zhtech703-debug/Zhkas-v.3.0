/**
 * Lique-inspired Snell's law optical normal-map generator (n = 1.48 glass bevel).
 * Maps cleanly to Android 13+ AGSL RuntimeShader on Kotlin/Jetpack Compose.
 *
 * Performance safeguards (matching Lique optics.js):
 * - Cached strictly by rounded (width, height, radius) signature.
 * - Immediately releases offscreen canvas memory after PNG encoding.
 * - Caps bitmap pixel area so high-DPI screens stay 60fps.
 */

const cache = new Map<string, string>();
const MAX_CACHE_ENTRIES = 16;

export function buildSnellLensDataUrl(
  width: number,
  height: number,
  radius: number
): string | null {
  if (typeof document === 'undefined') return null;
  const w = Math.max(16, Math.round(width));
  const h = Math.max(16, Math.round(height));
  const r = Math.min(Math.max(4, Math.round(radius)), Math.floor(Math.min(w, h) / 2));
  const sig = `${w}x${h}r${r}`;

  const hit = cache.get(sig);
  if (hit) return hit;

  const bevel = Math.min(r * 0.72, 12);
  const step = Math.min(1, 320 / w, 180 / h, Math.sqrt(36_000 / (w * h)));
  const cw = Math.max(12, Math.round(w * step));
  const ch = Math.max(12, Math.round(h * step));

  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  const img = ctx.createImageData(cw, ch);
  const data = img.data;
  const pixels = new Uint32Array(data.buffer);
  const start = Math.max(0, Math.ceil((r * cw) / w - 0.5));
  const stop = Math.min(cw, Math.floor(((w - r) * cw) / w - 0.5) + 1);
  let middle = -1;

  for (let y = 0; y < ch; y++) {
    const py = ((y + 0.5) * h) / ch;
    const dy = py - Math.max(r, Math.min(h - r, py));
    if (!dy && middle >= 0) {
      pixels.copyWithin(y * cw, middle, middle + cw);
      continue;
    }
    if (!dy) middle = y * cw;

    for (let x = 0; x < cw; x++) {
      const px = ((x + 0.5) * w) / cw;
      const dx = px - Math.max(r, Math.min(w - r, px));
      const len = Math.sqrt(dx * dx + dy * dy);
      const u = Math.max(0, Math.min(1, 1 - (r - len) / bevel));
      const theta = u > 0 ? Math.asin(u * 0.985) : 0;
      const shift = len > 0 ? (Math.tan(theta - Math.asin(Math.sin(theta) / 1.48)) * 151) / len : 0;
      const i = (y * cw + x) * 4;
      data[i] = Math.max(0, Math.min(255, Math.round(128 - dx * shift)));
      data[i + 1] = Math.max(0, Math.min(255, Math.round(128 - dy * shift)));
      data[i + 2] = 128;
      data[i + 3] = 255;

      if (x === start && stop > start + 1) {
        pixels.fill(pixels[y * cw + x], y * cw + x + 1, y * cw + stop);
        x = stop - 1;
      }
    }
  }

  ctx.putImageData(img, 0, 0);
  const url = canvas.toDataURL('image/png');
  // Release GPU/CPU backing buffer immediately
  canvas.width = 0;
  canvas.height = 0;

  if (cache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = cache.keys().next().value;
    if (firstKey) cache.delete(firstKey);
  }
  cache.set(sig, url);
  return url;
}
