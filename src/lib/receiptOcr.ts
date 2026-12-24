import { Capacitor, registerPlugin } from '@capacitor/core';
import { parseReceiptText } from './receiptParser';

interface MlkitOcrPlugin {
  isAvailable(): Promise<{ available: boolean }>;
  recognize(options: { imageBase64: string }): Promise<{ text: string }>;
}

const MlkitOcr = registerPlugin<MlkitOcrPlugin>('MlkitOcr');

export interface ParsedReceipt {
  amount: number;
  date: Date | null;
  name: string;
  note: string;
  receiptType: string;
  category: string;
  categoryKey: string;
  merchantName: string;
  items: Array<{ name?: string; qty?: number; unitPrice?: number | null; totalPrice?: number }>;
  [key: string]: unknown;
}

export interface ReceiptOcrResult {
  text: string;
  parsed: ParsedReceipt;
}

const MAX_IMAGE_DIM = 1800;

function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Foto tidak bisa dibuka. Coba foto lain dengan format JPG/PNG.'));
    };
    img.src = url;
  });
}

async function blobToDownscaledDataUrl(blob: Blob): Promise<string> {
  let source: ImageBitmap | HTMLImageElement;
  try {
    source = await createImageBitmap(blob);
  } catch {
    source = await loadImageFromBlob(blob);
  }

  const srcWidth = source.width;
  const srcHeight = source.height;
  if (!srcWidth || !srcHeight) {
    throw new Error('Ukuran foto tidak valid. Coba foto lain.');
  }
  const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(srcWidth, srcHeight));
  const width = Math.max(1, Math.round(srcWidth * scale));
  const height = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Kanvas gambar tidak tersedia di perangkat ini.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source as CanvasImageSource, 0, 0, width, height);
  if ('close' in source && typeof source.close === 'function') {
    try {
      source.close();
    } catch {
      // Ignore ImageBitmap cleanup failures
    }
  }
  const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
  canvas.width = 0;
  canvas.height = 0;
  return dataUrl;
}

/**
 * Recognize receipt text with on-device ML Kit (native Android plugin) and parse
 * it into transaction fields. Photos are downscaled locally before OCR.
 */
export async function recognizeReceiptFromBlob(blob: Blob): Promise<ReceiptOcrResult> {
  if (!Capacitor.isNativePlatform()) {
    throw new Error('Scan struk hanya tersedia di aplikasi Android ZhKas.');
  }
  const available = await MlkitOcr.isAvailable()
    .then((r) => Boolean(r?.available))
    .catch(() => true);
  if (!available) {
    throw new Error('OCR perangkat tidak tersedia di perangkat ini.');
  }

  const imageBase64 = await blobToDownscaledDataUrl(blob);
  let result: { text?: string };
  try {
    result = await MlkitOcr.recognize({ imageBase64 });
  } catch (error) {
    const message = String((error as { message?: string } | null)?.message || '');
    if (/decode/i.test(message)) {
      throw new Error('Foto struk tidak bisa dibaca. Coba foto ulang dengan pencahayaan cukup.');
    }
    throw new Error('OCR gagal membaca struk. Coba lagi atau ketik manual.');
  }

  const text = String(result?.text || '').trim();
  if (!text) {
    throw new Error('Teks struk tidak terbaca. Coba foto lebih dekat dan terang.');
  }
  const parsed = parseReceiptText(text) as ParsedReceipt;
  return { text, parsed };
}
