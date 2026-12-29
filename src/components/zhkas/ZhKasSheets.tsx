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
  LogIn,
  LogOut,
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
  CloudSettings,
  DebtDirection,
  DebtItem,
  NotificationCandidate,
  NotificationRule,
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
  getNotificationCaptureStatus,
  openNotificationListenerSettings,
  setNotificationCaptureEnabled,
} from '../../lib/notificationCapture';
import { appLabelForPackage } from '../../lib/notificationRules';
import {
  NewAccountPayload,
  NewDebtPayload,
  NewTransactionPayload,
} from '../../lib/zhkasStore';
import { recognizeReceiptFromBlob } from '../../lib/receiptOcr';
import {
  BackupState,
  deleteBackup,
  downloadBackup,
  DriveBackupFile,
  ensureAccessToken,
  formatCloudDate,
  formatCloudSize,
  hasActiveSession,
  isCloudSignedIn,
  listBackups,
  shouldOfferRestore,
  signInWithGoogle,
  signOutGoogle,
  uploadCurrentBackup,
} from '../../lib/cloud';
import {
  cancelNativeSpeech,
  isNativeSpeechAvailable,
  isNativeSpeechPlatform,
  startNativeSpeech,
} from '../../lib/speechInput';
import { AndroidTier, GlassConfig } from '../../types/glass';
import { LiquidGlassSurface } from '../LiquidGlassSurface';
import { CategoryIcon } from './CategoryIcon';
import { TemplateStrip } from './TemplateStrip';
import { categoryForType, templateTypeLabel } from '../../lib/templateUtils';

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
          className="rounded-b-none text-white sm:rounded-b-[30px]"
        >
          <div className="no-scrollbar max-h-[90vh] overflow-y-auto overscroll-contain p-5">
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
          </div>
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
  accountId?: string;
  toAccountId?: string;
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
  onAddTemplate: (tpl: Omit<PosTemplate, 'id'>) => void;
  onUpdateTemplate: (id: string, patch: Partial<Omit<PosTemplate, 'id'>>) => void;
  onDeleteTemplate: (id: string) => void;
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
  onAddTemplate,
  onUpdateTemplate,
  onDeleteTemplate,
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
  const initialAccountId =
    editTransaction?.accountId &&
    (accounts.some((a) => a.id === editTransaction.accountId) ||
      editTransaction.accountId === 'later')
      ? editTransaction.accountId
      : prefill?.accountId && accounts.some((a) => a.id === prefill.accountId)
        ? prefill.accountId
        : accounts[0]?.id ?? 'later';
  const initialToAccountId =
    editTransaction?.toAccountId &&
    editTransaction.toAccountId !== initialAccountId &&
    accounts.some((a) => a.id === editTransaction.toAccountId)
      ? editTransaction.toAccountId
      : prefill?.toAccountId &&
          prefill.toAccountId !== initialAccountId &&
          accounts.some((a) => a.id === prefill.toAccountId)
        ? prefill.toAccountId
        : accounts.find((a) => a.id !== initialAccountId)?.id ??
          accounts[1]?.id ??
          'later';
  const [accountId, setAccountId] = useState(initialAccountId);
  const [toAccountId, setToAccountId] = useState(initialToAccountId);
  const [dateStr, setDateStr] = useState(
    editTransaction ? toDateInputValue(new Date(editTransaction.date)) : toDateInputValue()
  );
  const [note, setNote] = useState(editTransaction?.note ?? prefill?.note ?? '');
  const [quickInput, setQuickInput] = useState('');
  const [captureBanner, setCaptureBanner] = useState<string | null>(prefill?.banner ?? null);
  const [showDetails, setShowDetails] = useState<boolean>(Boolean(editTransaction || prefill));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null);
  const [templateBanner, setTemplateBanner] = useState<string | null>(null);

  const parsedQuick = parseQuickEntry(quickInput, accounts);
  const effectiveCategory = categoryForType(type, category);
  const numericDraftAmount = Number(amountRaw.replace(/[^\d]/g, '')) || 0;
  const templateDraft = {
    name: name.trim() || CATEGORY_META[effectiveCategory].label,
    title: name.trim(),
    type,
    category: effectiveCategory,
    amount: numericDraftAmount,
    accountId,
  };

  const applyTemplate = (tpl: PosTemplate | null) => {
    setActiveTemplateId(tpl?.id ?? null);
    if (!tpl) {
      setTemplateBanner(null);
      return;
    }
    setErrorMsg(null);
    setType(tpl.type);
    setName(tpl.title || tpl.name);
    setCategory(categoryForType(tpl.type, tpl.category));
    if (tpl.amount > 0) setAmountRaw(String(tpl.amount));
    if (tpl.accountId && accounts.some((a) => a.id === tpl.accountId)) {
      setAccountId(tpl.accountId);
      if (tpl.type === 'transfer' && toAccountId === tpl.accountId) {
        const other = accounts.find((a) => a.id !== tpl.accountId);
        if (other) setToAccountId(other.id);
      }
    }
    if (tpl.type === 'transfer' && accountId === 'later') {
      setAccountId(accounts[0]?.id ?? 'later');
    }
    setCaptureBanner(null);
    setTemplateBanner(
      `Template "${tpl.name}" diterapkan. ${
        tpl.amount > 0 ? 'Nominal sudah terisi, ' : 'Isi nominal di keypad, '
      }lalu periksa detail.`
    );
  };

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
    if (parsedQuick.type === 'transfer' && parsedQuick.toAccountId) {
      const source =
        parsedQuick.accountId && parsedQuick.accountId !== parsedQuick.toAccountId
          ? parsedQuick.accountId
          : accounts.find((a) => a.id !== parsedQuick.toAccountId)?.id;
      if (source) setAccountId(source);
      if (parsedQuick.toAccountId !== source) {
        setToAccountId(parsedQuick.toAccountId);
      }
    } else if (
      parsedQuick.accountId &&
      accounts.some((a) => a.id === parsedQuick.accountId)
    ) {
      setAccountId(parsedQuick.accountId);
    }
    setCaptureBanner(`Terisi otomatis: ${parsedQuick.name} · ${formatRupiah(parsedQuick.amount)}`);
    setTemplateBanner(null);
    setActiveTemplateId(null);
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
        category: effectiveCategory,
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

        {(templateBanner || captureBanner) && (
          <div className="rounded-xl border border-emerald-300/35 bg-emerald-400/15 px-3 py-2 text-[11px] text-emerald-100">
            {templateBanner || captureBanner}
          </div>
        )}

        {!editTransaction && (
          <TemplateStrip
            templates={templates}
            accounts={accounts}
            activeId={activeTemplateId}
            draft={templateDraft}
            onPick={applyTemplate}
            onAdd={onAddTemplate}
            onUpdate={onUpdateTemplate}
            onDelete={onDeleteTemplate}
          />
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

/* ================= VOICE CAPTURE SHEET ================= */
interface VoiceCaptureSheetProps {
  accounts: BankAccount[];
  templates: PosTemplate[];
  config: GlassConfig;
  tier: AndroidTier;
  onClose: () => void;
  onAddTemplate: (tpl: Omit<PosTemplate, 'id'>) => void;
  onUpdateTemplate: (id: string, patch: Partial<Omit<PosTemplate, 'id'>>) => void;
  onDeleteTemplate: (id: string) => void;
  onApply: (prefill: CapturePrefill) => void;
}

type WebSpeechRecognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
};

function getWebSpeechCtor(): (new () => WebSpeechRecognition) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => WebSpeechRecognition;
    webkitSpeechRecognition?: new () => WebSpeechRecognition;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function VoiceCaptureSheet({
  accounts,
  templates,
  config,
  tier,
  onClose,
  onAddTemplate,
  onUpdateTemplate,
  onDeleteTemplate,
  onApply,
}: VoiceCaptureSheetProps) {
  const isLight = useThemeMode() === 'light';
  const [phase, setPhase] = useState<'idle' | 'listening' | 'done' | 'error'>('listening');
  const [transcript, setTranscript] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [runId, setRunId] = useState(0);
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null);
  const sessionRef = useRef(0);
  const webRecRef = useRef<WebSpeechRecognition | null>(null);

  useEffect(() => {
    const session = ++sessionRef.current;
    let disposed = false;
    let lastText = '';
    let webWatchdog: number | null = null;
    const clearWebWatchdog = () => {
      if (webWatchdog !== null) {
        window.clearTimeout(webWatchdog);
        webWatchdog = null;
      }
    };

    setPhase('listening');
    setTranscript('');
    setErrorMsg(null);

    const fail = (message: string) => {
      if (disposed || session !== sessionRef.current) return;
      clearWebWatchdog();
      setPhase('error');
      setErrorMsg(message);
    };

    const startWeb = () => {
      const Rec = getWebSpeechCtor();
      if (!Rec) {
        fail('Pengenalan suara tidak tersedia di browser ini. Ketik transaksi manual di kolom teks.');
        return;
      }
      try {
        const rec = new Rec();
        webRecRef.current = rec;
        rec.lang = 'id-ID';
        rec.interimResults = true;
        rec.continuous = false;
        rec.maxAlternatives = 1;
        rec.onresult = (event) => {
          if (disposed || session !== sessionRef.current) return;
          let finalText = '';
          let interimText = '';
          for (let i = 0; i < event.results.length; i += 1) {
            const result = event.results[i] as ArrayLike<{ transcript: string }> & {
              isFinal?: boolean;
            };
            const part = result?.[0]?.transcript || '';
            if (result?.isFinal) finalText += part;
            else interimText += part;
          }
          const text = (finalText || interimText).trim();
          if (text) {
            lastText = finalText.trim() || text;
            clearWebWatchdog();
            setTranscript(text);
          }
        };
        rec.onerror = (event) => {
          clearWebWatchdog();
          const code = String(event?.error || '');
          if (code === 'no-speech') {
            fail('Suara tidak terdengar. Coba bicara lebih dekat lalu ulangi, atau ketik manual.');
          } else if (code === 'not-allowed' || code === 'service-not-allowed') {
            fail('Izin mikrofon ditolak. Izinkan mikrofon lalu ulangi, atau ketik manual.');
          } else if (code === 'network') {
            fail('Pengenalan suara butuh koneksi internet. Coba lagi saat online atau ketik manual.');
          } else {
            fail('Pengenalan suara gagal. Coba lagi atau ketik transaksi manual.');
          }
        };
        rec.onend = () => {
          clearWebWatchdog();
          if (disposed || session !== sessionRef.current) return;
          webRecRef.current = null;
          if (lastText.trim()) {
            setTranscript(lastText.trim());
            setPhase('done');
          } else {
            setPhase('error');
            setErrorMsg('Tidak ada suara yang dikenali. Coba lagi atau ketik transaksi manual.');
          }
        };
        // Pengaman bila browser/WebView tidak pernah memicu onerror/onend
        // (mis. izin mikrofon menggantung): jangan biarkan status "Mendengarkan..." selamanya.
        webWatchdog = window.setTimeout(() => {
          webWatchdog = null;
          if (disposed || session !== sessionRef.current || lastText.trim()) return;
          const stuck = webRecRef.current;
          webRecRef.current = null;
          if (stuck) {
            try {
              stuck.onresult = null;
              stuck.onerror = null;
              stuck.onend = null;
              if (stuck.abort) stuck.abort();
              else stuck.stop();
            } catch {
              // Abaikan kegagalan menghentikan recognizer yang macet
            }
          }
          fail(
            'Waktu mendengarkan habis dan tidak ada suara yang dikenali. Coba rekam ulang atau ketik transaksi manual.'
          );
        }, 12000);
        rec.start();
      } catch {
        fail('Gagal memulai pengenalan suara. Coba lagi atau ketik manual.');
      }
    };

    const run = async () => {
      if (isNativeSpeechPlatform()) {
        const available = await isNativeSpeechAvailable();
        if (disposed || session !== sessionRef.current) return;
        if (!available) {
          fail(
            'Layanan pengenalan suara tidak tersedia di perangkat ini. Ketik transaksi manual di kolom teks.'
          );
          return;
        }
        try {
          const text = await startNativeSpeech('id-ID', (partial) => {
            if (!disposed && session === sessionRef.current) setTranscript(partial);
          });
          if (disposed || session !== sessionRef.current) return;
          setTranscript(text);
          setPhase('done');
        } catch (error) {
          const err = error as { message?: string };
          fail(err?.message || 'Pengenalan suara gagal. Coba lagi atau ketik manual.');
        }
        return;
      }
      startWeb();
    };
    void run();

    return () => {
      disposed = true;
      clearWebWatchdog();
      const rec = webRecRef.current;
      webRecRef.current = null;
      if (rec) {
        try {
          rec.onresult = null;
          rec.onerror = null;
          rec.onend = null;
          if (rec.abort) rec.abort();
          else rec.stop();
        } catch {
          // Ignore Web Speech cleanup failures
        }
      }
      void cancelNativeSpeech();
    };
  }, [runId]);

  const normalized = transcript
    .replace(/\bribu\b/gi, 'rb')
    .replace(/\bjuta\b/gi, 'jt')
    .trim()
    .replace(/^beli\s+/i, '');
  const parsed = normalized ? parseQuickEntry(normalized, accounts) : null;
  const activeTemplate = templates.find((t) => t.id === activeTemplateId) ?? null;
  const parsedIsValid = phase === 'done' && Boolean(parsed) && (parsed?.amount || 0) > 0;
  const canApply = parsedIsValid || Boolean(activeTemplate);
  const effectiveType: TransactionType = activeTemplate
    ? activeTemplate.type
    : (parsed?.type ?? 'expense');
  const effectiveCategory: CategoryKey = activeTemplate
    ? categoryForType(activeTemplate.type, activeTemplate.category)
    : parsed?.category
      ? categoryForType(parsed.type, parsed.category as CategoryKey)
      : 'lainnya';
  const effectiveAmount =
    parsed && parsed.amount > 0 ? parsed.amount : (activeTemplate?.amount ?? 0);
  const effectiveName = activeTemplate
    ? activeTemplate.title || activeTemplate.name
    : (parsed?.name ?? '');
  const effectiveAccountId = activeTemplate
    ? accounts.some((a) => a.id === activeTemplate.accountId)
      ? activeTemplate.accountId
      : (parsed?.accountId ?? '')
    : (parsed?.accountId ?? '');
  const effectiveToAccountId =
    effectiveType !== 'transfer'
      ? undefined
      : parsed?.type === 'transfer' && parsed.toAccountId
        ? parsed.toAccountId
        : accounts.find((a) => a.id !== effectiveAccountId)?.id;

  const templateDraft = {
    name: parsed?.name || activeTemplate?.name || transcript.trim() || 'Template suara',
    title: parsed?.name || activeTemplate?.title || transcript.trim() || '',
    type: parsed?.type ?? activeTemplate?.type ?? 'expense',
    category: parsed?.category
      ? categoryForType(parsed.type, parsed.category as CategoryKey)
      : activeTemplate?.category ?? 'lainnya',
    amount: parsed?.amount || activeTemplate?.amount || 0,
    accountId: parsed?.accountId || activeTemplate?.accountId || accounts[0]?.id || '',
  };

  const handleTranscriptChange = (value: string) => {
    if (phase === 'listening') {
      sessionRef.current += 1;
      void cancelNativeSpeech();
      const rec = webRecRef.current;
      webRecRef.current = null;
      if (rec) {
        try {
          rec.onresult = null;
          rec.onerror = null;
          rec.onend = null;
          if (rec.abort) rec.abort();
          else rec.stop();
        } catch {
          // Ignore Web Speech cleanup failures
        }
      }
    }
    setTranscript(value);
    setErrorMsg(null);
    setPhase(value.trim() ? 'done' : 'idle');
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
      <div className="space-y-5 pt-2">
        {/* Centered 3D Luminous Orb Stage */}
        <div className="relative flex h-[188px] items-center justify-center">
          <div
            aria-hidden="true"
            className="h-[168px] w-[168px] rounded-full border"
            style={{
              borderColor: isLight ? 'rgba(14,165,233,0.16)' : 'rgba(191,206,166,0.12)',
            }}
          />
          {phase === 'listening' && (
            <div
              aria-hidden="true"
              className="zh-orb-ripple absolute h-[124px] w-[124px] rounded-full border"
              style={{
                borderColor: isLight ? 'rgba(14,165,233,0.38)' : 'rgba(191,206,166,0.32)',
              }}
            />
          )}
          <div
            aria-hidden="true"
            className="absolute h-[148px] w-[148px] rounded-full blur-2xl"
            style={{
              background: isLight
                ? 'radial-gradient(circle, rgba(14,165,233,0.28) 0%, transparent 72%)'
                : 'radial-gradient(circle, rgba(191,206,166,0.32) 0%, transparent 72%)',
            }}
          />
          <button
            type="button"
            onClick={() => setRunId((n) => n + 1)}
            aria-label={phase === 'listening' ? 'Mulai ulang perekaman suara' : 'Rekam suara lagi'}
            className={`absolute flex h-[84px] w-[84px] items-center justify-center rounded-full transition-transform active:scale-95 ${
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
          >
            {phase === 'listening' ? (
              <span
                aria-hidden="true"
                className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-slate-950/20"
                style={{ borderTopColor: isLight ? '#0f172a' : '#0b1220' }}
              />
            ) : (
              <Mic className="h-6 w-6" style={{ color: isLight ? '#0f172a' : '#111827' }} />
            )}
          </button>
        </div>

        {/* Live Status */}
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="flex items-center justify-center gap-2 text-sm font-medium text-white/90">
            {phase === 'listening' ? (
              <span
                aria-hidden="true"
                className="inline-block h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-white/20"
                style={{ borderTopColor: orbBase }}
              />
            ) : phase === 'error' ? (
              <X className="h-4 w-4 shrink-0 text-rose-300" />
            ) : (
              <Check
                className="h-4 w-4 shrink-0"
                style={{ color: isLight ? '#047857' : '#bfcea6' }}
              />
            )}
            <span className="truncate">
              {phase === 'listening'
                ? transcript
                  ? `Mendengarkan "${transcript}"...`
                  : 'Mendengarkan... ucapkan mis. "kopi susu 25 ribu"'
                : phase === 'error'
                  ? activeTemplate
                    ? `Template siap: ${effectiveName}`
                    : 'Suara belum terbaca'
                  : activeTemplate && !parsed
                    ? `Template siap: ${effectiveName}`
                    : parsed
                      ? `Terdeteksi: ${parsed.name} · ${formatRupiah(parsed.amount)}`
                      : 'Ketik transaksi di kolom bawah'}
            </span>
          </div>
          {errorMsg && (
            <p className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[11px] leading-relaxed text-rose-100">
              {errorMsg}
            </p>
          )}
        </div>

        {/* Editable transcript / manual fallback */}
        <div className="space-y-1.5">
          <label
            htmlFor="zh-voice-transcript"
            className="block text-left text-[11px] font-medium text-white/65"
          >
            Hasil suara (bisa dikoreksi atau diketik manual)
          </label>
          <textarea
            id="zh-voice-transcript"
            rows={2}
            value={transcript}
            onChange={(e) => handleTranscriptChange(e.target.value)}
            placeholder='Contoh: kopi susu 25 ribu, bensin 50rb, gaji 5jt'
            className="w-full resize-none rounded-2xl border border-white/15 bg-white/8 px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-sky-300/60 focus:outline-none"
          />
        </div>

        {/* Template cepat: pilih atau simpan dari hasil suara */}
        <TemplateStrip
          templates={templates}
          accounts={accounts}
          activeId={activeTemplateId}
          draft={templateDraft}
          onPick={(tpl) => setActiveTemplateId(tpl?.id ?? null)}
          onAdd={onAddTemplate}
          onUpdate={onUpdateTemplate}
          onDelete={onDeleteTemplate}
        />

        {/* Parsed preview */}
        {canApply && (
          <div className="flex w-full items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/6 px-4 py-3 text-left">
            <div className="min-w-0">
              <p className="text-[10.5px] uppercase tracking-wide text-white/55">
                {activeTemplate ? 'Template dipakai' : 'Terdeteksi'}
              </p>
              <p className="truncate text-sm font-semibold text-white">
                {effectiveName || CATEGORY_META[effectiveCategory].label}
              </p>
              <p className="text-[11px] text-white/60">
                {templateTypeLabel(effectiveType)} · {CATEGORY_META[effectiveCategory].label}
              </p>
            </div>
            <p className="shrink-0 font-display text-lg font-bold tabular-nums text-white">
              {effectiveAmount > 0 ? formatRupiah(effectiveAmount) : 'Nominal manual'}
            </p>
          </div>
        )}
        {phase === 'done' && transcript.trim() && !parsed && (
          <p className="rounded-xl border border-amber-300/25 bg-amber-400/10 px-3 py-2 text-[11px] leading-relaxed text-amber-100">
            Nominal belum terbaca. Tulis nama dan harga, mis. &ldquo;kopi susu 25 ribu&rdquo;.
          </p>
        )}
        {phase === 'done' && parsed && parsed.amount <= 0 && (
          <p className="rounded-xl border border-amber-300/25 bg-amber-400/10 px-3 py-2 text-[11px] leading-relaxed text-amber-100">
            Nominal belum terbaca. Tambahkan harga, mis. &ldquo;{parsed.name.toLowerCase()} 25 ribu&rdquo;.
          </p>
        )}

        {/* Actions */}
        <div className="flex w-full items-center gap-2">
          <button
            type="button"
            onClick={() => setRunId((n) => n + 1)}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/8 text-xs font-semibold text-white hover:bg-white/16"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Rekam Ulang
          </button>
          <button
            type="button"
            disabled={!canApply}
            onClick={() => {
              if (!canApply) return;
              const noteParts: string[] = [];
              if (transcript.trim()) noteParts.push(`Input suara: "${transcript.trim()}"`);
              if (activeTemplate) noteParts.push(`Template: ${activeTemplate.name}`);
              onApply({
                type: effectiveType,
                amount: effectiveAmount,
                name: effectiveName || CATEGORY_META[effectiveCategory].label,
                category: effectiveCategory,
                accountId: effectiveAccountId || undefined,
                toAccountId: effectiveType === 'transfer' ? effectiveToAccountId : undefined,
                note: noteParts.join(' · '),
                banner: activeTemplate
                  ? `Terisi dari template "${activeTemplate.name}". Periksa lalu simpan.`
                  : `Terisi dari suara: "${transcript.trim()}". Periksa lalu simpan.`,
              });
            }}
            className="inline-flex min-h-[44px] flex-[1.5] items-center justify-center gap-1.5 rounded-2xl text-xs font-bold text-slate-950 transition-opacity hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-40"
            style={{ backgroundColor: isLight ? 'var(--zh-accent, #7DD3FC)' : '#bfcea6' }}
          >
            <Check className="h-4 w-4" />
            Pakai ke Form
          </button>
        </div>

        {/* Info Box */}
        <div className="flex items-start gap-3 rounded-2xl border border-white/15 bg-white/6 p-3.5 text-[11px] leading-relaxed text-white/70">
          <Mic
            className="mt-0.5 h-4 w-4 shrink-0"
            style={{ color: isLight ? '#0369a1' : '#bfcea6' }}
          />
          <p>
            Suara dikenali oleh layanan pengenalan suara perangkat (SpeechRecognizer) lalu
            nominalnya diurai secara lokal. Tidak ada audio yang dikirim ke server ZhKas.
          </p>
        </div>
      </div>
    </GlassSheet>
  );
}

/* ================= RECEIPT SCAN SHEET ================= */
interface ReceiptScanSheetProps {
  accounts: BankAccount[];
  templates: PosTemplate[];
  config: GlassConfig;
  tier: AndroidTier;
  onClose: () => void;
  onAddTemplate: (tpl: Omit<PosTemplate, 'id'>) => void;
  onUpdateTemplate: (id: string, patch: Partial<Omit<PosTemplate, 'id'>>) => void;
  onDeleteTemplate: (id: string) => void;
  onApply: (prefill: CapturePrefill) => void;
}

const SCAN_CATEGORY_KEYS: CategoryKey[] = [
  'makan',
  'transport',
  'belanja',
  'tagihan',
  'hiburan',
  'kesehatan',
  'lainnya',
  'hutang',
];

export function ReceiptScanSheet({
  accounts,
  templates,
  config,
  tier,
  onClose,
  onAddTemplate,
  onUpdateTemplate,
  onDeleteTemplate,
  onApply,
}: ReceiptScanSheetProps) {
  const isLight = useThemeMode() === 'light';
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const objectUrlRef = useRef<string | null>(null);
  const runSeqRef = useRef(0);
  const [phase, setPhase] = useState<'idle' | 'scanning' | 'done' | 'error'>('idle');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [status, setStatus] = useState('Ambil foto struk atau pilih dari galeri.');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [merchant, setMerchant] = useState('');
  const [amountDigits, setAmountDigits] = useState('');
  const [category, setCategory] = useState<CategoryKey>('lainnya');
  const [itemCount, setItemCount] = useState(0);
  const [rawText, setRawText] = useState('');
  const [showRawText, setShowRawText] = useState(false);
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null);

  const activeTemplate = templates.find((t) => t.id === activeTemplateId) ?? null;

  useEffect(() => {
    return () => {
      runSeqRef.current += 1;
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, []);

  const handlePickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    const seq = ++runSeqRef.current;
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    setPreviewUrl(url);
    setPhase('scanning');
    setErrorMsg(null);
    setRawText('');
    setMerchant('');
    setAmountDigits('');
    setItemCount(0);
    setShowRawText(false);
    setActiveTemplateId(null);
    setStatus('Membaca teks struk di perangkat...');

    try {
      const { text, parsed } = await recognizeReceiptFromBlob(file);
      if (seq !== runSeqRef.current) return;
      const name = String(parsed.merchantName || parsed.name || '').trim() || 'Struk Belanja';
      const amount = Math.max(0, Math.round(Number(parsed.amount) || 0));
      const cat =
        parsed.categoryKey && SCAN_CATEGORY_KEYS.includes(parsed.categoryKey as CategoryKey)
          ? (parsed.categoryKey as CategoryKey)
          : 'lainnya';
      setRawText(text);
      setMerchant(name);
      setAmountDigits(amount > 0 ? String(amount) : '');
      setCategory(cat);
      setItemCount(Array.isArray(parsed.items) ? parsed.items.length : 0);
      setPhase('done');
      setStatus(
        amount > 0
          ? `Terbaca: ${name} · ${formatRupiah(amount)}. Periksa lalu pakai ke form.`
          : `Teks terbaca, tapi nominal belum yakin. Isi nominal manual di bawah.`
      );
    } catch (error) {
      if (seq !== runSeqRef.current) return;
      const message =
        error instanceof Error ? error.message : 'Gagal membaca struk. Coba foto lain.';
      setPhase('error');
      setErrorMsg(message);
      setStatus('Scan belum berhasil.');
    }
  };

  const finalAmount = Number(amountDigits.replace(/\D/g, '')) || 0;
  const effectiveAmount = finalAmount > 0 ? finalAmount : (activeTemplate?.amount ?? 0);
  const canApply = phase === 'done' && Boolean(activeTemplate || finalAmount > 0);
  const frameAccent = isLight ? '#0284c7' : '#bfcea6';
  const isScanning = phase === 'scanning';

  const scanDraft = {
    name: merchant.trim() || activeTemplate?.name || 'Struk Belanja',
    title: merchant.trim() || activeTemplate?.title || '',
    type: activeTemplate?.type ?? ('expense' as TransactionType),
    category: activeTemplate
      ? categoryForType(activeTemplate.type, activeTemplate.category)
      : category,
    amount: finalAmount || activeTemplate?.amount || 0,
    accountId: activeTemplate?.accountId || accounts[0]?.id || '',
  };

  const handleApply = () => {
    if (!canApply) return;
    const finalType: TransactionType = activeTemplate ? activeTemplate.type : 'expense';
    const finalCategory = activeTemplate
      ? categoryForType(finalType, activeTemplate.category)
      : categoryForType(finalType, category);
    const finalName = activeTemplate
      ? activeTemplate.title || activeTemplate.name
      : merchant.trim() || 'Struk Belanja';
    const finalAccount = activeTemplate?.accountId &&
      accounts.some((a) => a.id === activeTemplate.accountId)
      ? activeTemplate.accountId
      : undefined;
    const noteParts = ['Scan struk (OCR perangkat)'];
    if (itemCount > 0) noteParts.push(`${itemCount} item`);
    if (activeTemplate) noteParts.push(`Template: ${activeTemplate.name}`);
    onApply({
      type: finalType,
      amount: effectiveAmount,
      name: finalName,
      category: finalCategory,
      accountId: finalAccount,
      toAccountId:
        finalType === 'transfer'
          ? accounts.find((a) => a.id !== finalAccount)?.id
          : undefined,
      note: noteParts.join(' · '),
      banner: activeTemplate
        ? `Terisi dari template "${activeTemplate.name}". Periksa lalu simpan.`
        : `Terisi dari scan struk: ${finalName} — ${formatRupiah(effectiveAmount)}. Periksa lalu simpan.`,
    });
  };

  const handleManualFallback = () => {
    onApply({
      type: 'expense',
      amount: 0,
      name: '',
      category: 'lainnya',
      note: 'Scan struk belum terbaca — diisi manual',
      banner: 'Scan belum terbaca — lanjut isi transaksi manual.',
    });
  };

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
        <div className="relative flex h-[200px] items-center justify-center overflow-hidden rounded-[26px] border border-white/15 bg-white/5 p-5">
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

          <div className="relative flex h-[132px] w-[176px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-white/8 p-2">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Pratinjau foto struk"
                className="h-full w-full rounded-xl object-contain"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 text-center">
                <Camera className="h-6 w-6" style={{ color: frameAccent }} />
                <p className="text-[11px] font-medium text-white/70">
                  Foto struk akan dibaca di HP ini
                </p>
              </div>
            )}
          </div>

          {isScanning && (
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

        {/* Status */}
        <div className="flex flex-col items-center gap-2.5 text-center">
          <div className="flex items-center justify-center gap-2.5 text-xs font-medium text-white/85">
            {isScanning ? (
              <span
                aria-hidden="true"
                className="inline-block h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-white/20"
                style={{ borderTopColor: frameAccent }}
              />
            ) : phase === 'done' ? (
              <Check className="h-4 w-4 shrink-0" style={{ color: frameAccent }} />
            ) : phase === 'error' ? (
              <X className="h-4 w-4 shrink-0 text-rose-300" />
            ) : (
              <Camera className="h-4 w-4 shrink-0" style={{ color: frameAccent }} />
            )}
            <span>{status}</span>
          </div>
          {errorMsg && (
            <p className="w-full rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[11px] leading-relaxed text-rose-100">
              {errorMsg}
            </p>
          )}
        </div>

        {/* Hidden file inputs: camera capture + gallery */}
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handlePickFile}
          className="hidden"
        />
        <input
          ref={galleryRef}
          type="file"
          accept="image/*"
          onChange={handlePickFile}
          className="hidden"
        />

        {phase === 'done' && (
          <div className="space-y-3 rounded-2xl border border-white/15 bg-white/6 p-3.5 text-left">
            <TemplateStrip
              templates={templates}
              accounts={accounts}
              activeId={activeTemplateId}
              draft={scanDraft}
              onPick={(tpl) => {
                setActiveTemplateId(tpl?.id ?? null);
                if (tpl) {
                  setMerchant(tpl.title || tpl.name);
                  setCategory(categoryForType('expense', tpl.category));
                  if (tpl.amount > 0 && finalAmount <= 0) setAmountDigits(String(tpl.amount));
                }
              }}
              onAdd={onAddTemplate}
              onUpdate={onUpdateTemplate}
              onDelete={onDeleteTemplate}
            />
            <div>
              <label
                htmlFor="zh-scan-merchant"
                className="mb-1 block text-[11px] font-medium text-white/65"
              >
                Nama toko / merchant
              </label>
              <input
                id="zh-scan-merchant"
                type="text"
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                placeholder="Struk Belanja"
                className="w-full rounded-xl border border-white/15 bg-white/8 px-3 py-2 text-sm text-white placeholder:text-white/35 focus:border-sky-300/60 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="zh-scan-amount"
                  className="mb-1 block text-[11px] font-medium text-white/65"
                >
                  Nominal (Rp)
                </label>
                <input
                  id="zh-scan-amount"
                  type="text"
                  inputMode="numeric"
                  value={amountDigits ? formatGroupedDigits(amountDigits) : ''}
                  onChange={(e) => setAmountDigits(e.target.value.replace(/\D/g, '').slice(0, 12))}
                  placeholder="0"
                  className="w-full rounded-xl border border-white/15 bg-white/8 px-3 py-2 text-sm font-semibold tabular-nums text-white placeholder:text-white/35 focus:border-sky-300/60 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="zh-scan-category"
                  className="mb-1 block text-[11px] font-medium text-white/65"
                >
                  Kategori
                </label>
                <select
                  id="zh-scan-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as CategoryKey)}
                  className="w-full rounded-xl border border-white/15 bg-slate-900/80 px-3 py-2 text-sm text-white focus:border-sky-300/60 focus:outline-none"
                >
                  {SCAN_CATEGORY_KEYS.map((key) => (
                    <option key={key} value={key}>
                      {CATEGORY_META[key].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {itemCount > 0 && (
              <p className="text-[11px] text-white/55">{itemCount} item terdeteksi di struk.</p>
            )}
            {rawText && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowRawText((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-200/90 hover:text-sky-100"
                >
                  {showRawText ? 'Sembunyikan teks OCR' : 'Lihat teks OCR'}
                </button>
                {showRawText && (
                  <pre className="mt-2 max-h-28 overflow-auto whitespace-pre-wrap rounded-xl border border-white/10 bg-black/20 p-2 text-[10.5px] leading-relaxed text-white/70">
                    {rawText}
                  </pre>
                )}
              </div>
            )}
          </div>
        )}

        {/* Controls */}
        {phase === 'done' ? (
          <div className="space-y-2">
            <div className="flex w-full items-center gap-2">
              <button
                type="button"
                onClick={() => cameraRef.current?.click()}
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/8 text-xs font-semibold text-white hover:bg-white/16"
              >
                <Camera className="h-3.5 w-3.5" />
                Kamera
              </button>
              <button
                type="button"
                onClick={() => galleryRef.current?.click()}
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/8 text-xs font-semibold text-white hover:bg-white/16"
              >
                <Upload className="h-3.5 w-3.5" />
                Galeri
              </button>
            </div>
            <div className="flex w-full items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setPhase('idle');
                  setPreviewUrl(null);
                  setStatus('Ambil foto struk atau pilih dari galeri.');
                  setErrorMsg(null);
                }}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/8 text-xs font-semibold text-white hover:bg-white/16"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Ulangi
              </button>
              <button
                type="button"
                disabled={!canApply}
                onClick={handleApply}
                className="inline-flex min-h-[44px] flex-[1.5] items-center justify-center gap-1.5 rounded-2xl text-xs font-bold text-slate-950 hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-40"
                style={{ backgroundColor: isLight ? 'var(--zh-accent, #7DD3FC)' : '#bfcea6' }}
              >
                <Check className="h-4 w-4" />
                Pakai ke Form
              </button>
            </div>
          </div>
        ) : isScanning ? (
          <button
            type="button"
            disabled
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/8 text-xs font-semibold text-white/60"
          >
            <span
              aria-hidden="true"
              className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/20"
              style={{ borderTopColor: frameAccent }}
            />
            Membaca struk...
          </button>
        ) : (
          <div className="flex w-full items-center gap-2">
            <button
              type="button"
              onClick={() => cameraRef.current?.click()}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/8 text-xs font-semibold text-white hover:bg-white/16"
            >
              <Camera className="h-4 w-4" />
              Ambil Foto
            </button>
            <button
              type="button"
              onClick={() => galleryRef.current?.click()}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl text-xs font-bold text-slate-950 hover:brightness-105"
              style={{ backgroundColor: isLight ? 'var(--zh-accent, #7DD3FC)' : '#bfcea6' }}
            >
              <Upload className="h-4 w-4" />
              Galeri
            </button>
          </div>
        )}

        {phase === 'error' && (
          <button
            type="button"
            onClick={handleManualFallback}
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/6 text-[11.5px] font-semibold text-white/80 hover:bg-white/12"
          >
            <Pencil className="h-3.5 w-3.5" />
            Ketik Manual di Form
          </button>
        )}

        {/* Bottom Privacy Info Box */}
        <div className="flex items-start gap-3 rounded-2xl border border-white/15 bg-white/6 p-3.5 text-[11px] leading-relaxed text-white/70">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0"
            style={{ color: isLight ? '#0369a1' : '#bfcea6' }}
          />
          <p>
            <strong className="font-semibold text-white">Tanpa unggah foto.</strong> Teks struk
            dibaca lokal dengan ML Kit di HP, lalu merchant, nominal, dan kategori masuk ke form
            untuk kamu periksa.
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
                ? `${accName(transaction.accountId)} â†’ ${accName(transaction.toAccountId ?? '')}`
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
  const isLight = useThemeMode() === 'light';
  const [direction, setDirection] = useState<DebtDirection>(
    editDebt?.direction ?? 'piutang'
  );
  const [person, setPerson] = useState(editDebt?.person ?? '');
  const [amountRaw, setAmountRaw] = useState(editDebt ? String(editDebt.amount) : '');
  const [dueDate, setDueDate] = useState(
    editDebt?.dueDate ?? toDateInputValue(new Date(Date.now() + 7 * 86_400_000))
  );
  const [note, setNote] = useState(editDebt?.note ?? '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amountRaw.replace(/[^\d]/g, ''));
    if (!person.trim()) {
      setErrorMsg('Nama orang / pihak wajib diisi.');
      return;
    }
    if (!amt) {
      setErrorMsg('Nominal total harus lebih dari Rp0.');
      return;
    }
    onSave({ person: person.trim(), direction, amount: amt, dueDate, note }, editDebt?.id);
    onClose();
  };

  return (
    <GlassSheet
      title={editDebt ? 'Edit Catatan Pinjaman' : 'Tambah Hutang / Piutang'}
      config={config}
      tier={tier}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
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
            onChange={(e) => {
              setPerson(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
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
            onChange={(e) => {
              setAmountRaw(e.target.value.replace(/[^\d]/g, ''));
              if (errorMsg) setErrorMsg(null);
            }}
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

        {errorMsg && (
          <p
            role="alert"
            className={`rounded-xl border px-3 py-2 text-[11px] font-medium ${
              isLight
                ? 'border-rose-500/40 bg-rose-50/95 text-rose-800'
                : 'border-rose-400/30 bg-rose-500/15 text-rose-200'
            }`}
          >
            {errorMsg}
          </p>
        )}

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
  const isLight = useThemeMode() === 'light';
  const remaining = Math.max(0, debt.amount - debt.paidAmount);
  const [amountRaw, setAmountRaw] = useState(String(remaining));
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? 'bca');
  const [syncCash, setSyncCash] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amountRaw.replace(/[^\d]/g, ''));
    if (!amt) {
      setErrorMsg('Nominal pembayaran harus lebih dari Rp0.');
      return;
    }
    if (amt > remaining) {
      setErrorMsg(`Nominal melebihi sisa pinjaman (${formatRupiah(remaining)}).`);
      return;
    }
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
      <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
        <div>
          <label className="mb-1 block text-xs text-white/75">Nominal pembayaran</label>
          <input
            type="text"
            inputMode="numeric"
            value={amountRaw}
            onChange={(e) => {
              setAmountRaw(e.target.value.replace(/[^\d]/g, ''));
              if (errorMsg) setErrorMsg(null);
            }}
            className="w-full rounded-2xl border border-white/20 bg-white/10 px-4 py-2.5 font-display text-lg font-bold text-white tabular-nums focus:border-sky-300 focus:outline-none"
          />
          <div className="mt-1.5 flex gap-2">
            <button
              type="button"
              onClick={() => {
                setAmountRaw(String(Math.round(remaining / 2)));
                if (errorMsg) setErrorMsg(null);
              }}
              className="rounded-lg border border-white/15 bg-white/8 px-2.5 py-1 text-[10px] text-white/80 hover:bg-white/16"
            >
              50% ({formatRupiahCompact(Math.round(remaining / 2))})
            </button>
            <button
              type="button"
              onClick={() => {
                setAmountRaw(String(remaining));
                if (errorMsg) setErrorMsg(null);
              }}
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

        {errorMsg && (
          <p
            role="alert"
            className={`rounded-xl border px-3 py-2 text-[11px] font-medium ${
              isLight
                ? 'border-rose-500/40 bg-rose-50/95 text-rose-800'
                : 'border-rose-400/30 bg-rose-500/15 text-rose-200'
            }`}
          >
            {errorMsg}
          </p>
        )}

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
  notificationRules,
  blockedOtp,
  accounts,
  config,
  tier,
  onClose,
  onRecord,
  onDismiss,
  onUpdate,
  onLoadPending,
  onAddRule,
  onUpdateRule,
  onDeleteRule,
  initialShowRules = false,
  rulesOnly,
}: {
  notifications: NotificationCandidate[];
  notificationRules: NotificationRule[];
  blockedOtp: number;
  accounts: BankAccount[];
  config: GlassConfig;
  tier: AndroidTier;
  onClose: () => void;
  onRecord: (id: string) => void;
  onDismiss: (id: string) => void;
  onUpdate: (
    id: string,
    patch: Partial<Pick<NotificationCandidate, 'title' | 'category' | 'type' | 'accountId'>>
  ) => void;
  onLoadPending?: () => Promise<void>;
  onAddRule: (rule: Omit<NotificationRule, 'id'>) => void;
  onUpdateRule: (id: string, patch: Partial<Omit<NotificationRule, 'id'>>) => void;
  onDeleteRule: (id: string) => void;
  initialShowRules?: boolean;
  rulesOnly?: boolean;
}) {
  const isLight = useThemeMode() === 'light';
  const [status, setStatus] = useState<{
    supported: boolean;
    enabled: boolean;
    captureEnabled: boolean;
  } | null>(null);
  const [checking, setChecking] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showRules, setShowRules] = useState(initialShowRules || rulesOnly || false);
  const [ruleFormOpen, setRuleFormOpen] = useState(false);
  const [ruleEditingId, setRuleEditingId] = useState<string | null>(null);
  const [ruleName, setRuleName] = useState('');
  const [ruleApp, setRuleApp] = useState('*');
  const [ruleKeyword, setRuleKeyword] = useState('');
  const [ruleTitle, setRuleTitle] = useState('');
  const [ruleCategory, setRuleCategory] = useState<CategoryKey>('lainnya');
  const [ruleType, setRuleType] = useState<NotificationRule['type']>('auto');
  const [formError, setFormError] = useState<string | null>(null);
  const rulesRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!initialShowRules) return;
    const t = window.setTimeout(() => {
      rulesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 350);
    return () => window.clearTimeout(t);
  }, [initialShowRules]);

  const categoryOptionsFor = (type: NotificationRule['type'] | 'income' | 'expense'): CategoryKey[] => {
    if (type === 'income') return ['pemasukan'];
    if (type === 'expense' || type === 'auto') {
      return ['transfer', ...BUDGET_CATEGORY_KEYS];
    }
    return BUDGET_CATEGORY_KEYS;
  };
  const ruleCategoryOptions = categoryOptionsFor(ruleType);

  const refresh = async () => {
    setChecking(true);
    try {
      const s = await getNotificationCaptureStatus();
      setStatus(s);
      if (s.captureEnabled) await onLoadPending?.();
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    void refresh();
    // Hanya saat sheet dibuka; refresh manual tersedia lewat tombol Segarkan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleToggle = async (val: boolean) => {
    const next = await setNotificationCaptureEnabled(val);
    setStatus(next);
    if (val) await onLoadPending?.();
  };

  const resetRuleForm = () => {
    setRuleEditingId(null);
    setRuleName('');
    setRuleApp('*');
    setRuleKeyword('');
    setRuleTitle('');
    setRuleCategory('lainnya');
    setRuleType('auto');
    setFormError(null);
  };

  const openNewRule = () => {
    resetRuleForm();
    setShowRules(true);
    setRuleFormOpen(true);
  };

  const startEditRule = (r: NotificationRule) => {
    setRuleEditingId(r.id);
    setRuleName(r.name);
    setRuleApp(r.app);
    setRuleKeyword(r.keyword);
    setRuleTitle(r.title);
    setRuleType(r.type);
    setRuleCategory(
      r.type === 'income'
        ? 'pemasukan'
        : r.category === 'pemasukan'
          ? 'lainnya'
          : r.category
    );
    setFormError(null);
    setShowRules(true);
    setRuleFormOpen(true);
  };

  const ruleFromCard = (n: NotificationCandidate) => {
    resetRuleForm();
    setRuleName(`${n.app} — ${n.title}`);
    setRuleApp(n.packageName || n.app);
    setRuleKeyword('');
    setRuleTitle(n.title);
    setRuleType(n.type);
    setRuleCategory(n.type === 'income' ? 'pemasukan' : n.category === 'pemasukan' ? 'lainnya' : n.category);
    setShowRules(true);
    setRuleFormOpen(true);
  };

  const handleRuleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleName.trim()) {
      setFormError('Nama template wajib diisi.');
      return;
    }
    if (!ruleApp.trim()) {
      setFormError('Aplikasi / paket wajib diisi (gunakan * untuk semua aplikasi).');
      return;
    }
    if (!ruleTitle.trim()) {
      setFormError('Judul transaksi wajib diisi.');
      return;
    }
    const payload: Omit<NotificationRule, 'id'> = {
      name: ruleName.trim(),
      app: ruleApp.trim(),
      keyword: ruleKeyword.trim(),
      title: ruleTitle.trim(),
      category:
        ruleType === 'income'
          ? 'pemasukan'
          : ruleType === 'auto' && ruleCategory === 'pemasukan'
            ? 'lainnya'
            : ruleCategory,
      type: ruleType,
    };
    if (ruleEditingId) onUpdateRule(ruleEditingId, payload);
    else onAddRule(payload);
    resetRuleForm();
    setRuleFormOpen(false);
  };

  const statusHint = !status?.supported
    ? 'Deteksi otomatis hanya tersedia di aplikasi Android.'
    : !status.captureEnabled
      ? 'Deteksi sedang nonaktif.'
      : status.enabled
        ? 'Izin aktif — menunggu notifikasi transaksi.'
        : 'Izin belum diberikan.';

  return (
    <GlassSheet
      title={rulesOnly ? 'Atur Judul & Kategori' : 'Kotak Notifikasi'}
      subtitle={
        rulesOnly
          ? 'Atur judul & kategori otomatis untuk notifikasi bank/e-wallet'
          : blockedOtp > 0
            ? `${blockedOtp} pesan OTP & promo disaring otomatis`
            : 'Deteksi transaksi otomatis untuk bank & e-wallet'
      }
      config={config}
      tier={tier}
      onClose={onClose}
    >
      <div className="space-y-4">
        {/* Android Native Control */}
        {!rulesOnly && (status?.supported ? (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="flex h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
                  <p className="text-xs font-semibold text-white">Deteksi Otomatis Notifikasi</p>
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-white/70">
                  Pantau notifikasi bank &amp; e-wallet di latar belakang secara aman dan lokal.
                </p>
                <p
                  className={`mt-1.5 text-[11.5px] font-medium ${
                    status.captureEnabled && status.enabled ? 'text-emerald-300' : 'text-amber-300'
                  }`}
                >
                  {statusHint}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={status.captureEnabled}
                aria-label="Deteksi otomatis notifikasi"
                onClick={() => void handleToggle(!status.captureEnabled)}
                className={`relative h-8 w-14 shrink-0 rounded-full border transition-all shadow-inner ${
                  status.captureEnabled
                    ? 'border-emerald-400/60 bg-emerald-500/85'
                    : 'border-white/20 bg-white/12'
                }`}
              >
                <span
                  className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow-md transition-transform ${
                    status.captureEnabled ? 'translate-x-[26px]' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            {status.captureEnabled && !status.enabled && (
              <div className="mt-3 space-y-2.5 border-t border-white/10 pt-3">
                <p className="text-[11px] leading-relaxed text-amber-200/90">
                  Izin sistem diperlukan agar ZhKas bisa membaca notifikasi. Pilih &ldquo;ZhKas
                  Notification Capture&rdquo; di halaman berikutnya, lalu kembali ke sini.
                </p>
                <button
                  type="button"
                  onClick={() => void openNotificationListenerSettings()}
                  className="inline-flex min-h-[40px] w-full items-center justify-center rounded-xl bg-amber-400/20 px-3 text-[11px] font-semibold text-amber-100 transition hover:bg-amber-400/30"
                >
                  Buka Pengaturan Izin
                </button>
              </div>
            )}

            <div className="mt-3 flex items-center gap-2 border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={() => void refresh()}
                disabled={checking}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/18 bg-white/8 px-3 text-[11px] font-semibold text-white/85 transition hover:bg-white/16 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
                Segarkan
              </button>
              {status.enabled && (
                <button
                  type="button"
                  onClick={() => void openNotificationListenerSettings()}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-white/18 bg-white/8 px-3 text-[11px] font-semibold text-white/85 transition hover:bg-white/16"
                >
                  Pengaturan Izin
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-white/10 bg-white/5 px-3.5 py-3 text-[11px] text-white/70">
            Deteksi otomatis notifikasi hanya tersedia di aplikasi Android.
          </div>
        ))}

        {!rulesOnly && (
          <>
            <div className="flex items-center gap-2 rounded-2xl border border-emerald-400/25 bg-emerald-500/12 px-3 py-2 text-[11px] text-emerald-100">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>Hanya notifikasi transaksi yang ditampilkan di sini.</span>
            </div>

            {notifications.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/20 px-4 py-6 text-center">
                <p className="text-xs font-semibold text-white">Belum ada notifikasi transaksi</p>
                <p className="mt-1 text-[11px] leading-relaxed text-white/65">
                  {status?.supported && status.captureEnabled && status.enabled
                    ? 'Lakukan transfer atau pembayaran, lalu tekan Segarkan.'
                    : 'Notifikasi transaksi yang masuk akan muncul di sini.'}
                </p>
              </div>
            ) : (
              notifications.map((n) => {
            const editing = editingId === n.id;
            return (
              <div
                key={n.id}
                className="space-y-2.5 rounded-2xl border border-white/15 bg-white/8 p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white"
                      style={{ backgroundColor: n.color }}
                    >
                      {n.letter}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-white">
                        {n.app} · {n.title}
                      </p>
                      <p className="text-[11px] text-white/60">
                        {n.time} · {CATEGORY_META[n.category]?.label ?? n.category}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingId(editing ? null : n.id)}
                    aria-label={`Atur ${n.title}`}
                    aria-expanded={editing}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/8 text-white/75 transition hover:bg-white/18"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                </div>
                <p className="text-xs leading-relaxed text-white/80">{n.text}</p>

                {editing && (
                  <div className="space-y-2.5 rounded-xl border border-white/12 bg-white/5 p-3">
                    <label className="block text-[11px] font-medium text-white/70">
                      Judul transaksi
                      <input
                        type="text"
                        value={n.title}
                        onChange={(e) => onUpdate(n.id, { title: e.target.value })}
                        className="mt-1 min-h-[40px] w-full rounded-lg border border-white/18 bg-white/10 px-2.5 text-xs text-white placeholder-white/45 focus:border-white/50 focus:outline-none"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block text-[11px] font-medium text-white/70">
                        Tipe
                        <select
                          value={n.type}
                          onChange={(e) => {
                            const nextType = e.target.value as 'income' | 'expense';
                            onUpdate(n.id, {
                              type: nextType,
                              category:
                                nextType === 'income'
                                  ? 'pemasukan'
                                  : n.category === 'pemasukan'
                                    ? 'lainnya'
                                    : n.category,
                            });
                          }}
                          className="mt-1 min-h-[40px] w-full rounded-lg border border-white/18 bg-slate-900/90 px-2 text-xs text-white focus:outline-none"
                        >
                          <option value="expense">Pengeluaran</option>
                          <option value="income">Pemasukan</option>
                        </select>
                      </label>
                      <label className="block text-[11px] font-medium text-white/70">
                        Kategori
                        <select
                          value={n.category}
                          onChange={(e) =>
                            onUpdate(n.id, { category: e.target.value as CategoryKey })
                          }
                          className="mt-1 min-h-[40px] w-full rounded-lg border border-white/18 bg-slate-900/90 px-2 text-xs text-white focus:outline-none"
                        >
                          {categoryOptionsFor(n.type).map((k) => (
                            <option key={k} value={k}>
                              {CATEGORY_META[k].label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    {accounts.length > 0 && (
                      <label className="block text-[11px] font-medium text-white/70">
                        Akun
                        <select
                          value={n.accountId}
                          onChange={(e) => onUpdate(n.id, { accountId: e.target.value })}
                          className="mt-1 min-h-[40px] w-full rounded-lg border border-white/18 bg-slate-900/90 px-2 text-xs text-white focus:outline-none"
                        >
                          <option value="">Belum dipilih</option>
                          {accounts.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.bank}
                            </option>
                          ))}
                          {n.accountId && !accounts.some((a) => a.id === n.accountId) && (
                            <option value={n.accountId}>Akun tersimpan</option>
                          )}
                        </select>
                      </label>
                    )}
                    <button
                      type="button"
                      onClick={() => ruleFromCard(n)}
                      className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/18 bg-white/8 px-3 text-[11px] font-semibold text-white/85 transition hover:bg-white/16"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Buat aturan judul &amp; kategori otomatis
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onRecord(n.id)}
                    className="min-h-[44px] flex-1 rounded-xl px-3 text-xs font-semibold text-slate-950 transition hover:brightness-110"
                    style={{ backgroundColor: 'var(--zh-accent, #7DD3FC)' }}
                  >
                    Catat {n.type === 'income' ? '+' : '−'}
                    {formatRupiah(n.amount)}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDismiss(n.id)}
                    className="min-h-[44px] rounded-xl border border-white/15 bg-white/8 px-4 text-xs font-medium text-white/75 hover:bg-white/18"
                  >
                    Abaikan
                  </button>
                </div>
              </div>
            );
          })
            )}
          </>
        )}

        {/* Aturan judul & kategori otomatis */}
        <div ref={rulesRef} className="rounded-2xl border border-white/10 bg-white/5">
          <button
            type="button"
            onClick={() => setShowRules((v) => !v)}
            aria-expanded={showRules}
            className="flex w-full items-center justify-between gap-2 px-3.5 py-3 text-left"
          >
            <span>
              <span className="block text-xs font-semibold text-white">
                Atur Judul &amp; Kategori Otomatis
              </span>
              <span className="mt-0.5 block text-[11px] text-white/60">
                {notificationRules.length} aturan aktif · isi judul &amp; kategori notifikasi
              </span>
            </span>
            {showRules ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-white/70" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-white/70" />
            )}
          </button>

          {showRules && (
            <div className="space-y-3 border-t border-white/10 px-3.5 pb-3.5 pt-3">
              {notificationRules.length === 0 ? (
                <p className="text-[11.5px] leading-relaxed text-white/65">
                  Belum ada aturan. Tambahkan aturan agar judul dan kategori notifikasi terisi
                  otomatis.
                </p>
              ) : (
                <div className="divide-y divide-white/10">
                  {notificationRules.map((r) => (
                    <div key={r.id} className="flex items-start justify-between gap-2 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-white">{r.name}</p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-white/65">
                          {appLabelForPackage(r.app)} · {CATEGORY_META[r.category]?.label ?? r.category}{' '}
                          ·{' '}
                          {r.type === 'auto'
                            ? 'tipe otomatis'
                            : r.type === 'income'
                              ? 'pemasukan'
                              : 'pengeluaran'}
                        </p>
                        <p className="mt-0.5 break-words text-[11px] leading-relaxed text-white/60">
                          Judul: {r.title}
                          {r.keyword.trim() ? ` · Kata kunci: ${r.keyword}` : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEditRule(r)}
                          aria-label={`Ubah aturan ${r.name}`}
                          className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-white/6 text-white/70 transition hover:bg-white/14 hover:text-white"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteRule(r.id)}
                          aria-label={`Hapus aturan ${r.name}`}
                          className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-white/6 text-white/70 transition hover:bg-rose-500/20 hover:text-rose-200"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {!ruleFormOpen ? (
                <button
                  type="button"
                  onClick={openNewRule}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/18 bg-white/8 text-xs font-semibold text-white/85 transition hover:bg-white/16"
                >
                  <Plus className="h-4 w-4" />
                  Tambah Aturan Judul &amp; Kategori
                </button>
              ) : (
                <form
                  onSubmit={handleRuleSubmit}
                  noValidate
                  className="space-y-2 rounded-xl border border-white/12 bg-white/5 p-2.5"
                >
                  <p className="text-[11px] font-semibold text-white">
                    {ruleEditingId ? 'Ubah Aturan' : 'Aturan Baru'}
                  </p>
                  <label className="block text-[11px] font-medium text-white/70">
                    Nama aturan
                    <input
                      type="text"
                      placeholder="Misal: Pembayaran QRIS"
                      value={ruleName}
                      onChange={(e) => {
                        setRuleName(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-white/18 bg-white/10 px-2.5 text-xs text-white placeholder-white/45 focus:border-white/50 focus:outline-none"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block text-[11px] font-medium text-white/70">
                      Aplikasi / paket
                      <input
                        type="text"
                        placeholder="com.bca atau *"
                        value={ruleApp}
                        onChange={(e) => {
                          setRuleApp(e.target.value);
                          if (formError) setFormError(null);
                        }}
                        className="mt-1 min-h-[40px] w-full rounded-lg border border-white/18 bg-white/10 px-2.5 text-xs text-white placeholder-white/45 focus:border-white/50 focus:outline-none"
                      />
                    </label>
                    <label className="block text-[11px] font-medium text-white/70">
                      Kata kunci (opsional)
                      <input
                        type="text"
                        placeholder="pisahkan dengan |"
                        value={ruleKeyword}
                        onChange={(e) => setRuleKeyword(e.target.value)}
                        className="mt-1 min-h-[40px] w-full rounded-lg border border-white/18 bg-white/10 px-2.5 text-xs text-white placeholder-white/45 focus:border-white/50 focus:outline-none"
                      />
                    </label>
                  </div>
                  <label className="block text-[11px] font-medium text-white/70">
                    Judul transaksi
                    <input
                      type="text"
                      placeholder="Pakai {app} / {title}"
                      value={ruleTitle}
                      onChange={(e) => {
                        setRuleTitle(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-white/18 bg-white/10 px-2.5 text-xs text-white placeholder-white/45 focus:border-white/50 focus:outline-none"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block text-[11px] font-medium text-white/70">
                      Tipe
                      <select
                        value={ruleType}
                        onChange={(e) => {
                          const nextType = e.target.value as NotificationRule['type'];
                          setRuleType(nextType);
                          if (nextType === 'income') setRuleCategory('pemasukan');
                          else if (ruleCategory === 'pemasukan') setRuleCategory('lainnya');
                        }}
                        className="mt-1 min-h-[40px] w-full rounded-lg border border-white/18 bg-slate-900/90 px-2 text-xs text-white focus:outline-none"
                      >
                        <option value="auto">Tipe otomatis</option>
                        <option value="expense">Pengeluaran</option>
                        <option value="income">Pemasukan</option>
                      </select>
                    </label>
                    <label className="block text-[11px] font-medium text-white/70">
                      Kategori
                      <select
                        value={ruleCategory}
                        onChange={(e) => setRuleCategory(e.target.value as CategoryKey)}
                        className="mt-1 min-h-[40px] w-full rounded-lg border border-white/18 bg-slate-900/90 px-2 text-xs text-white focus:outline-none"
                      >
                        {ruleCategoryOptions.map((k) => (
                          <option key={k} value={k}>
                            {CATEGORY_META[k].label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  {formError && (
                    <p
                      role="alert"
                      className={`rounded-lg border px-2.5 py-2 text-[11px] font-medium ${
                        isLight
                          ? 'border-rose-500/40 bg-rose-50/95 text-rose-800'
                          : 'border-rose-400/30 bg-rose-500/15 text-rose-200'
                      }`}
                    >
                      {formError}
                    </p>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="min-h-[44px] flex-1 rounded-xl px-3 text-xs font-semibold text-slate-950 transition hover:brightness-110"
                      style={{ backgroundColor: 'var(--zh-accent, #7DD3FC)' }}
                    >
                      {ruleEditingId ? 'Perbarui Aturan' : 'Simpan Aturan'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        resetRuleForm();
                        setRuleFormOpen(false);
                      }}
                      className="min-h-[44px] rounded-xl border border-white/18 bg-white/8 px-4 text-xs font-medium text-white/75 hover:bg-white/16"
                    >
                      Batal
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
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
  const isLight = useThemeMode() === 'light';
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [day, setDay] = useState('1');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount.replace(/[^\d]/g, ''));
    const dayNum = Number(day);
    if (!name.trim()) {
      setErrorMsg('Nama layanan wajib diisi.');
      return;
    }
    if (!num) {
      setErrorMsg('Nominal harus lebih dari Rp0.');
      return;
    }
    if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 31) {
      setErrorMsg('Tanggal jatuh tempo harus antara 1 dan 31.');
      return;
    }
    setErrorMsg(null);
    onAdd({
      name: name.trim(),
      amount: num,
      dayOfMonth: dayNum,
      accountId: accounts[0]?.id ?? 'bca',
      active: true,
    });
    setName('');
    setAmount('');
    setDay('1');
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

        <form onSubmit={handleAdd} noValidate className="space-y-2 border-t border-white/15 pt-3">
          <div className="grid grid-cols-12 gap-2">
            <input
              type="text"
              placeholder="Nama layanan"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              className="col-span-5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs text-white placeholder-white/45 focus:outline-none"
            />
            <input
              type="text"
              inputMode="numeric"
              placeholder="Nominal"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value.replace(/[^\d]/g, ''));
                if (errorMsg) setErrorMsg(null);
              }}
              className="col-span-4 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs text-white tabular-nums placeholder-white/45 focus:outline-none"
            />
            <input
              type="number"
              min={1}
              max={31}
              aria-label="Tanggal jatuh tempo (1–31)"
              value={day}
              onChange={(e) => {
                setDay(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              className="col-span-3 rounded-xl border border-white/20 bg-white/10 px-2 py-2 text-center text-xs text-white tabular-nums focus:outline-none"
            />
          </div>
          {errorMsg && (
            <p
              role="alert"
              className={`rounded-xl border px-3 py-2 text-[11px] font-medium ${
                isLight
                  ? 'border-rose-500/40 bg-rose-50/95 text-rose-800'
                  : 'border-rose-400/30 bg-rose-500/15 text-rose-200'
              }`}
            >
              {errorMsg}
            </p>
          )}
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

/* ================= TEMPLATE CATAT CEPAT SHEET ================= */
export function TemplatesSheet({
  templates,
  accounts,
  config,
  tier,
  onClose,
  onAdd,
  onUpdate,
  onDelete,
}: {
  templates: PosTemplate[];
  accounts: BankAccount[];
  config: GlassConfig;
  tier: AndroidTier;
  onClose: () => void;
  onAdd: (t: Omit<PosTemplate, 'id'>) => void;
  onUpdate: (id: string, patch: Partial<Omit<PosTemplate, 'id'>>) => void;
  onDelete: (id: string) => void;
}) {
  const isLight = useThemeMode() === 'light';
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [type, setType] = useState<TransactionType>('expense');
  const [category, setCategory] = useState<CategoryKey>('makan');
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setTitle('');
    setType('expense');
    setCategory('makan');
    setAmount('');
    setAccountId(accounts[0]?.id ?? '');
    setErrorMsg(null);
  };

  const startEdit = (t: PosTemplate) => {
    setEditingId(t.id);
    setName(t.name);
    setTitle(t.title || t.name);
    setType(t.type);
    setCategory(categoryForType(t.type, t.category));
    setAmount(t.amount > 0 ? String(t.amount) : '');
    setAccountId(
      t.accountId && accounts.some((a) => a.id === t.accountId)
        ? t.accountId
        : accounts[0]?.id ?? ''
    );
    setErrorMsg(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = name.trim();
    if (!finalName) {
      setErrorMsg('Nama template wajib diisi.');
      return;
    }
    const num = Number(amount.replace(/[^\d]/g, '')) || 0;
    setErrorMsg(null);
    const payload: Omit<PosTemplate, 'id'> = {
      name: finalName,
      title: title.trim() || finalName,
      type,
      category: categoryForType(type, category),
      amount: num,
      accountId: accounts.some((a) => a.id === accountId)
        ? accountId
        : accounts[0]?.id ?? '',
    };
    if (editingId) onUpdate(editingId, payload);
    else onAdd(payload);
    resetForm();
  };

  return (
    <GlassSheet
      title="Template Catat Cepat"
      subtitle="Simpan judul, jenis, kategori, nominal, dan akun untuk semua menu catat"
      config={config}
      tier={tier}
      onClose={onClose}
    >
      <div className="space-y-4">
        {templates.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/20 px-4 py-6 text-center">
            <p className="text-sm font-semibold text-white">Belum ada template</p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-white/65">
              Buat template di bawah, atau simpan langsung dari isian menu Catat, Catat Suara,
              dan Scan Struk.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/10">
            {templates.map((t) => {
              const acc = accounts.find((a) => a.id === t.accountId);
              return (
                <div key={t.id} className="flex items-start justify-between gap-2 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">
                      {t.title || t.name}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-white/65">
                      {t.name !== (t.title || t.name) ? `${t.name} · ` : ''}
                      {templateTypeLabel(t.type)} · {CATEGORY_META[t.category]?.label ?? t.category}
                    </p>
                    <p className="mt-0.5 text-[11px] text-white/55 tabular-nums">
                      {t.amount > 0 ? formatRupiah(t.amount) : 'Nominal diisi manual'}
                      {acc ? ` · ${acc.bank}` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Ubah template ${t.name}`}
                      onClick={() => startEdit(t)}
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/8 text-white/75 transition hover:bg-white/18"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Hapus template ${t.name}`}
                      onClick={() => {
                        onDelete(t.id);
                        if (editingId === t.id) resetForm();
                      }}
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/8 text-white/75 transition hover:bg-rose-500/20 hover:text-rose-200"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-3 rounded-2xl border border-white/15 bg-white/5 p-3.5"
        >
          <p className="text-xs font-semibold text-white">
            {editingId ? 'Ubah Template' : 'Template Baru'}
          </p>

          <label className="block text-[11px] font-medium text-white/70">
            Nama template
            <input
              type="text"
              placeholder="Misal: Kopi pagi"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              className="mt-1 min-h-[40px] w-full rounded-xl border border-white/20 bg-white/10 px-3 text-xs text-white placeholder-white/45 focus:border-white/50 focus:outline-none"
            />
          </label>

          <label className="block text-[11px] font-medium text-white/70">
            Judul transaksi
            <input
              type="text"
              placeholder="Kosongkan = pakai nama template"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-xl border border-white/20 bg-white/10 px-3 text-xs text-white placeholder-white/45 focus:border-white/50 focus:outline-none"
            />
          </label>

          <div>
            <p className="mb-1 text-[11px] font-medium text-white/70">Jenis transaksi</p>
            <div className="grid grid-cols-3 gap-1 rounded-full border border-white/15 bg-white/8 p-1">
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
                    aria-pressed={active}
                    onClick={() => setType(opt.id)}
                    className={`min-h-[36px] rounded-full text-xs font-semibold transition-colors ${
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
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="block text-[11px] font-medium text-white/70">
              Kategori
              {type === 'expense' ? (
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as CategoryKey)}
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-white/20 bg-slate-900/90 px-2.5 text-xs text-white focus:border-white/50 focus:outline-none"
                >
                  {BUDGET_CATEGORY_KEYS.map((k) => (
                    <option key={k} value={k}>
                      {CATEGORY_META[k].label}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="mt-1 flex min-h-[40px] items-center rounded-xl border border-white/15 bg-white/5 px-2.5 text-xs text-white/75">
                  {CATEGORY_META[categoryForType(type, category)].label}
                </span>
              )}
            </label>
            <label className="block text-[11px] font-medium text-white/70">
              Nominal (opsional)
              <input
                type="text"
                inputMode="numeric"
                placeholder="Kosong = isi manual"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value.replace(/[^\d]/g, ''));
                  if (errorMsg) setErrorMsg(null);
                }}
                className="mt-1 min-h-[40px] w-full rounded-xl border border-white/20 bg-white/10 px-3 text-xs text-white tabular-nums placeholder-white/45 focus:border-white/50 focus:outline-none"
              />
            </label>
          </div>

          <label className="block text-[11px] font-medium text-white/70">
            Akun
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-xl border border-white/20 bg-slate-900/90 px-2.5 text-xs text-white focus:border-white/50 focus:outline-none"
            >
              {accounts.length === 0 && <option value="">Belum ada akun</option>}
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.bank} — {acc.kind}
                </option>
              ))}
            </select>
          </label>

          {errorMsg && (
            <p
              role="alert"
              className={`rounded-xl border px-3 py-2 text-[11px] font-medium ${
                isLight
                  ? 'border-rose-500/40 bg-rose-50/95 text-rose-800'
                  : 'border-rose-400/30 bg-rose-500/15 text-rose-200'
              }`}
            >
              {errorMsg}
            </p>
          )}

          <div className="flex gap-2">
            <button
              type="submit"
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold text-slate-950 transition hover:brightness-110"
              style={{ backgroundColor: 'var(--zh-accent, #7DD3FC)' }}
            >
              {editingId ? (
                <>
                  <Check className="h-4 w-4" />
                  Perbarui Template
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  Tambah Template
                </>
              )}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/18 bg-white/8 px-3 text-xs font-medium text-white/80 transition hover:bg-white/16"
              >
                Batal
              </button>
            )}
          </div>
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
  const [amountRaw, setAmountRaw] = useState('');
  const [network, setNetwork] = useState('QRIS');
  const [theme, setTheme] = useState<NewAccountPayload['theme']>('ocean');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bank.trim()) return;
    onSave({
      bank,
      kind,
      cardType,
      initialBalance: amountRaw ? Number(amountRaw.replace(/[^\d]/g, '')) : 0,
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
            value={amountRaw}
            onChange={(e) => setAmountRaw(e.target.value.replace(/[^\d]/g, ''))}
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
  cloud,
  lastSyncLabel,
  backupState,
  config,
  tier,
  onClose,
  onUpdateCloud,
  onRestoreData,
  onNotify,
}: {
  cloud: CloudSettings;
  lastSyncLabel: string;
  backupState: BackupState;
  config: GlassConfig;
  tier: AndroidTier;
  onClose: () => void;
  onUpdateCloud: (patch: Partial<CloudSettings>) => void;
  onRestoreData: (payload: unknown) => { ok: boolean; transactions: number };
  onNotify: (message: string) => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [backups, setBackups] = useState<DriveBackupFile[]>([]);
  const [listLoaded, setListLoaded] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState<DriveBackupFile | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const signedIn = isCloudSignedIn(cloud);
  const autoSync = cloud.syncMode === 'auto';

  const refreshList = async (tokenOverride?: string) => {
    const token = tokenOverride || (await ensureAccessToken(cloud));
    const files = await listBackups(token);
    setBackups(files);
    setListLoaded(true);
    return files;
  };

  useEffect(() => {
    let cancelled = false;
    if (signedIn && hasActiveSession()) {
      void (async () => {
        try {
          const token = await ensureAccessToken(cloud);
          const files = await listBackups(token);
          if (!cancelled) {
            setBackups(files);
            setListLoaded(true);
          }
        } catch {
          // Sesi web hanya di memori; daftar bisa dimuat ulang lewat tombol.
        }
      })();
    }
    return () => {
      cancelled = true;
    };
    // Hanya sekali saat sheet dibuka.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSignIn = async () => {
    setErrorMsg(null);
    setBusy('signin');
    try {
      const session = await signInWithGoogle({ legacyClientId: cloud.clientId });
      onUpdateCloud({
        email: session.user.email,
        name: session.user.name,
        photoUrl: session.user.photoUrl,
      });
      onNotify(
        session.user.email
          ? `Masuk sebagai ${session.user.email}`
          : 'Berhasil masuk dengan Google'
      );
      try {
        const files = await refreshList(session.token);
        const latest = files[0];
        if (latest) {
          const latestTime = latest.modifiedTime ?? '';
          if (shouldOfferRestore(latestTime, cloud)) {
            setConfirmRestore(latest);
          }
        }
      } catch {
        setListLoaded(false);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal masuk dengan Google. Coba lagi.'
      );
    } finally {
      setBusy(null);
    }
  };

  const handleReloadList = async () => {
    setErrorMsg(null);
    setBusy('list');
    try {
      await refreshList();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat daftar cadangan.'
      );
    } finally {
      setBusy(null);
    }
  };

  const handleBackup = async () => {
    setErrorMsg(null);
    setBusy('upload');
    try {
      const token = await ensureAccessToken(cloud);
      const uploaded = await uploadCurrentBackup(token, backupState);
      const nowIso = new Date().toISOString();
      onUpdateCloud({ lastSyncAt: nowIso });
      onNotify(`Cadangan tersimpan di Google Drive (${uploaded.name || 'backup'}).`);
      try {
        const files = await listBackups(token);
        setBackups(files);
        setListLoaded(true);
      } catch {
        setBackups((prev) => [
          { ...uploaded, modifiedTime: uploaded.modifiedTime || nowIso },
          ...prev,
        ]);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Cadangan gagal diunggah.');
    } finally {
      setBusy(null);
    }
  };

  const handleRestore = async (file: DriveBackupFile) => {
    setErrorMsg(null);
    setBusy(`restore:${file.id}`);
    try {
      const token = await ensureAccessToken(cloud);
      const content = await downloadBackup(token, file.id);
      let payload: unknown;
      try {
        payload = JSON.parse(content);
      } catch {
        throw new Error('File cadangan tidak dapat dibaca (format JSON tidak valid).');
      }
      const result = onRestoreData(payload);
      if (!result.ok) {
        throw new Error('Isi cadangan tidak dikenali sebagai data ZhKas.');
      }
      const latestTime =
        file.modifiedTime || backups[0]?.modifiedTime || new Date().toISOString();
      onUpdateCloud({ lastSyncAt: latestTime });
      setConfirmRestore(null);
      onNotify(`Data dipulihkan: ${result.transactions} transaksi.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memulihkan data.');
    } finally {
      setBusy(null);
    }
  };

  const handleDelete = async (file: DriveBackupFile) => {
    setErrorMsg(null);
    setBusy(`delete:${file.id}`);
    try {
      const token = await ensureAccessToken(cloud);
      await deleteBackup(token, file.id);
      setBackups((prev) => prev.filter((item) => item.id !== file.id));
      setConfirmDelete(null);
      onNotify('Cadangan di Google Drive dihapus.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus cadangan.');
    } finally {
      setBusy(null);
    }
  };

  const handleSignOut = async () => {
    setErrorMsg(null);
    setBusy('signout');
    try {
      await signOutGoogle();
    } finally {
      onUpdateCloud({ email: '', name: '', photoUrl: '', syncMode: 'manual' });
      setBackups([]);
      setListLoaded(false);
      setConfirmRestore(null);
      setConfirmDelete(null);
      setBusy(null);
      onNotify('Sudah keluar dari Google. Data lokal tetap tersimpan.');
    }
  };

  const latest = backups[0];

  return (
    <GlassSheet
      title="Cadangan Google Drive"
      subtitle="Masuk dengan Google untuk mencadangkan & memulihkan data"
      config={config}
      tier={tier}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-2xl border border-white/15 bg-white/8 p-3.5">
          {cloud.photoUrl ? (
            <img
              src={cloud.photoUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="h-10 w-10 shrink-0 rounded-full border border-white/20 object-cover"
            />
          ) : (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10">
              <Cloud className="h-5 w-5 text-sky-200" />
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-white">
              {signedIn ? cloud.name || 'Akun Google' : 'Belum terhubung'}
            </p>
            <p className="truncate text-[11px] text-white/70">
              {signedIn ? cloud.email : 'Masuk untuk menyimpan cadangan di Google Drive'}
            </p>
            <p className="text-[10px] text-white/55">
              Terakhir sinkron: {lastSyncLabel}
            </p>
          </div>
        </div>

        {errorMsg && (
          <p
            role="alert"
            className="rounded-xl border border-rose-400/30 bg-rose-500/15 px-3 py-2 text-[11px] leading-relaxed text-rose-200"
          >
            {errorMsg}
          </p>
        )}

        {!signedIn ? (
          <>
            <div className="rounded-2xl border border-white/12 bg-white/5 p-3.5 text-[11px] leading-relaxed text-white/70">
              ZhKas tidak menyimpan kata sandi Google. Izin hanya untuk folder khusus aplikasi
              di Google Drive (appDataFolder), dan token akses tidak ditulis ke perangkat.
              Data lain di Drive Anda tidak dapat diakses.
            </div>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleSignIn()}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold text-slate-950 transition hover:brightness-110 disabled:opacity-60"
              style={{ backgroundColor: 'var(--zh-accent, #7DD3FC)' }}
            >
              {busy === 'signin' ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <LogIn className="h-4 w-4" />
              )}
              {busy === 'signin' ? 'Membuka Google...' : 'Masuk dengan Google'}
            </button>
          </>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleBackup()}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-bold text-slate-950 transition hover:brightness-105 disabled:opacity-60"
                style={{ backgroundColor: 'var(--zh-accent, #7DD3FC)' }}
              >
                {busy === 'upload' ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                {busy === 'upload' ? 'Mengunggah...' : 'Cadangkan Sekarang'}
              </button>
              <button
                type="button"
                disabled={busy !== null || (listLoaded && !latest)}
                onClick={() => {
                  if (latest) setConfirmRestore(latest);
                  else void handleReloadList();
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-white/20 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/18 disabled:opacity-50"
              >
                {busy === 'list' ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                {listLoaded && !latest
                  ? 'Belum ada cadangan'
                  : listLoaded
                    ? 'Pulihkan Terbaru'
                    : 'Muat Daftar'}
              </button>
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-white/12 bg-white/5 px-3.5 py-3 text-xs text-white/85">
              <span>
                Cadangkan otomatis
                <span className="mt-0.5 block text-[10px] leading-relaxed text-white/55">
                  Unggah perubahan ke Google Drive beberapa detik setelah transaksi atau dompet berubah.
                </span>
              </span>
              <input
                type="checkbox"
                checked={autoSync}
                onChange={(e) =>
                  onUpdateCloud({ syncMode: e.target.checked ? 'auto' : 'manual' })
                }
                className="h-4 w-4 shrink-0 rounded accent-sky-300"
              />
            </label>

            {confirmRestore && (
              <div className="rounded-2xl border border-amber-300/30 bg-amber-400/10 p-3.5 text-[11px] leading-relaxed text-amber-100">
                <p className="font-semibold">Pulihkan data dari cadangan?</p>
                <p className="mt-1 text-amber-100/85">
                  {confirmRestore.name} · {formatCloudDate(confirmRestore.modifiedTime)}. Data
                  lokal saat ini akan diganti dengan isi cadangan ini.
                </p>
                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void handleRestore(confirmRestore)}
                    className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-200 px-3 text-[11px] font-bold text-slate-950 disabled:opacity-60"
                  >
                    {busy === `restore:${confirmRestore.id}` && (
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    )}
                    Ya, pulihkan
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRestore(null)}
                    className="inline-flex min-h-[36px] flex-1 items-center justify-center rounded-xl border border-white/20 bg-white/10 px-3 text-[11px] font-semibold text-white hover:bg-white/20"
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}

            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-semibold text-white">Riwayat cadangan</p>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void handleReloadList()}
                  className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/8 px-2.5 py-1 text-[10px] font-semibold text-white/80 hover:bg-white/16 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${busy === 'list' ? 'animate-spin' : ''}`}
                  />
                  Muat ulang
                </button>
              </div>

              {!listLoaded ? (
                <p className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-[11px] text-white/65">
                  Tekan &ldquo;Muat Daftar&rdquo; untuk melihat cadangan yang tersimpan di Google Drive.
                </p>
              ) : backups.length === 0 ? (
                <p className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-[11px] text-white/65">
                  Belum ada cadangan di Google Drive. Tekan &ldquo;Cadangkan Sekarang&rdquo; untuk membuat cadangan pertama.
                </p>
              ) : (
                <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1 no-scrollbar">
                  {backups.map((file) => (
                    <div
                      key={file.id}
                      className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[11px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-white">{file.name}</p>
                          <p className="text-[10px] text-white/60">
                            {formatCloudDate(file.modifiedTime)} · {formatCloudSize(file.size)}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            disabled={busy !== null}
                            onClick={() => setConfirmRestore(file)}
                            className="rounded-lg border border-white/15 bg-white/10 px-2 py-1 text-[10px] font-semibold text-white hover:bg-white/20 disabled:opacity-50"
                          >
                            Pulihkan
                          </button>
                          <button
                            type="button"
                            disabled={busy !== null}
                            aria-label={`Hapus cadangan ${file.name}`}
                            onClick={() => setConfirmDelete(file.id)}
                            className="rounded-lg border border-rose-300/25 bg-rose-500/10 p-1 text-rose-200 hover:bg-rose-500/20 disabled:opacity-50"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                      {confirmDelete === file.id && (
                        <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-rose-300/25 bg-rose-500/10 px-2.5 py-1.5 text-[10px] text-rose-100">
                          <span>Hapus cadangan ini dari Drive?</span>
                          <span className="flex gap-1.5">
                            <button
                              type="button"
                              disabled={busy !== null}
                              onClick={() => void handleDelete(file)}
                              className="rounded-md bg-rose-200 px-2 py-0.5 font-bold text-slate-950 disabled:opacity-60"
                            >
                              Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(null)}
                              className="rounded-md border border-white/20 px-2 py-0.5 font-semibold text-white"
                            >
                              Batal
                            </button>
                          </span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleSignOut()}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-2xl border border-white/18 bg-white/6 text-xs font-semibold text-white/85 hover:bg-white/14 disabled:opacity-60"
            >
              <LogOut className="h-3.5 w-3.5" />
              Keluar dari Google
            </button>
          </>
        )}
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
      subtitle=".xlsx, .xls, dan .csv — diproses di perangkat ini"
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
              Format ZhKas (Tanggal, Judul, Tipe, Kategori, Nominal) atau rekap kas lama
              (Tanggal, Judul, Kategori, Pemasukan, Pengeluaran, Keterangan)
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
  const isLight = useThemeMode() === 'light';
  const [confirmingReset, setConfirmingReset] = useState(false);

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
          onClick={() => setConfirmingReset(true)}
          aria-expanded={confirmingReset}
          className="flex w-full items-center gap-3 rounded-2xl border border-rose-400/30 bg-rose-500/15 p-3.5 text-left text-xs hover:bg-rose-500/25"
        >
          <RotateCcw className="h-4 w-4 text-rose-200" />
          <div>
            <p className="font-semibold text-rose-100">Hapus Semua Data</p>
            <p className="text-[11px] text-rose-200/75">
              Kembalikan semua data &amp; pengaturan ke kondisi awal
            </p>
          </div>
        </button>

        {confirmingReset && (
          <div
            role="alertdialog"
            aria-label="Konfirmasi hapus semua data"
            className={`rounded-2xl border p-3.5 text-xs ${
              isLight
                ? 'border-rose-500/40 bg-rose-50/95'
                : 'border-rose-400/35 bg-rose-500/12'
            }`}
          >
            <p className={`font-semibold ${isLight ? 'text-rose-900' : 'text-rose-100'}`}>
              Hapus semua data ZhKas?
            </p>
            <p
              className={`mt-1 text-[11px] leading-relaxed ${
                isLight ? 'text-rose-800' : 'text-rose-100/80'
              }`}
            >
              Rekening, transaksi, budget, pinjaman, langganan, pintasan, profil, dan
              setelan privasi akan dikembalikan ke kondisi awal (tema tampilan tetap).
              Ekspor backup terlebih dahulu bila data masih dibutuhkan. Tindakan ini
              tidak dapat dibatalkan.
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmingReset(false)}
                className={`inline-flex min-h-[40px] flex-1 items-center justify-center rounded-xl border px-3 text-xs font-semibold ${
                  isLight
                    ? 'border-slate-900/15 bg-slate-900/5 text-slate-800 hover:bg-slate-900/10'
                    : 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmingReset(false);
                  onResetAllData();
                  onClose();
                }}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center rounded-xl px-3 text-xs font-bold hover:brightness-110"
                style={{ backgroundColor: '#e11d48', color: '#ffffff' }}
              >
                Ya, Hapus Semua
              </button>
            </div>
          </div>
        )}
      </div>
    </GlassSheet>
  );
}

