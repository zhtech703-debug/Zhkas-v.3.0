import React, { useEffect, useRef, useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { verifyPin } from '../lib/pinHash';

interface AppLockScreenProps {
  pinHash: string;
  onUnlock: () => void;
}

/**
 * Gerbang kunci aplikasi berbasis PIN. Ditampilkan sebelum UI ZhKas dapat
 * diakses saat settings.appLock aktif dan PIN sudah diatur.
 */
export function AppLockScreen({ pinHash, onUnlock }: AppLockScreenProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = window.setTimeout(() => inputRef.current?.focus(), 120);
    return () => window.clearTimeout(t);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (checking) return;
    if (!/^\d{4,6}$/.test(pin)) {
      setError('Masukkan PIN 4–6 digit angka.');
      return;
    }
    setChecking(true);
    setError(null);
    try {
      const ok = await verifyPin(pin, pinHash);
      if (ok) {
        onUnlock();
      } else {
        setError('PIN salah. Coba lagi.');
        setPin('');
        inputRef.current?.focus();
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center px-5 py-10"
      style={{
        background:
          'radial-gradient(120% 90% at 18% 8%, #0f2a44 0%, #060a12 55%, #03060c 100%)',
        color: '#f8fafc',
      }}
    >
      <div
        className="w-full max-w-sm rounded-[32px] border p-6 shadow-2xl"
        style={{
          borderColor: 'rgba(255,255,255,0.16)',
          background: 'rgba(255,255,255,0.08)',
          backdropFilter: 'blur(22px)',
          WebkitBackdropFilter: 'blur(22px)',
        }}
      >
        <div className="flex flex-col items-center text-center">
          <span
            className="flex h-14 w-14 items-center justify-center rounded-2xl border"
            style={{
              borderColor: 'rgba(255,255,255,0.18)',
              background: 'rgba(255,255,255,0.1)',
            }}
          >
            <Lock className="h-6 w-6" />
          </span>
          <p className="mt-4 font-display text-2xl font-bold tracking-tight">ZhKas. Terkunci</p>
          <p className="mt-1 text-xs leading-relaxed" style={{ color: 'rgba(248,250,252,0.72)' }}>
            Masukkan PIN untuk membuka aplikasi. Data tetap tersimpan lokal di perangkat ini.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-3" noValidate>
          <div>
            <label
              htmlFor="zh-applock-pin"
              className="mb-1 block text-xs font-medium"
              style={{ color: 'rgba(248,250,252,0.78)' }}
            >
              PIN aplikasi
            </label>
            <input
              id="zh-applock-pin"
              ref={inputRef}
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              value={pin}
              onChange={(e) => {
                setPin(e.target.value.replace(/[^\d]/g, '').slice(0, 6));
                if (error) setError(null);
              }}
              placeholder="••••"
              className="w-full rounded-2xl border px-4 py-3 text-center text-lg font-bold tracking-[0.5em] outline-none"
              style={{
                borderColor: error ? 'rgba(251,113,133,0.7)' : 'rgba(255,255,255,0.22)',
                background: 'rgba(255,255,255,0.1)',
                color: '#ffffff',
              }}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'zh-applock-error' : undefined}
            />
          </div>

          {error && (
            <p
              id="zh-applock-error"
              role="alert"
              className="rounded-xl border px-3 py-2 text-[11px]"
              style={{
                borderColor: 'rgba(251,113,133,0.35)',
                background: 'rgba(244,63,94,0.16)',
                color: '#fecdd3',
              }}
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={checking}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-bold transition hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
            style={{ background: '#7dd3fc', color: '#0b1220' }}
          >
            <ShieldCheck className="h-4 w-4" />
            {checking ? 'Memeriksa...' : 'Buka Kunci'}
          </button>
        </form>
      </div>
      <p className="mt-5 text-center text-[11px]" style={{ color: 'rgba(248,250,252,0.45)' }}>
        PIN disimpan sebagai hash di perangkat — tidak pernah dikirim ke server.
      </p>
    </div>
  );
}
