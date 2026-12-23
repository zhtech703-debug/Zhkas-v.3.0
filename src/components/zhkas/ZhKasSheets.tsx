import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  CornerDownLeft,
  Delete,
  Download,
  FileJson,
  FileSpreadsheet,
  Mic,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BankAccount,
  BUDGET_CATEGORY_KEYS,
  BudgetCategoryKey,
  CATEGORY_META,
  CategoryKey,
  DebtDirection,
  DebtItem,
  NotificationCandidate,
  PosTemplate,
  SubscriptionItem,
  TransactionItem,
  TransactionType,
} from '../../data/zhkasData';
import {
  formatGroupDate,
  formatGroupedDigits,
  formatRupiah,
  formatRupiahCompact,
  formatTime,
  parseQuickEntry,
  toDateInputValue,
} from '../../lib/format';
import { useThemeMode } from '../../lib/themeContext';
import {
  downloadExcelTemplate,
  ParsedImportResult,
  parseSpreadsheetFile,
} from '../../lib/excelImport';
import {
  NewAccountPayload,
  NewDebtPayload,
  NewTransactionPayload,
} from '../../lib/zhkasStore';
import { AndroidTier, GlassConfig } from '../../types/glass';
import { LiquidGlassSurface } from '../LiquidGlassSurface';
import { CategoryIcon } from './CategoryIcon';

/* ================= DRAG-TO-DISMISS GLASS SHEET ================= */
interface ModalBackdropProps {
  onClose: () => void;
  title: string;
  subtitle?: string;
  config: GlassConfig;
  tier: AndroidTier;
  children: React.ReactNode;
}

