import {
  BUDGET_CATEGORY_KEYS,
  CategoryKey,
  PosTemplate,
  TransactionType,
} from '../data/zhkasData';

const EXPENSE_CATEGORIES = new Set<CategoryKey>(BUDGET_CATEGORY_KEYS);

/** Kategori yang sah untuk tiap jenis transaksi. */
export function categoryForType(type: TransactionType, category: CategoryKey): CategoryKey {
  if (type === 'income') return 'pemasukan';
  if (type === 'transfer') return 'transfer';
  return EXPENSE_CATEGORIES.has(category) ? category : 'lainnya';
}

export function templateTypeLabel(type: TransactionType): string {
  if (type === 'income') return 'Pemasukan';
  if (type === 'transfer') return 'Transfer';
  return 'Pengeluaran';
}

/**
 * Normalisasi template lama (sebelum ada judul/jenis) agar tetap kompatibel
 * dengan data tersimpan dan backup Google Drive.
 */
export function normalizePosTemplate(raw: unknown, fallbackId?: string): PosTemplate | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const name = typeof r.name === 'string' ? r.name.trim() : '';
  const title = typeof r.title === 'string' ? r.title.trim() : '';
  const rawCategory =
    typeof r.category === 'string' ? (r.category as CategoryKey) : ('lainnya' as CategoryKey);
  const rawType = r.type;
  const type: TransactionType =
    rawType === 'income' || rawType === 'expense' || rawType === 'transfer'
      ? rawType
      : rawCategory === 'pemasukan'
        ? 'income'
        : rawCategory === 'transfer'
          ? 'transfer'
          : 'expense';
  const finalName = name || title || 'Template';
  const finalTitle = title || finalName;
  const amountNumber = typeof r.amount === 'number' ? r.amount : Number(r.amount);
  const amount =
    Number.isFinite(amountNumber) && amountNumber > 0 ? Math.round(amountNumber) : 0;
  const accountId = typeof r.accountId === 'string' ? r.accountId : '';
  return {
    id:
      typeof r.id === 'string' && r.id.trim()
        ? r.id
        : fallbackId || `tpl-${Date.now().toString(36)}`,
    name: finalName,
    title: finalTitle,
    type,
    category: categoryForType(type, rawCategory),
    amount,
    accountId,
  };
}

export function normalizePosTemplates(raw: unknown): PosTemplate[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: PosTemplate[] = [];
  raw.forEach((item, index) => {
    const normalized = normalizePosTemplate(item, `tpl-lama-${index}`);
    if (!normalized || seen.has(normalized.id)) return;
    seen.add(normalized.id);
    result.push(normalized);
  });
  return result;
}
