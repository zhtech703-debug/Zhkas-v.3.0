import { Capacitor, registerPlugin } from '@capacitor/core';

interface SpeechInputPlugin {
  isAvailable(): Promise<{ available: boolean }>;
  start(options: { lang?: string }): Promise<{ text: string }>;
  stop(): Promise<void>;
  cancel(): Promise<void>;
  addListener(
    eventName: 'partial',
    listener: (data: { text: string }) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

const SpeechInput = registerPlugin<SpeechInputPlugin>('SpeechInput');

export class SpeechInputError extends Error {
  code: string;

  constructor(message: string, code = 'SPEECH_ERROR') {
    super(message);
    this.name = 'SpeechInputError';
    this.code = code;
  }
}

export function isNativeSpeechPlatform(): boolean {
  return Capacitor.isNativePlatform();
}

export async function isNativeSpeechAvailable(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const result = await SpeechInput.isAvailable();
    return Boolean(result?.available);
  } catch {
    return false;
  }
}

/**
 * Start Android's on-device SpeechRecognizer. Resolves with the final
 * transcript, rejects with a SpeechInputError carrying a user-facing (Indonesian)
 * message. Partial results are forwarded to onPartial.
 */
export async function startNativeSpeech(
  lang: string,
  onPartial?: (text: string) => void
): Promise<string> {
  let listener: { remove: () => Promise<void> } | null = null;
  if (onPartial) {
    try {
      listener = await SpeechInput.addListener('partial', (data) => {
        const text = String(data?.text || '').trim();
        if (text) onPartial(text);
      });
    } catch {
      listener = null;
    }
  }
  try {
    const result = await SpeechInput.start({ lang });
    const text = String(result?.text || '').trim();
    if (!text) {
      throw new SpeechInputError(
        'Suara tidak terdengar. Coba lagi atau ketik manual.',
        'NO_SPEECH'
      );
    }
    return text;
  } catch (error) {
    if (error instanceof SpeechInputError) throw error;
    const anyError = error as { message?: string; code?: string } | null;
    throw new SpeechInputError(
      anyError?.message || 'Pengenalan suara gagal. Coba lagi atau ketik manual.',
      anyError?.code || 'SPEECH_ERROR'
    );
  } finally {
    try {
      await listener?.remove();
    } catch {
      // Ignore listener cleanup failures
    }
  }
}

export async function stopNativeSpeech(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await SpeechInput.stop();
  } catch {
    // Ignore stop failures
  }
}

export async function cancelNativeSpeech(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await SpeechInput.cancel();
  } catch {
    // Ignore cancel failures
  }
}