function GlassSheet({
  onClose,
  title,
  subtitle,
  config,
  tier,
  children,
}: ModalBackdropProps) {
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startYRef = useRef(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleStart = (e: React.PointerEvent<HTMLDivElement>) => {
    setDragging(true);
    startYRef.current = e.clientY;
    setDragY(0);
  };

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const dy = Math.max(0, e.clientY - startYRef.current);
    setDragY(dy);
  };

  const handleEnd = () => {
    if (!dragging) return;
    setDragging(false);
    if (dragY > 95) {
      onClose();
    } else {
      setDragY(0);
    }
  };

  const themeMode = useThemeMode();
  const isLight = themeMode === 'light';
  const backdropAlpha = Math.max(0.16, (isLight ? 0.36 : 0.58) - dragY / 420);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-end justify-center p-0 backdrop-blur-sm sm:items-center sm:p-4"
      style={{
        backgroundColor: isLight
          ? `rgba(15, 23, 42, ${backdropAlpha.toFixed(2)})`
          : `rgba(2, 6, 23, ${backdropAlpha.toFixed(2)})`,
      }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md"
        style={{
          transform: `translate3d(0, ${dragY}px, 0)`,
          transition: dragging ? 'none' : 'transform 260ms cubic-bezier(0.22,1.2,0.36,1)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <LiquidGlassSurface
          config={{
            ...config,
            darkGlass: !isLight,
            frost: Math.max(5, config.frost),
            tintOpacity: isLight ? 0.92 : Math.max(0.5, config.tintOpacity),
          }}
          tier={tier}
          themeMode={themeMode}
          radius={30}
          interactive={false}
          className="max-h-[90vh] overflow-y-auto rounded-b-none p-5 text-white no-scrollbar sm:rounded-b-[30px]"
        >
          {/* Drag-to-dismiss handle + header */}
          <div
            onPointerDown={handleStart}
            onPointerMove={handleMove}
            onPointerUp={handleEnd}
            onPointerCancel={handleEnd}
            className="cursor-grab touch-none select-none active:cursor-grabbing"
          >
            <div className="mb-2 flex justify-center">
              <div className="h-1 w-10 rounded-full bg-white/30" />
            </div>
            <div className="mb-4 flex items-start justify-between gap-2 border-b border-white/10 pb-3.5">
              <div>
                <h2 className="font-display text-lg font-bold tracking-tight">{title}</h2>
                {subtitle && <p className="mt-0.5 text-[11px] text-white/65">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-white transition hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          {children}
        </LiquidGlassSurface>
      </div>
    </div>
  );
}

/* ================= ADD / EDIT TRANSACTION SHEET (KEYPAD UI) ================= */
export interface CapturePrefill {
  type: TransactionType;
  amount: number;
  name: string;
  category?: CategoryKey;
  note?: string;
  banner?: string;
}

interface AddTransactionSheetProps {
  initialType: TransactionType;
  prefill?: CapturePrefill | null;
  editTransaction?: TransactionItem | null;
  accounts: BankAccount[];
  templates: PosTemplate[];
  config: GlassConfig;
  tier: AndroidTier;
  onClose: () => void;
  onOpenVoice?: () => void;
  onOpenScan?: () => void;
  onSave: (payload: NewTransactionPayload, editId?: string) => void;
}

const KEYPAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'BACK'] as const;

export function AddTransactionSheet({
  initialType,
  prefill,
  editTransaction,
  accounts,
  templates,
  config,
  tier,
  onClose,
  onOpenVoice,
  onOpenScan,
  onSave,
}: AddTransactionSheetProps) {
  const isLight = useThemeMode() === 'light';
  const [type, setType] = useState<TransactionType>(
    editTransaction?.type ?? prefill?.type ?? initialType
  );
  const [amountRaw, setAmountRaw] = useState(
    editTransaction
      ? String(editTransaction.amount)
      : prefill?.amount
        ? String(prefill.amount)
        : ''
  );
  const [name, setName] = useState(editTransaction?.name ?? prefill?.name ?? '');
  const [category, setCategory] = useState<CategoryKey>(
    editTransaction?.category &&
      editTransaction.category !== 'transfer' &&
      editTransaction.category !== 'pemasukan'
      ? editTransaction.category
      : prefill?.category && prefill.category !== 'transfer' && prefill.category !== 'pemasukan'
        ? prefill.category
        : 'makan'
  );
  const [accountId, setAccountId] = useState(
    editTransaction?.accountId ?? accounts[0]?.id ?? 'bca'
  );
  const [toAccountId, setToAccountId] = useState(
    editTransaction?.toAccountId ??
      accounts.find((a) => a.id !== (editTransaction?.accountId ?? accounts[0]?.id))?.id ??
      accounts[1]?.id ??
      'blu'
  );
  const [dateStr, setDateStr] = useState(
    editTransaction ? toDateInputValue(new Date(editTransaction.date)) : toDateInputValue()
  );
  const [note, setNote] = useState(editTransaction?.note ?? prefill?.note ?? '');
  const [quickInput, setQuickInput] = useState('');
  const [captureBanner, setCaptureBanner] = useState<string | null>(prefill?.banner ?? null);
  const [showDetails, setShowDetails] = useState<boolean>(Boolean(editTransaction || prefill));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const parsedQuick = parseQuickEntry(quickInput, accounts);

  const applyQuickEntry = () => {
    if (!parsedQuick) return;
    setErrorMsg(null);
    setType(parsedQuick.type);
    setName(parsedQuick.name);
    setAmountRaw(String(parsedQuick.amount));
    if (
      parsedQuick.type === 'expense' &&
      parsedQuick.category !== 'pemasukan' &&
      parsedQuick.category !== 'transfer'
    ) {
      setCategory(parsedQuick.category);
    }
    if (
      parsedQuick.type === 'transfer' &&
      parsedQuick.toAccountId &&
      parsedQuick.toAccountId !== accountId
    ) {
      setToAccountId(parsedQuick.toAccountId);
    }
    setCaptureBanner(`Terisi otomatis: ${parsedQuick.name} · ${formatRupiah(parsedQuick.amount)}`);
    setQuickInput('');
    setShowDetails(true);
  };

  const handleKeypadPress = (key: (typeof KEYPAD_KEYS)[number]) => {
    setErrorMsg(null);
    setAmountRaw((prev) => {
      if (key === 'BACK') return prev.slice(0, -1);
      if (key === '000') {
        if (!prev) return '';
        const next = prev + '000';
        return next.length > 12 ? prev : next;
      }
      if (prev === '' && key === '0') return '';
      const next = prev + key;
      return next.length > 12 ? prev : next;
    });
  };

  const numericDisplay = amountRaw ? formatGroupedDigits(amountRaw) : '0';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amountRaw.replace(/[^\d]/g, ''));
    if (!numericAmount) {
      setErrorMsg('Masukkan nominal terlebih dahulu dengan keypad.');
      return;
    }
    if (type === 'transfer') {
      if (accountId === 'later' || toAccountId === 'later') {
        setErrorMsg('Transfer membutuhkan rekening asal dan tujuan yang valid.');
        return;
      }
      if (accountId === toAccountId) {
        setErrorMsg('Rekening asal dan tujuan tidak boleh sama.');
        return;
      }
    }
    const finalName =
      name.trim() ||
      (type === 'income'
        ? 'Pemasukan'
        : type === 'transfer'
          ? 'Transfer antar rekening'
          : CATEGORY_META[category].label);

    const now = new Date();
    const iso = new Date(
      `${dateStr}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:00`
    ).toISOString();
    onSave(
      {
        name: finalName,
        type,
        category:
          type === 'income' ? 'pemasukan' : type === 'transfer' ? 'transfer' : category,
        amount: numericAmount,
        accountId,
        toAccountId: type === 'transfer' ? toAccountId : undefined,
        date: iso,
        note,
      },
      editTransaction?.id
    );
    onClose();
  };

  const sageAccent = isLight ? undefined : 'rgba(191, 206, 166, 0.2)';

  return (
    <GlassSheet
      title={editTransaction ? 'Edit Transaksi' : 'Catat Transaksi'}
      subtitle="Pilih jenis lalu isi nominal"
      config={config}
      tier={tier}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        {/* Segmented Type Control */}
        <div className="grid grid-cols-3 rounded-full border border-white/15 bg-white/8 p-1">
          {(
            [
              { id: 'expense', label: 'Keluar' },
              { id: 'income', label: 'Masuk' },
              { id: 'transfer', label: 'Transfer' },
            ] as const
          ).map((opt) => {
            const active = type === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setType(opt.id);
                  setErrorMsg(null);
                  if (opt.id === 'transfer' && accountId === 'later') {
                    setAccountId(accounts[0]?.id ?? 'bca');
                  }
                }}
                className={`min-h-[38px] rounded-full py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? opt.id === 'income'
                      ? 'bg-emerald-500/85 text-white'
                      : opt.id === 'transfer'
                        ? 'bg-purple-400/85 text-slate-950'
                        : 'bg-white/25 text-white'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Hero NOMINAL Display Card (Reference Image 1) */}
        <div
          className="relative overflow-hidden rounded-[26px] border border-white/15 px-4 py-6 text-center"
          style={{
            background: isLight
              ? 'radial-gradient(ellipse 90% 80% at 50% 50%, rgba(14,165,233,0.14) 0%, rgba(255,255,255,0.65) 100%)'
              : `radial-gradient(ellipse 85% 95% at 50% 50%, ${sageAccent ?? 'rgba(191,206,166,0.18)'} 0%, rgba(15,15,12,0.45) 100%)`,
          }}
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/60">
            Nominal
          </p>
          <div className="mt-1.5 flex items-baseline justify-center gap-1.5 font-display text-4xl font-extrabold tracking-tight text-white tabular-nums">
            <span>Rp</span>
            <span>{numericDisplay}</span>
          </div>
          <p className="mt-2 text-xs text-white/60">
            {name.trim()
              ? `${name.trim()} · ${CATEGORY_META[type === 'income' ? 'pemasukan' : type === 'transfer' ? 'transfer' : category].label}`
              : 'Masukkan nominal dengan keypad'}
          </p>
        </div>

        {captureBanner && (
          <div className="rounded-xl border border-emerald-300/35 bg-emerald-400/15 px-3 py-2 text-[11px] text-emerald-100">
            {captureBanner}
          </div>
        )}

        {/* Tactile 3x4 Numeric Keypad */}
        <div className="grid grid-cols-3 gap-2.5">
          {KEYPAD_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => handleKeypadPress(key)}
              aria-label={key === 'BACK' ? 'Hapus satu digit' : `Angka ${key}`}
              className="flex h-[52px] items-center justify-center rounded-2xl border border-white/15 bg-white/6 font-display text-lg font-bold text-white transition-all hover:bg-white/14 active:scale-95"
            >
              {key === 'BACK' ? <Delete className="h-5 w-5 text-white/80" /> : key}
            </button>
          ))}
        </div>

        {/* Direct Smart Capture Triggers + Expandable Details */}
        <div className="flex items-center gap-2 pt-0.5">
          {!editTransaction && type !== 'transfer' && (
            <>
              {onOpenScan && (
                <button
                  type="button"
                  onClick={onOpenScan}
                  className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/8 px-3 text-[11px] font-semibold text-white/85 hover:bg-white/16"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Scan
                </button>
              )}
              {onOpenVoice && (
                <button
                  type="button"
                  onClick={onOpenVoice}
                  className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/8 px-3 text-[11px] font-semibold text-white/85 hover:bg-white/16"
                >
                  <Mic className="h-3.5 w-3.5" />
                  Suara
                </button>
              )}
            </>
          )}
          <button
            type="button"
            onClick={() => setShowDetails((v) => !v)}
            className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/8 px-3 text-[11px] font-semibold text-white/85 hover:bg-white/16"
          >
            <span>{showDetails ? 'Tutup Detail' : 'Detail'}</span>
            {showDetails ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {showDetails && (
          <div className="space-y-3 rounded-2xl border border-white/12 bg-white/5 p-3.5">
            {!editTransaction && (
              <div className="space-y-1.5">
                <label className="block text-[11px] font-medium text-white/70">
                  Ketik cepat (opsional)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={quickInput}
                    onChange={(e) => setQuickInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && parsedQuick) {
                        e.preventDefault();
                        applyQuickEntry();
                      }
                    }}
                    placeholder='Misal: "kopi 25rb" atau "gaji 5jt"'
                    className="min-h-[40px] flex-1 rounded-xl border border-white/18 bg-white/10 px-3 text-xs text-white placeholder-white/45 focus:border-white/55 focus:outline-none"
                  />
                  {parsedQuick && (
                    <button
                      type="button"
                      onClick={applyQuickEntry}
                      className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl px-3 text-xs font-semibold text-slate-950"
                      style={{ backgroundColor: 'var(--zh-accent, #7DD3FC)' }}
                    >
                      <CornerDownLeft className="h-3.5 w-3.5" />
                      Isi
                    </button>
                  )}
                </div>
              </div>
            )}

            {!editTransaction && type === 'expense' && templates.length > 0 && (
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {templates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setName(tpl.name);
                      setCategory(tpl.category);
                      setAmountRaw(String(tpl.amount));
                      setAccountId(tpl.accountId);
                    }}
                    className="min-h-[34px] shrink-0 whitespace-nowrap rounded-full border border-white/15 bg-white/8 px-3 py-1 text-[11px] font-medium text-white/85 hover:bg-white/18"
                  >
                    {tpl.name} · {formatRupiahCompact(tpl.amount)}
                  </button>
                ))}
              </div>
            )}

            <div>
              <label className="mb-1 block text-[11px] text-white/75">
                {type === 'transfer' ? 'Keterangan transfer' : 'Nama transaksi / merchant'}
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={
                  type === 'transfer'
                    ? 'Contoh: Isi saldo belanja harian'
                    : 'Contoh: Kopi Kenangan, Gaji, Gojek'
                }
                className="w-full rounded-xl border border-white/18 bg-white/10 px-3.5 py-2 text-xs text-white placeholder-white/45 focus:border-sky-300 focus:outline-none"
              />
            </div>

            {type === 'transfer' ? (
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] text-white/75">Dari akun</label>
                  <select
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="w-full rounded-xl border border-white/18 bg-slate-900/90 px-2.5 py-2 text-xs text-white focus:border-sky-300 focus:outline-none"
                  >
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.bank} — {acc.kind}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-white/75">Ke akun</label>
                  <select
                    value={toAccountId}
                    onChange={(e) => setToAccountId(e.target.value)}
                    className="w-full rounded-xl border border-white/18 bg-slate-900/90 px-2.5 py-2 text-xs text-white focus:border-sky-300 focus:outline-none"
                  >
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.bank} — {acc.kind}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                {type === 'expense' && (
                  <div>
                    <label className="mb-1 block text-[11px] text-white/75">Kategori</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as CategoryKey)}
                      className="w-full rounded-xl border border-white/18 bg-slate-900/90 px-2.5 py-2 text-xs text-white focus:border-sky-300 focus:outline-none"
                    >
                      {BUDGET_CATEGORY_KEYS.map((k) => (
                        <option key={k} value={k}>
                          {CATEGORY_META[k].label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className={type === 'income' ? 'col-span-2' : ''}>
                  <label className="mb-1 block text-[11px] text-white/75">Sumber dana</label>
                  <select
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="w-full rounded-xl border border-white/18 bg-slate-900/90 px-2.5 py-2 text-xs text-white focus:border-sky-300 focus:outline-none"
                  >
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.bank} — {acc.kind}
                      </option>
                    ))}
                    <option value="later">Diatur nanti</option>
                  </select>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] text-white/75">Tanggal</label>
                <input
                  type="date"
                  value={dateStr}
                  onChange={(e) => setDateStr(e.target.value)}
                  className="w-full rounded-xl border border-white/18 bg-white/10 px-2.5 py-2 text-xs text-white focus:border-sky-300 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-white/75">Catatan (opsional)</label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Detail singkat"
                  className="w-full rounded-xl border border-white/18 bg-white/10 px-2.5 py-2 text-xs text-white placeholder-white/45 focus:border-sky-300 focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {errorMsg && (
          <p className="rounded-xl border border-rose-400/30 bg-rose-500/15 px-3 py-2 text-[11px] text-rose-200">
            {errorMsg}
          </p>
        )}

        <button
          type="submit"
          className="mt-1 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-bold text-slate-950 transition hover:brightness-105 active:scale-[0.99]"
          style={{ backgroundColor: 'var(--zh-accent, #BFCEA6)' }}
        >
          <Check className="h-4 w-4 stroke-[2.5]" />
          <span>{editTransaction ? 'Simpan Perubahan' : 'Simpan Transaksi'}</span>
        </button>
      </form>
    </GlassSheet>
  );
}

/* ================= VOICE CAPTURE SHEET (Reference Image 2) ================= */
interface VoiceCaptureSheetProps {
  accounts: BankAccount[];
  config: GlassConfig;
  tier: AndroidTier;
  onClose: () => void;
  onApply: (prefill: CapturePrefill) => void;
}

export function VoiceCaptureSheet({
  accounts,
  config,
  tier,
  onClose,
  onApply,
}: VoiceCaptureSheetProps) {
  const isLight = useThemeMode() === 'light';
  const [phase, setPhase] = useState<'listening' | 'done'>('listening');
  const [transcript, setTranscript] = useState('beli kopi susu 25 ribu');
  const [runId, setRunId] = useState(0);

  useEffect(() => {
    setPhase('listening');
    setTranscript('beli kopi susu 25 ribu');

    type SpeechCtor = new () => {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };

    const win = window as unknown as {
      SpeechRecognition?: SpeechCtor;
      webkitSpeechRecognition?: SpeechCtor;
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;

    let timerId: number | null = window.setTimeout(() => {
      setPhase('done');
    }, 2400);

    let recognition: InstanceType<SpeechCtor> | null = null;
    if (Rec) {
      try {
        recognition = new Rec();
        recognition.lang = 'id-ID';
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;
        recognition.onresult = (event) => {
          const last = event.results[event.results.length - 1];
          const text = last?.[0]?.transcript?.trim();
          if (text) {
            setTranscript(text);
            if (timerId !== null) {
              window.clearTimeout(timerId);
              timerId = null;
            }
          }
        };
        recognition.onerror = () => {
          // Keep smooth local preview demo fallback
        };
        recognition.onend = () => {
          setPhase('done');
        };
        recognition.start();
      } catch {
        // Fallback to local demo simulation timer
      }
    }

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      try {
        recognition?.stop();
      } catch {
        // Ignore stop errors
      }
    };
  }, [runId]);

  const normalized = transcript
    .replace(/\bribu\b/gi, 'rb')
    .replace(/\bjuta\b/gi, 'jt')
    .replace(/^beli\s+/i, '');
  const parsed = parseQuickEntry(normalized, accounts) ?? {
    type: 'expense' as const,
    name: 'Kopi susu',
    category: 'makan' as const,
    amount: 25_000,
  };

  const orbBase = isLight ? '#0ea5e9' : '#bfcea6';
  const orbHighlight = isLight ? '#e0f2fe' : '#eef5e1';

  return (
    <GlassSheet
      title="Catat Suara"
      subtitle="Pengenalan suara perangkat · parser lokal"
      config={config}
      tier={tier}
      onClose={onClose}
    >
      <div className="space-y-6 pt-2">
        {/* Centered 3D Luminous Orb Stage */}
        <div className="relative flex h-[220px] items-center justify-center">
          {/* Concentric static halo ring */}
          <div
            aria-hidden="true"
            className="h-[196px] w-[196px] rounded-full border"
            style={{
              borderColor: isLight ? 'rgba(14,165,233,0.16)' : 'rgba(191,206,166,0.12)',
            }}
          />
          {/* Expanding pulse ring while listening */}
          {phase === 'listening' && (
            <div
              aria-hidden="true"
              className="zh-orb-ripple absolute h-[144px] w-[144px] rounded-full border"
              style={{
                borderColor: isLight ? 'rgba(14,165,233,0.38)' : 'rgba(191,206,166,0.32)',
              }}
            />
          )}
          {/* Ambient radial glow */}
          <div
            aria-hidden="true"
            className="absolute h-[168px] w-[168px] rounded-full blur-2xl"
            style={{
              background: isLight
                ? 'radial-gradient(circle, rgba(14,165,233,0.28) 0%, transparent 72%)'
                : 'radial-gradient(circle, rgba(191,206,166,0.32) 0%, transparent 72%)',
            }}
          />
          {/* 3D Luminous Sphere */}
          <button
            type="button"
            onClick={() => setRunId((n) => n + 1)}
            aria-label="Ulangi perekaman suara"
            className={`absolute h-[96px] w-[96px] rounded-full transition-transform active:scale-95 ${
              phase === 'listening' ? 'zh-orb-breathe' : ''
            }`}
            style={{
              background: `radial-gradient(circle at 38% 30%, ${orbHighlight} 0%, ${orbBase} 58%, ${
                isLight ? '#0369a1' : '#8da072'
              } 100%)`,
              boxShadow: isLight
                ? '0 10px 30px -6px rgba(14,165,233,0.5), inset 0 -6px 14px rgba(3,105,161,0.3)'
                : '0 0 36px rgba(191,206,166,0.42), inset 0 -8px 18px rgba(40,52,30,0.32)',
            }}
          />
        </div>

        {/* Live Transcript Status */}
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex items-center justify-center gap-2.5 text-sm font-medium text-white/90">
            {phase === 'listening' ? (
              <span
                aria-hidden="true"
                className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/20"
                style={{ borderTopColor: orbBase }}
              />
            ) : (
              <Check
                className="h-4 w-4 shrink-0"
                style={{ color: isLight ? '#047857' : '#bfcea6' }}
              />
            )}
            <span className="truncate">
              {phase === 'listening'
                ? `Mendengarkan "${transcript}"...`
                : `Terdeteksi: ${parsed.name} · ${formatRupiah(parsed.amount)}`}
            </span>
          </div>

          {phase === 'done' && (
            <div className="flex w-full items-center gap-2">
              <button
                type="button"
                onClick={() => setRunId((n) => n + 1)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/8 text-xs font-semibold text-white hover:bg-white/16"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Ulangi
              </button>
              <button
                type="button"
                onClick={() =>
                  onApply({
                    type: parsed.type,
                    amount: parsed.amount,
                    name: parsed.name,
                    category: parsed.category,
                    note: `Input suara: "${transcript}"`,
                    banner: `Terisi dari suara: "${transcript}"`,
                  })
                }
                className="inline-flex min-h-[44px] flex-[1.5] items-center justify-center gap-1.5 rounded-2xl text-xs font-bold text-slate-950 hover:brightness-105"
                style={{ backgroundColor: isLight ? 'var(--zh-accent, #7DD3FC)' : '#bfcea6' }}
              >
                <Check className="h-4 w-4" />
                Pakai ke Form
              </button>
            </div>
          )}
        </div>

        {/* Bottom Kotlin Info Box */}
        <div className="flex items-start gap-3 rounded-2xl border border-white/15 bg-white/6 p-4 text-xs leading-relaxed text-white/75">
          <Mic
            className="mt-0.5 h-4 w-4 shrink-0"
            style={{ color: isLight ? '#0369a1' : '#bfcea6' }}
          />
          <p>
            <strong className="font-semibold text-white">Di build Kotlin:</strong> memakai
            SpeechRecognizer bawaan Android (bisa online/offline sesuai layanan perangkat) dan parser
            nominal lokal. Tidak ada audio yang dikirim ke server ZhKas.
          </p>
        </div>
      </div>
    </GlassSheet>
  );
}

/* ================= RECEIPT SCAN SHEET (Reference Image 3) ================= */
interface ReceiptScanSheetProps {
  config: GlassConfig;
  tier: AndroidTier;
  onClose: () => void;
  onApply: (prefill: CapturePrefill) => void;
}

export function ReceiptScanSheet({
  config,
  tier,
  onClose,
  onApply,
}: ReceiptScanSheetProps) {
  const isLight = useThemeMode() === 'light';
  const fileRef = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<'scanning' | 'done'>('scanning');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [scanId, setScanId] = useState(0);

  useEffect(() => {
    setPhase('scanning');
    const id = window.setTimeout(() => setPhase('done'), 2200);
    return () => window.clearTimeout(id);
  }, [scanId]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handlePickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(file));
    setScanId((n) => n + 1);
  };

  const frameAccent = isLight ? '#0284c7' : '#bfcea6';

  return (
    <GlassSheet
      title="Scan Struk"
      subtitle="ML Kit OCR · diproses di perangkat"
      config={config}
      tier={tier}
      onClose={onClose}
    >
      <div className="space-y-5 pt-1">
        {/* Corner-Bracket Viewfinder Frame */}
        <div className="relative flex h-[212px] items-center justify-center overflow-hidden rounded-[26px] border border-white/15 bg-white/5 p-5">
          {/* 4 Corner Brackets */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-4 top-4 h-7 w-7 rounded-tl-xl border-l-2 border-t-2"
            style={{ borderColor: frameAccent }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-4 top-4 h-7 w-7 rounded-tr-xl border-r-2 border-t-2"
            style={{ borderColor: frameAccent }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-4 left-4 h-7 w-7 rounded-bl-xl border-b-2 border-l-2"
            style={{ borderColor: frameAccent }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-4 right-4 h-7 w-7 rounded-br-xl border-b-2 border-r-2"
            style={{ borderColor: frameAccent }}
          />

          {/* Receipt Preview Card inside viewfinder */}
          <div className="relative flex h-[136px] w-[166px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-white/8 p-4 shadow-sm">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Pratinjau struk lokal"
                className="h-full w-full rounded-lg object-cover opacity-85"
              />
            ) : (
              <div className="flex w-full flex-col items-center gap-2">
                <div
                  className={`h-1.5 w-[88%] rounded-full ${
                    isLight ? 'bg-slate-900/20' : 'bg-white/25'
                  }`}
                />
                <div
                  className={`h-1.5 w-[72%] rounded-full ${
                    isLight ? 'bg-slate-900/14' : 'bg-white/20'
                  }`}
                />
                <div
                  className={`h-1.5 w-[82%] rounded-full ${
                    isLight ? 'bg-slate-900/20' : 'bg-white/25'
                  }`}
                />
                <div
                  className={`h-1.5 w-[56%] rounded-full ${
                    isLight ? 'bg-slate-900/14' : 'bg-white/20'
                  }`}
                />
                <p
                  className="mt-2 font-display text-sm font-extrabold tabular-nums"
                  style={{ color: isLight ? '#0f172a' : '#dbe6c8' }}
                >
                  Rp 47.300
                </p>
              </div>
            )}
          </div>

          {/* Animated Laser Scan Beam */}
          {phase === 'scanning' && (
            <div
              aria-hidden="true"
              className="zh-scan-line pointer-events-none absolute inset-x-8 h-[2px] rounded-full"
              style={{
                background: `linear-gradient(90deg, transparent 0%, ${frameAccent} 50%, transparent 100%)`,
                boxShadow: `0 0 12px ${frameAccent}`,
              }}
            />
          )}
        </div>

        {/* Live Status & Controls */}
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex items-center justify-center gap-2.5 text-sm font-medium text-white/90">
            {phase === 'scanning' ? (
              <span
                aria-hidden="true"
                className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/20"
                style={{ borderTopColor: frameAccent }}
              />
            ) : (
              <Check className="h-4 w-4 shrink-0" style={{ color: frameAccent }} />
            )}
            <span>
              {phase === 'scanning'
                ? 'Membaca struk di perangkat...'
                : 'Terbaca: Indomaret Sudirman · Rp 47.300'}
            </span>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            onChange={handlePickFile}
            className="hidden"
          />

          <div className="flex w-full items-center gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/8 text-xs font-semibold text-white hover:bg-white/16"
            >
              <Upload className="h-3.5 w-3.5" />
              Foto Lokal
            </button>
            {phase === 'done' ? (
              <button
                type="button"
                onClick={() =>
                  onApply({
                    type: 'expense',
                    amount: 47_300,
                    name: 'Indomaret Sudirman',
                    category: 'makan',
                    note: 'OCR ML Kit lokal · 3 item terdeteksi',
                    banner: 'Scan Struk selesai — periksa lalu simpan.',
                  })
                }
                className="inline-flex min-h-[44px] flex-[1.5] items-center justify-center gap-1.5 rounded-2xl text-xs font-bold text-slate-950 hover:brightness-105"
                style={{ backgroundColor: isLight ? 'var(--zh-accent, #7DD3FC)' : '#bfcea6' }}
              >
                <Check className="h-4 w-4" />
                Pakai ke Form
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setScanId((n) => n + 1)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/8 text-xs font-semibold text-white hover:bg-white/16"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Ulangi
              </button>
            )}
          </div>
        </div>

        {/* Bottom Privacy Info Box */}
        <div className="flex items-start gap-3 rounded-2xl border border-white/15 bg-white/6 p-4 text-xs leading-relaxed text-white/75">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0"
            style={{ color: isLight ? '#0369a1' : '#bfcea6' }}
          />
          <p>
            <strong className="font-semibold text-white">Tanpa unggah foto.</strong> Teks struk
            dibaca lokal dengan ML Kit (fallback Tesseract), lalu hasilnya masuk ke form untuk kamu
            periksa.
          </p>
        </div>
      </div>
    </GlassSheet>
  );
}

/* ================= TRANSACTION DETAIL SHEET ================= */
interface DetailSheetProps {
  transaction: TransactionItem;
  accounts: BankAccount[];
  config: GlassConfig;
  tier: AndroidTier;
  onClose: () => void;
  onEdit: (tx: TransactionItem) => void;
  onDelete: (id: string) => void;
}

export function TransactionDetailSheet({
  transaction,
  accounts,
  config,
  tier,
  onClose,
  onEdit,
  onDelete,
}: DetailSheetProps) {
  const isIncome = transaction.type === 'income';
  const isTransfer = transaction.type === 'transfer';
  const accName = (id: string) =>
    id === 'later'
      ? 'Diatur nanti'
      : accounts.find((a) => a.id === id)?.bank ?? id.toUpperCase();

  return (
    <GlassSheet title="Detail Transaksi" config={config} tier={tier} onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <CategoryIcon category={transaction.category} />
          <div>
            <p className="font-display text-base font-bold text-white">{transaction.name}</p>
            <p className="text-xs text-white/70">
              {CATEGORY_META[transaction.category].label} · {transaction.id}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-white/15 bg-white/10 p-4 text-center">
          <p className="text-[11px] text-white/70">
            {isTransfer ? 'Transfer Antar Rekening' : isIncome ? 'Pemasukan' : 'Pengeluaran'}
          </p>
          <p
            className={`mt-1 font-display text-3xl font-bold tabular-nums ${
              isTransfer
                ? 'text-purple-200'
                : isIncome
                  ? 'text-emerald-300'
                  : 'text-white'
            }`}
          >
            {isTransfer ? '' : isIncome ? '+' : '−'}
            {formatRupiah(transaction.amount)}
          </p>
        </div>

        <div className="space-y-2 text-xs">
          <div className="flex justify-between border-b border-white/10 pb-2">
            <span className="text-white/65">Tanggal</span>
            <span>
              {formatGroupDate(transaction.date)} · {formatTime(transaction.date)}
            </span>
          </div>
          <div className="flex justify-between border-b border-white/10 pb-2">
            <span className="text-white/65">Rekening</span>
            <span>
              {isTransfer
                ? `${accName(transaction.accountId)} → ${accName(transaction.toAccountId ?? '')}`
                : accName(transaction.accountId)}
            </span>
          </div>
          {transaction.note && (
            <div className="flex justify-between gap-4">
              <span className="text-white/65">Catatan</span>
              <span className="text-right text-white/90">{transaction.note}</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onEdit(transaction);
            }}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-white/25 bg-white/14 py-2.5 text-xs font-semibold text-white hover:bg-white/24"
          >
            <Pencil className="h-4 w-4" />
            Edit
          </button>

          <button
            type="button"
            onClick={() => {
              onDelete(transaction.id);
              onClose();
            }}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-rose-400/35 bg-rose-500/20 py-2.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/30"
          >
            <Trash2 className="h-4 w-4" />
            Hapus
          </button>
        </div>
      </div>
    </GlassSheet>
  );
}

/* ================= ADD / EDIT DEBT SHEET ================= */
interface DebtSheetProps {
  editDebt?: DebtItem | null;
  config: GlassConfig;
  tier: AndroidTier;
  onClose: () => void;
  onSave: (payload: NewDebtPayload, editId?: string) => void;
}

export function DebtSheet({ editDebt, config, tier, onClose, onSave }: DebtSheetProps) {
  const [direction, setDirection] = useState<DebtDirection>(
    editDebt?.direction ?? 'piutang'
  );
  const [person, setPerson] = useState(editDebt?.person ?? '');
  const [amountRaw, setAmountRaw] = useState(editDebt ? String(editDebt.amount) : '');
  const [dueDate, setDueDate] = useState(
    editDebt?.dueDate ?? toDateInputValue(new Date(Date.now() + 7 * 86_400_000))
  );
  const [note, setNote] = useState(editDebt?.note ?? '');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amountRaw.replace(/[^\d]/g, ''));
    if (!amt || !person.trim()) return;
    onSave({ person, direction, amount: amt, dueDate, note }, editDebt?.id);
    onClose();
  };

  return (
    <GlassSheet
      title={editDebt ? 'Edit Catatan Pinjaman' : 'Tambah Hutang / Piutang'}
      config={config}
      tier={tier}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="grid grid-cols-2 rounded-full border border-white/20 bg-white/10 p-1">
          <button
            type="button"
            onClick={() => setDirection('piutang')}
            className={`rounded-full py-1.5 text-xs font-semibold ${
              direction === 'piutang' ? 'bg-emerald-500/80 text-white' : 'text-white/70'
            }`}
          >
            Piutang (Memberi)
          </button>
          <button
            type="button"
            onClick={() => setDirection('hutang')}
            className={`rounded-full py-1.5 text-xs font-semibold ${
              direction === 'hutang' ? 'bg-amber-400/85 text-slate-950' : 'text-white/70'
            }`}
          >
            Hutang (Menerima)
          </button>
        </div>

        <div>
          <label className="mb-1 block text-xs text-white/75">Nama orang / pihak</label>
          <input
            type="text"
            required
            value={person}
            onChange={(e) => setPerson(e.target.value)}
            placeholder="Contoh: Bima Pratama"
            className="w-full rounded-2xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm text-white placeholder-white/45 focus:border-sky-300 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs text-white/75">Nominal total (Rupiah)</label>
          <input
            type="text"
            inputMode="numeric"
            required
            value={amountRaw}
            onChange={(e) => setAmountRaw(e.target.value.replace(/[^\d]/g, ''))}
            placeholder="Contoh: 250000"
            className="w-full rounded-2xl border border-white/20 bg-white/10 px-4 py-2.5 font-display text-lg font-bold text-white tabular-nums placeholder-white/40 focus:border-sky-300 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs text-white/75">Jatuh tempo</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full rounded-2xl border border-white/20 bg-white/10 px-3 py-2 text-xs text-white focus:border-sky-300 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-white/75">Catatan</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Keperluan"
              className="w-full rounded-2xl border border-white/20 bg-white/10 px-3 py-2 text-xs text-white placeholder-white/45 focus:border-sky-300 focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          className="mt-2 w-full rounded-2xl py-3 text-sm font-semibold text-slate-950 transition hover:brightness-110"
          style={{ backgroundColor: 'var(--zh-accent, #7DD3FC)' }}
        >
          Simpan Catatan
        </button>
      </form>
    </GlassSheet>
  );
}

/* ================= DEBT PAYMENT SHEET ================= */
interface DebtPaymentSheetProps {
  debt: DebtItem;
  accounts: BankAccount[];
  config: GlassConfig;
  tier: AndroidTier;
  onClose: () => void;
  onPay: (id: string, amount: number, syncCash: boolean, accountId: string) => void;
}

export function DebtPaymentSheet({
  debt,
  accounts,
  config,
  tier,
  onClose,
  onPay,
}: DebtPaymentSheetProps) {
  const remaining = Math.max(0, debt.amount - debt.paidAmount);
  const [amountRaw, setAmountRaw] = useState(String(remaining));
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? 'bca');
  const [syncCash, setSyncCash] = useState(true);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.min(remaining, Number(amountRaw.replace(/[^\d]/g, '')));
    if (!amt) return;
    onPay(debt.id, amt, syncCash, accountId);
    onClose();
  };

  return (
    <GlassSheet
      title={`Catat Bayar · ${debt.person}`}
      subtitle={`Sisa ${formatRupiah(remaining)}`}
      config={config}
      tier={tier}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="mb-1 block text-xs text-white/75">Nominal pembayaran</label>
          <input
            type="text"
            inputMode="numeric"
            value={amountRaw}
            onChange={(e) => setAmountRaw(e.target.value.replace(/[^\d]/g, ''))}
            className="w-full rounded-2xl border border-white/20 bg-white/10 px-4 py-2.5 font-display text-lg font-bold text-white tabular-nums focus:border-sky-300 focus:outline-none"
          />
          <div className="mt-1.5 flex gap-2">
            <button
              type="button"
              onClick={() => setAmountRaw(String(Math.round(remaining / 2)))}
              className="rounded-lg border border-white/15 bg-white/8 px-2.5 py-1 text-[10px] text-white/80 hover:bg-white/16"
            >
              50% ({formatRupiahCompact(Math.round(remaining / 2))})
            </button>
            <button
              type="button"
              onClick={() => setAmountRaw(String(remaining))}
              className="rounded-lg border border-white/15 bg-white/8 px-2.5 py-1 text-[10px] text-white/80 hover:bg-white/16"
            >
              Lunas penuh
            </button>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs text-white/75">Rekening kas</label>
          <select
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className="w-full rounded-2xl border border-white/20 bg-slate-900/90 px-3 py-2.5 text-xs text-white focus:border-sky-300 focus:outline-none"
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.bank} — {a.kind}
              </option>
            ))}
          </select>
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs text-white/85">
          <input
            type="checkbox"
            checked={syncCash}
            onChange={(e) => setSyncCash(e.target.checked)}
            className="h-4 w-4 rounded accent-sky-300"
          />
          <span>Otomatis buat transaksi kas terkait</span>
        </label>

        <button
          type="submit"
          className="w-full rounded-2xl bg-emerald-400 py-3 text-sm font-semibold text-slate-950 hover:bg-emerald-300"
        >
          Simpan Pembayaran
        </button>
      </form>
    </GlassSheet>
  );
}

/* ================= SALARY-FIRST BUDGET SHEET ================= */
interface BudgetSheetProps {
  budgets: Record<BudgetCategoryKey, number>;
  spentByCategory: Record<BudgetCategoryKey, number>;
  monthlyIncomeTarget: number;
  savingsPct: number;
  payday: number;
  config: GlassConfig;
  tier: AndroidTier;
  onClose: () => void;
  onUpdateBudget: (cat: BudgetCategoryKey, amount: number) => void;
  onApplyPreset: (income: number, savingsPct: number) => void;
  onUpdatePayday: (payday: number) => void;
}

export function BudgetSheet({
  budgets,
  spentByCategory,
  monthlyIncomeTarget,
  savingsPct,
  payday,
  config,
  tier,
  onClose,
  onUpdateBudget,
  onApplyPreset,
  onUpdatePayday,
}: BudgetSheetProps) {
  const [pct, setPct] = useState(savingsPct);

  return (
    <GlassSheet
      title="Rencana Budget"
      subtitle="Alokasi otomatis dari gaji — tidak memotong saldo"
      config={config}
      tier={tier}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="space-y-2.5 rounded-2xl border border-white/15 bg-white/8 p-3.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-white/80">
              Target gaji: <strong className="text-white">{formatRupiah(monthlyIncomeTarget)}</strong>
            </span>
            <button
              type="button"
              onClick={() => onApplyPreset(monthlyIncomeTarget, pct)}
              className="whitespace-nowrap rounded-full px-3 py-1 font-semibold text-slate-950 transition hover:brightness-110"
              style={{ backgroundColor: 'var(--zh-accent, #7DD3FC)' }}
            >
              Terapkan
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <div className="mb-1 flex justify-between text-[11px] text-white/70">
                <span>Sisihkan tabung</span>
                <span className="tabular-nums text-white">{pct}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={50}
                step={5}
                value={pct}
                onChange={(e) => setPct(Number(e.target.value))}
                className="h-1.5 w-full accent-sky-300"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-white/70">Tanggal gajian</label>
              <input
                type="number"
                min={1}
                max={31}
                value={payday}
                onChange={(e) => onUpdatePayday(Math.max(1, Math.min(31, Number(e.target.value))))}
                className="w-full rounded-xl border border-white/20 bg-white/10 px-2.5 py-1 text-center font-mono text-xs text-white tabular-nums focus:border-sky-300 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="max-h-72 space-y-3 overflow-y-auto pr-1 no-scrollbar">
          {BUDGET_CATEGORY_KEYS.map((cat) => {
            const spent = spentByCategory[cat] ?? 0;
            const limit = budgets[cat] ?? 0;
            const barPct = limit > 0 ? Math.min(100, Math.round((spent / limit) * 100)) : 0;
            return (
              <div key={cat} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-white">{CATEGORY_META[cat].label}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-white/60 tabular-nums">
                      {formatRupiahCompact(spent)}
                    </span>
                    <input
                      type="number"
                      step={50000}
                      min={0}
                      value={limit}
                      onChange={(e) => onUpdateBudget(cat, Number(e.target.value))}
                      className="w-28 rounded-xl border border-white/20 bg-white/10 px-2.5 py-1 text-right font-mono text-xs text-white tabular-nums focus:border-sky-300 focus:outline-none"
                    />
                  </div>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className={`h-full rounded-full ${
                      barPct >= 90 ? 'bg-amber-300' : 'bg-sky-300'
                    }`}
                    style={{ width: `${barPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-2xl border border-white/25 bg-white/18 py-2.5 text-xs font-semibold text-white hover:bg-white/25"
        >
          Selesai
        </button>
      </div>
    </GlassSheet>
  );
}

/* ================= NOTIFICATION INBOX SHEET ================= */
export function NotificationInboxSheet({
  notifications,
  blockedOtp,
  config,
  tier,
  onClose,
  onRecord,
  onDismiss,
}: {
  notifications: NotificationCandidate[];
  blockedOtp: number;
  config: GlassConfig;
  tier: AndroidTier;
  onClose: () => void;
  onRecord: (id: string) => void;
  onDismiss: (id: string) => void;
}) {
  return (
    <GlassSheet
      title="Kotak Notifikasi"
      subtitle={
        blockedOtp > 0
          ? `${blockedOtp} pesan OTP & promo disaring otomatis`
          : 'Deteksi transaksi otomatis aktif di versi Android native'
      }
      config={config}
      tier={tier}
      onClose={onClose}
    >
      <div className="space-y-3">
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-400/25 bg-emerald-500/12 px-3 py-2 text-[11px] text-emerald-100">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>Hanya notifikasi transaksi yang ditampilkan di sini.</span>
        </div>

        {notifications.length === 0 ? (
          <p className="py-6 text-center text-xs text-white/70">
            Belum ada notifikasi transaksi baru.
          </p>
        ) : (
          notifications.map((n) => (
            <div
              key={n.id}
              className="space-y-2.5 rounded-2xl border border-white/15 bg-white/8 p-3.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white"
                    style={{ backgroundColor: n.color }}
                  >
                    {n.letter}
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-white">
                      {n.app} · {n.title}
                    </p>
                    <p className="text-[10px] text-white/60">{n.time}</p>
                  </div>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-white/80">{n.text}</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onRecord(n.id)}
                  className="flex-1 rounded-xl px-3 py-2 text-xs font-semibold text-slate-950 transition hover:brightness-110"
                  style={{ backgroundColor: 'var(--zh-accent, #7DD3FC)' }}
                >
                  Catat {n.type === 'income' ? '+' : '−'}
                  {formatRupiah(n.amount)}
                </button>
                <button
                  type="button"
                  onClick={() => onDismiss(n.id)}
                  className="rounded-xl border border-white/15 bg-white/8 px-3 py-2 text-xs font-medium text-white/75 hover:bg-white/18"
                >
                  Abaikan
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </GlassSheet>
  );
}

/* ================= SUBSCRIPTIONS SHEET ================= */
export function SubscriptionsSheet({
  subscriptions,
  accounts,
  config,
  tier,
  onClose,
  onAdd,
  onToggle,
  onDelete,
}: {
  subscriptions: SubscriptionItem[];
  accounts: BankAccount[];
  config: GlassConfig;
  tier: AndroidTier;
  onClose: () => void;
  onAdd: (s: Omit<SubscriptionItem, 'id'>) => void;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [day, setDay] = useState('1');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount.replace(/[^\d]/g, ''));
    if (!name.trim() || !num) return;
    onAdd({
      name: name.trim(),
      amount: num,
      dayOfMonth: Math.max(1, Math.min(31, Number(day) || 1)),
      accountId: accounts[0]?.id ?? 'bca',
      active: true,
    });
    setName('');
    setAmount('');
  };

  return (
    <GlassSheet
      title="Langganan Rutin"
      subtitle="Pengingat tagihan bulanan (tidak memotong saldo otomatis)"
      config={config}
      tier={tier}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="divide-y divide-white/10">
          {subscriptions.map((s) => (
            <div key={s.id} className="flex items-center justify-between gap-2 py-2.5">
              <div>
                <p className={`text-sm font-semibold ${s.active ? 'text-white' : 'text-white/45 line-through'}`}>
                  {s.name}
                </p>
                <p className="text-[11px] text-white/65 tabular-nums">
                  {formatRupiah(s.amount)} · Tgl {s.dayOfMonth}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onToggle(s.id)}
                  className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                    s.active
                      ? 'bg-emerald-500/25 text-emerald-200'
                      : 'bg-white/10 text-white/55'
                  }`}
                >
                  {s.active ? 'Aktif' : 'Jeda'}
                </button>
                <button
                  type="button"
                  aria-label={`Hapus ${s.name}`}
                  onClick={() => onDelete(s.id)}
                  className="p-1 text-white/55 hover:text-rose-200"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={handleAdd} className="space-y-2 border-t border-white/15 pt-3">
          <div className="grid grid-cols-12 gap-2">
            <input
              type="text"
              placeholder="Nama layanan"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="col-span-5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs text-white placeholder-white/45 focus:outline-none"
            />
            <input
              type="text"
              inputMode="numeric"
              placeholder="Nominal"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))}
              className="col-span-4 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs text-white tabular-nums placeholder-white/45 focus:outline-none"
            />
            <input
              type="number"
              min={1}
              max={31}
              value={day}
              onChange={(e) => setDay(e.target.value)}
              className="col-span-3 rounded-xl border border-white/20 bg-white/10 px-2 py-2 text-center text-xs text-white tabular-nums focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold text-slate-950 transition hover:brightness-110"
            style={{ backgroundColor: 'var(--zh-accent, #7DD3FC)' }}
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah Pengingat
          </button>
        </form>
      </div>
    </GlassSheet>
  );
}

/* ================= POS TEMPLATES SHEET ================= */
export function TemplatesSheet({
  templates,
  accounts,
  config,
  tier,
  onClose,
  onAdd,
  onDelete,
}: {
  templates: PosTemplate[];
  accounts: BankAccount[];
  config: GlassConfig;
  tier: AndroidTier;
  onClose: () => void;
  onAdd: (t: Omit<PosTemplate, 'id'>) => void;
  onDelete: (id: string) => void;
}) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<PosTemplate['category']>('makan');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount.replace(/[^\d]/g, ''));
    if (!name.trim() || !num) return;
    onAdd({
      name: name.trim(),
      amount: num,
      category,
      accountId: accounts[0]?.id ?? 'blu',
    });
    setName('');
    setAmount('');
  };

  return (
    <GlassSheet
      title="Pintasan Catat Cepat"
      subtitle="Sekali ketuk untuk isi otomatis saat membuka Catat"
      config={config}
      tier={tier}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="divide-y divide-white/10">
          {templates.map((t) => (
            <div key={t.id} className="flex items-center justify-between py-2.5">
              <div>
                <p className="text-sm font-semibold text-white">{t.name}</p>
                <p className="text-[11px] text-white/65 tabular-nums">
                  {CATEGORY_META[t.category].label} · {formatRupiah(t.amount)}
                </p>
              </div>
              <button
                type="button"
                aria-label={`Hapus ${t.name}`}
                onClick={() => onDelete(t.id)}
                className="p-1.5 text-white/55 hover:text-rose-200"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={handleAdd} className="space-y-2 border-t border-white/15 pt-3">
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              placeholder="Nama template"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs text-white placeholder-white/45 focus:outline-none"
            />
            <input
              type="text"
              inputMode="numeric"
              placeholder="Nominal"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))}
              className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs text-white tabular-nums placeholder-white/45 focus:outline-none"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as PosTemplate['category'])}
            className="w-full rounded-xl border border-white/20 bg-slate-900/90 px-3 py-2 text-xs text-white focus:outline-none"
          >
            {BUDGET_CATEGORY_KEYS.map((k) => (
              <option key={k} value={k}>
                {CATEGORY_META[k].label}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold text-slate-950 transition hover:brightness-110"
            style={{ backgroundColor: 'var(--zh-accent, #7DD3FC)' }}
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah Pintasan
          </button>
        </form>
      </div>
    </GlassSheet>
  );
}

/* ================= ADD ACCOUNT SHEET ================= */
export function AddAccountSheet({
  config,
  tier,
  onClose,
  onSave,
}: {
  config: GlassConfig;
  tier: AndroidTier;
  onClose: () => void;
  onSave: (p: NewAccountPayload) => void;
}) {
  const [bank, setBank] = useState('');
  const [kind, setKind] = useState('Tabungan');
  const [cardType, setCardType] = useState('Dompet digital');
  const [balance, setBalance] = useState('');
  const [network, setNetwork] = useState('QRIS');
  const [theme, setTheme] = useState<NewAccountPayload['theme']>('ocean');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bank.trim()) return;
    onSave({
      bank,
      kind,
      cardType,
      initialBalance: Number(balance.replace(/[^\d]/g, '')) || 0,
      network,
      theme,
    });
    onClose();
  };

  return (
    <GlassSheet title="Tambah Rekening / Dompet" config={config} tier={tier} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-3">
        <input
          type="text"
          required
          placeholder="Nama bank / dompet (mis. GoPay, Jenius)"
          value={bank}
          onChange={(e) => setBank(e.target.value)}
          className="w-full rounded-2xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm text-white placeholder-white/45 focus:outline-none"
        />
        <div className="grid grid-cols-2 gap-2.5">
          <input
            type="text"
            placeholder="Peruntukan"
            value={kind}
            onChange={(e) => setKind(e.target.value)}
            className="rounded-2xl border border-white/20 bg-white/10 px-3 py-2 text-xs text-white focus:outline-none"
          />
          <input
            type="text"
            placeholder="Jenis (Bank/E-Wallet)"
            value={cardType}
            onChange={(e) => setCardType(e.target.value)}
            className="rounded-2xl border border-white/20 bg-white/10 px-3 py-2 text-xs text-white focus:outline-none"
          />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <input
            type="text"
            inputMode="numeric"
            placeholder="Saldo awal (Rp)"
            value={balance}
            onChange={(e) => setBalance(e.target.value.replace(/[^\d]/g, ''))}
            className="rounded-2xl border border-white/20 bg-white/10 px-3 py-2 text-xs text-white tabular-nums placeholder-white/45 focus:outline-none"
          />
          <select
            value={network}
            onChange={(e) => setNetwork(e.target.value)}
            className="rounded-2xl border border-white/20 bg-slate-900/90 px-3 py-2 text-xs text-white focus:outline-none"
          >
            <option value="QRIS">QRIS</option>
            <option value="GPN">GPN</option>
            <option value="VISA">VISA</option>
          </select>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {([
            { id: 'midnight', label: 'Malam' },
            { id: 'ocean', label: 'Samudra' },
            { id: 'indigo', label: 'Indigo' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTheme(t.id)}
              className={`rounded-xl border py-2 text-[11px] font-medium ${
                theme === t.id
                  ? 'border-white/60 bg-white/18 text-white'
                  : 'border-white/15 bg-white/5 text-white/70'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button
          type="submit"
          className="w-full rounded-2xl py-2.5 text-sm font-semibold text-slate-950 transition hover:brightness-110"
          style={{ backgroundColor: 'var(--zh-accent, #7DD3FC)' }}
        >
          Simpan Akun
        </button>
      </form>
    </GlassSheet>
  );
}

/* ================= CLOUD SYNC SHEET ================= */
export function CloudSyncSheet({
  lastSyncLabel,
  autoSync,
  config,
  tier,
  onClose,
  onToggleAuto,
  onSyncNow,
}: {
  lastSyncLabel: string;
  autoSync: boolean;
  config: GlassConfig;
  tier: AndroidTier;
  onClose: () => void;
  onToggleAuto: (v: boolean) => void;
  onSyncNow: () => void;
}) {
  return (
    <GlassSheet
      title="Cadangan Google Drive"
      subtitle="Cadangan lokal tersedia via Ekspor Excel & JSON"
      config={config}
      tier={tier}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-2xl border border-white/15 bg-white/8 p-3.5">
          <Cloud className="h-6 w-6 text-sky-200" />
          <div>
            <p className="text-xs font-semibold text-white">Status Cadangan</p>
            <p className="text-[11px] text-white/70">Terakhir: {lastSyncLabel}</p>
          </div>
        </div>

        <label className="flex cursor-pointer items-center justify-between text-xs text-white/85">
          <span>Aktifkan pengingat cadangan otomatis</span>
          <input
            type="checkbox"
            checked={autoSync}
            onChange={(e) => onToggleAuto(e.target.checked)}
            className="h-4 w-4 rounded accent-sky-300"
          />
        </label>

        <button
          type="button"
          onClick={() => {
            onSyncNow();
            onClose();
          }}
          className="inline-flex w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-sm font-semibold text-slate-950 transition hover:brightness-110"
          style={{ backgroundColor: 'var(--zh-accent, #7DD3FC)' }}
        >
          <RefreshCw className="h-4 w-4" />
          Tandai Sudah Dicadangkan
        </button>
      </div>
    </GlassSheet>
  );
}

/* ================= IMPORT EXCEL / CSV SHEET ================= */
export function ImportExcelSheet({
  accounts,
  config,
  tier,
  onClose,
  onImport,
}: {
  accounts: BankAccount[];
  config: GlassConfig;
  tier: AndroidTier;
  onClose: () => void;
  onImport: (items: NewTransactionPayload[], skipDuplicates: boolean) => void;
}) {
  const isLight = useThemeMode() === 'light';
  const fileRef = useRef<HTMLInputElement>(null);
  const [parsed, setParsed] = useState<ParsedImportResult | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setLoading(true);
    setFileName(file.name);
    try {
      const result = await parseSpreadsheetFile(file, accounts);
      setParsed(result);
    } catch (err) {
      setParsed(null);
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membaca file Excel / CSV.');
    } finally {
      setLoading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const totalIncome = parsed
    ? parsed.items.filter((i) => i.type === 'income').reduce((s, i) => s + i.amount, 0)
    : 0;
  const totalExpense = parsed
    ? parsed.items.filter((i) => i.type === 'expense').reduce((s, i) => s + i.amount, 0)
    : 0;

  return (
    <GlassSheet
      title="Impor Excel / CSV"
      subtitle="Mendukung .xlsx, .xls, dan .csv · diproses 100% di perangkat"
      config={config}
      tier={tier}
      onClose={onClose}
    >
      <div className="space-y-4">
        <input
          ref={fileRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={handleFile}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="flex w-full flex-col items-center justify-center gap-2 rounded-[24px] border border-dashed border-white/30 bg-white/6 px-4 py-6 text-center transition hover:bg-white/12"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/10">
            <FileSpreadsheet
              className="h-6 w-6"
              style={{ color: isLight ? '#047857' : '#86efac' }}
            />
          </span>
          <div>
            <p className="text-sm font-semibold text-white">
              {loading ? 'Membaca spreadsheet...' : fileName || 'Pilih File Excel atau CSV'}
            </p>
            <p className="mt-0.5 text-[11px] text-white/65">
              Header otomatis: Tanggal, Judul, Tipe, Kategori, Rekening, Nominal, Catatan
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={downloadExcelTemplate}
          className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-2xl border border-white/18 bg-white/8 text-xs font-semibold text-white/90 hover:bg-white/16"
        >
          <Download className="h-3.5 w-3.5" />
          Unduh Template Excel (.xlsx)
        </button>

        {errorMsg && (
          <p className="rounded-xl border border-rose-400/30 bg-rose-500/15 px-3 py-2 text-[11px] text-rose-200">
            {errorMsg}
          </p>
        )}

        {parsed && (
          <div className="space-y-3 rounded-2xl border border-white/15 bg-white/8 p-3.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-white">
                {parsed.items.length} baris siap diimpor
              </span>
              <span className="text-[11px] text-white/65">
                Sheet: {parsed.sheetName}
                {parsed.skippedRows > 0 ? ` · ${parsed.skippedRows} dilewati` : ''}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {parsed.detectedColumns.map((col) => (
                <span
                  key={col}
                  className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[10px] font-medium text-white/80"
                >
                  {col}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px] tabular-nums">
              <div className="rounded-xl bg-white/6 px-3 py-2">
                <p className="text-white/65">Pemasukan</p>
                <p className="font-bold text-emerald-300">+{formatRupiahCompact(totalIncome)}</p>
              </div>
              <div className="rounded-xl bg-white/6 px-3 py-2">
                <p className="text-white/65">Pengeluaran</p>
                <p className="font-bold text-white">−{formatRupiahCompact(totalExpense)}</p>
              </div>
            </div>

            <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1 no-scrollbar">
              {parsed.items.slice(0, 5).map((item, idx) => (
                <div
                  key={`${item.name}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px]"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">{item.name}</p>
                    <p className="text-[10px] text-white/60">
                      {item.date.slice(0, 10)} · {CATEGORY_META[item.category].label}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 font-mono font-semibold tabular-nums ${
                      item.type === 'income'
                        ? 'text-emerald-300'
                        : item.type === 'transfer'
                          ? 'text-purple-200'
                          : 'text-white'
                    }`}
                  >
                    {item.type === 'income' ? '+' : item.type === 'transfer' ? '' : '−'}
                    {formatRupiahCompact(item.amount)}
                  </span>
                </div>
              ))}
              {parsed.items.length > 5 && (
                <p className="pt-1 text-center text-[10px] text-white/60">
                  + {parsed.items.length - 5} baris lainnya
                </p>
              )}
            </div>

            <label className="flex cursor-pointer items-center gap-2 pt-1 text-[11px] text-white/85">
              <input
                type="checkbox"
                checked={skipDuplicates}
                onChange={(e) => setSkipDuplicates(e.target.checked)}
                className="h-4 w-4 rounded accent-sky-300"
              />
              <span>Lewati transaksi duplikat (tanggal, nama, & nominal sama)</span>
            </label>

            <button
              type="button"
              disabled={parsed.items.length === 0}
              onClick={() => {
                onImport(parsed.items, skipDuplicates);
                onClose();
              }}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl text-xs font-bold text-slate-950 transition hover:brightness-105 disabled:opacity-50"
              style={{ backgroundColor: 'var(--zh-accent, #7DD3FC)' }}
            >
              <Check className="h-4 w-4" />
              Impor {parsed.items.length} Transaksi
            </button>
          </div>
        )}
      </div>
    </GlassSheet>
  );
}

/* ================= DATA EXPORT & IMPORT SHEET ================= */
export function DataExportSheet({
  transactionCount,
  config,
  tier,
  onClose,
  onOpenImportExcel,
  onExportExcel,
  onExportCsv,
  onExportJson,
  onResetAllData,
}: {
  transactionCount: number;
  config: GlassConfig;
  tier: AndroidTier;
  onClose: () => void;
  onOpenImportExcel: () => void;
  onExportExcel: () => void;
  onExportCsv: () => void;
  onExportJson: () => void;
  onResetAllData: () => void;
}) {
  return (
    <GlassSheet
      title="Data, Impor & Ekspor"
      subtitle={`${transactionCount} transaksi tersimpan lokal`}
      config={config}
      tier={tier}
      onClose={onClose}
    >
      <div className="space-y-2.5">
        <button
          type="button"
          onClick={() => {
            onOpenImportExcel();
          }}
          className="flex w-full items-center gap-3 rounded-2xl border border-white/25 bg-white/15 p-3.5 text-left text-xs hover:bg-white/24"
        >
          <Upload className="h-4 w-4 text-sky-200" />
          <div>
            <p className="font-semibold text-white">Impor Excel / CSV</p>
            <p className="text-[11px] text-white/70">Baca file .xlsx, .xls, atau .csv langsung di perangkat</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            onExportExcel();
            onClose();
          }}
          className="flex w-full items-center gap-3 rounded-2xl border border-white/20 bg-white/10 p-3.5 text-left text-xs hover:bg-white/18"
        >
          <FileSpreadsheet className="h-4 w-4 text-emerald-300" />
          <div>
            <p className="font-semibold text-white">Ekspor Excel (.xlsx)</p>
            <p className="text-[11px] text-white/65">File workbook rapi siap olah di Excel</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            onExportCsv();
            onClose();
          }}
          className="flex w-full items-center gap-3 rounded-2xl border border-white/20 bg-white/10 p-3.5 text-left text-xs hover:bg-white/18"
        >
          <Download className="h-4 w-4 text-emerald-300" />
          <div>
            <p className="font-semibold text-white">Ekspor CSV Mutasi</p>
            <p className="text-[11px] text-white/65">Kompatibel dengan Google Sheets</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            onExportJson();
            onClose();
          }}
          className="flex w-full items-center gap-3 rounded-2xl border border-white/20 bg-white/10 p-3.5 text-left text-xs hover:bg-white/18"
        >
          <FileJson className="h-4 w-4 text-sky-200" />
          <div>
            <p className="font-semibold text-white">Backup JSON Lengkap</p>
            <p className="text-[11px] text-white/65">Rekening, transaksi, pinjaman, template & langganan</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            onResetAllData();
            onClose();
          }}
          className="flex w-full items-center gap-3 rounded-2xl border border-rose-400/30 bg-rose-500/15 p-3.5 text-left text-xs hover:bg-rose-500/25"
        >
          <RotateCcw className="h-4 w-4 text-rose-200" />
          <div>
            <p className="font-semibold text-rose-100">Hapus Semua Data</p>
            <p className="text-[11px] text-rose-200/75">Kosongkan transaksi, pinjaman, langganan & pintasan lokal</p>
          </div>
        </button>
      </div>
    </GlassSheet>
  );
}
