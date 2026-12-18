import { Capacitor } from "@capacitor/core";

/**
 * Prototype adapter for the on-device ML Kit OCR Capacitor plugin.
 *
 * NOT wired into the final app yet. The intent is to compare ML Kit text output against the
 * existing Tesseract.js pipeline before any production scan-path change.
 */
export async function recognizeReceiptTextWithMlKit(imageBase64) {
  if (!imageBase64) throw new Error("imageBase64 is required");
  if (!Capacitor.isNativePlatform()) {
    return { available: false, text: "", blocks: [], source: "mlkit" };
  }

  const plugin = Capacitor.Plugins?.MlkitOcr;
  if (!plugin || typeof plugin.recognize !== "function") {
    return { available: false, text: "", blocks: [], source: "mlkit" };
  }

  const raw = await plugin.recognize({ imageBase64 });
  const text = typeof raw?.text === "string" ? raw.text : "";
  const blocks = Array.isArray(raw?.blocks) ? raw.blocks : [];
  return { available: true, text, blocks, source: "mlkit", raw };
}

export function normalizeMlKitText(result) {
  const text = typeof result?.text === "string" ? result.text : "";
  return text.replace(/\r\n/g, "\n").trim();
}
