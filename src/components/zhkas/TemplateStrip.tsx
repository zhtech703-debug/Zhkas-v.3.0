import React, { useEffect, useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  BankAccount,
  CATEGORY_META,
  CategoryKey,
  PosTemplate,
  TransactionType,
} from '../../data/zhkasData';
import { formatRupiah } from '../../lib/format';
import { categoryForType, templateTypeLabel } from '../../lib/templateUtils';
import { useThemeMode } from '../../lib/themeContext';

export interface TemplateDraft {
  name: string;
  title: string;
  type: TransactionType;
  category: CategoryKey;
  amount: number;
  accountId: string;
}

interface TemplateStripProps {
  templates: PosTemplate[];
  accounts: BankAccount[];
  activeId: string | null;
  draft: TemplateDraft;
  onPick: (tpl: PosTemplate | null) => void;
  onAdd: (tpl: Omit<PosTemplate, 'id'>) => void;
  onUpdate: (id: string, patch: Partial<Omit<PosTemplate, 'id'>>) => void;
  onDelete: (id: string) => void;
}

/**
 * Baris template yang dipakai bersama di menu Catat Transaksi, Catat Suara,
 * dan Scan Struk: pilih template, simpan isian saat ini, perbarui, atau hapus.
 */
export function TemplateStrip({
  templates,
  accounts,
  activeId,
  draft,
  onPick,
  onAdd,
  onUpdate,
  onDelete,
}: TemplateStripProps) {
  const isLight = useThemeMode() === 'light';
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const active = templates.find((t) => t.id === activeId) ?? null;

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 1800);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const openSave = () => {
    setSaveName((draft.name || draft.title || '').trim());
    setSaveOpen(true);
    setFeedback(null);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const finalName =
      saveName.trim() ||
      draft.name.trim() ||
      draft.title.trim() ||
      CATEGORY_META[categoryForType(draft.type, draft.category)].label;
    const validAccount = accounts.some((a) => a.id === draft.accountId)
      ? draft.accountId
      : accounts[0]?.id ?? '';
    onAdd({
      name: finalName,
      title: draft.title.trim() || finalName,
      type: draft.type,
      category: categoryForType(draft.type, draft.category),
      amount: draft.amount > 0 ? Math.round(draft.amount) : 0,
      accountId: validAccount,
    });
    setSaveOpen(false);
    setSaveName('');
    setFeedback(`Template "${finalName}" disimpan`);
  };

  const handleUpdate = () => {
    if (!active) return;
    const validAccount = accounts.some((a) => a.id === draft.accountId)
      ? draft.accountId
      : active.accountId;
    onUpdate(active.id, {
      name: active.name,
      title: draft.title.trim() || draft.name.trim() || active.title || active.name,
      type: draft.type,
      category: categoryForType(draft.type, draft.category),
      amount: draft.amount > 0 ? Math.round(draft.amount) : 0,
      accountId: validAccount,
    });
    setFeedback('Template diperbarui');
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-medium text-white/70">
          Template cepat
          {templates.length > 0 ? ` · ${templates.length}` : ''}
        </p>
        {!saveOpen && (
          <button
            type="button"
            onClick={openSave}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-white/18 bg-white/8 px-3 text-[11px] font-semibold text-white/85 transition hover:bg-white/16"
          >
            <Plus className="h-3.5 w-3.5" />
            Simpan isian sebagai template
          </button>
        )}
      </div>

      {templates.length > 0 && (
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {templates.map((tpl) => {
            const selected = tpl.id === activeId;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  onPick(selected ? null : tpl);
                  setFeedback(null);
                }}
                aria-pressed={selected}
                className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[11px] font-medium transition ${
                  selected
                    ? 'border-transparent text-slate-950'
                    : 'border-white/15 bg-white/8 text-white/85 hover:bg-white/18'
                }`}
                style={
                  selected
                    ? { backgroundColor: isLight ? 'var(--zh-accent, #7DD3FC)' : '#bfcea6' }
                    : undefined
                }
              >
                <span>{tpl.title || tpl.name}</span>
                <span className={selected ? 'text-slate-800/80' : 'text-white/55'}>
                  · {tpl.amount > 0 ? formatRupiah(tpl.amount) : 'manual'}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {active && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/12 bg-white/5 px-2.5 py-2">
          <p className="min-w-0 text-[10.5px] leading-snug text-white/65">
            {templateTypeLabel(active.type)} · {CATEGORY_META[active.category]?.label ?? active.category}
            {active.amount > 0 ? ` · ${formatRupiah(active.amount)}` : ' · nominal manual'}
          </p>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleUpdate}
              aria-label={`Perbarui template ${active.name} dari isian`}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/15 bg-white/8 px-2.5 text-[10.5px] font-semibold text-white/85 transition hover:bg-white/16"
            >
              <Pencil className="h-3 w-3" />
              Perbarui dari isian
            </button>
            <button
              type="button"
              onClick={() => {
                onDelete(active.id);
                onPick(null);
              }}
              aria-label={`Hapus template ${active.name}`}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/15 bg-white/8 px-2.5 text-[10.5px] font-semibold text-rose-200 transition hover:bg-rose-500/20"
            >
              <Trash2 className="h-3 w-3" />
              Hapus
            </button>
          </div>
        </div>
      )}

      {saveOpen && (
        <form
          onSubmit={handleSave}
          className="space-y-2 rounded-xl border border-white/12 bg-white/5 p-2.5"
        >
          <label className="block text-[11px] font-medium text-white/70">
            Nama template
            <input
              type="text"
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              placeholder="Misal: Belanja bulanan"
              autoFocus
              className="mt-1 min-h-[40px] w-full rounded-lg border border-white/18 bg-white/10 px-2.5 text-xs text-white placeholder-white/45 focus:border-white/50 focus:outline-none"
            />
          </label>
          <p className="text-[10.5px] leading-relaxed text-white/60">
            Menyimpan: {templateTypeLabel(draft.type)} ·{' '}
            {CATEGORY_META[categoryForType(draft.type, draft.category)].label}
            {draft.amount > 0 ? ` · ${formatRupiah(draft.amount)}` : ' · nominal diisi manual'}
            {draft.title.trim() ? ` · judul "${draft.title.trim()}"` : ''}
          </p>
          <div className="flex gap-2">
            <button
              type="submit"
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold text-slate-950 transition hover:brightness-110"
              style={{ backgroundColor: 'var(--zh-accent, #7DD3FC)' }}
            >
              <Check className="h-3.5 w-3.5" />
              Simpan Template
            </button>
            <button
              type="button"
              onClick={() => setSaveOpen(false)}
              className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-white/18 bg-white/8 px-3 text-xs font-medium text-white/75 transition hover:bg-white/16"
            >
              <X className="h-3.5 w-3.5" />
              Batal
            </button>
          </div>
        </form>
      )}

      {feedback && (
        <p
          role="status"
          className={`rounded-lg border px-2.5 py-1.5 text-[10.5px] font-medium ${
            isLight
              ? 'border-emerald-500/35 bg-emerald-50/95 text-emerald-800'
              : 'border-emerald-400/30 bg-emerald-500/15 text-emerald-100'
          }`}
        >
          {feedback}
        </p>
      )}
    </div>
  );
}
