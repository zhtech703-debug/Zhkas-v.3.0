import * as XLSX from 'xlsx';
import {
  BankAccount,
  BUDGET_CATEGORY_KEYS,
  CategoryKey,
  TransactionItem,
  TransactionType,
} from '../data/zhkasData';
import { NewTransactionPayload } from './zhkasStore';

export interface ParsedImportResult {
  items: NewTransactionPayload[];
  skippedRows: number;
  detectedColumns: string[];
  sheetName: string;
}

const HEADER_ALIASES = {
  date: ['tanggal', 'tgl', 'date', 'waktu', 'time', 'hari'],
  name: ['judul', 'nama', 'name', 'merchant', 'keterangan', 'deskripsi', 'description', 'item', 'title', 'uraian'],
  type: ['tipe', 'type', 'jenis', 'arus', 'arah', 'dr/cr', 'debit/kredit'],
  category: ['kategori', 'category', 'pos', 'label', 'group'],
  account: ['rekening', 'akun', 'account', 'sumber', 'sumber dana', 'wallet', 'dompet', 'bank'],
  toAccount: ['rekening tujuan', 'tujuan', 'to', 'ke akun', 'ke rekening', 'toaccountid', 'to_account'],
  amount: ['nominal', 'amount', 'jumlah', 'total', 'harga', 'nilai', 'rupiah', 'rp'],
  note: ['catatan', 'note', 'notes', 'memo', 'detail', 'remark'],
};

function normalizeKey(raw: string): string {
  return raw.toLowerCase().trim().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
}

function findColumn(headers: string[], aliases: string[]): string | null {
  for (const h of headers) {
    const norm = normalizeKey(h);
    if (aliases.includes(norm)) return h;
  }
  for (const h of headers) {
    const norm = normalizeKey(h);
    if (aliases.some((a) => norm.includes(a))) return h;
  }
  return null;
}

function parseAmount(value: unknown): { value: number; negative: boolean } {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return { value: Math.abs(Math.round(value)), negative: value < 0 };
  }
  if (typeof value !== 'string') return { value: 0, negative: false };
  const trimmed = value.trim();
  if (!trimmed) return { value: 0, negative: false };
  const negative = trimmed.startsWith('-') || trimmed.startsWith('−') || /^\(.*\)$/.test(trimmed);

  // Strip currency prefix & spaces
  let cleaned = trimmed.replace(/[rpRP$\s()−]/g, '').replace(/^-/, '');

  // Handle Indonesian vs US decimal/thousand separators cleanly
  if (cleaned.includes('.') && cleaned.includes(',')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      // 1.250.000,50 -> 1250000.50
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      // 1,250,000.50 -> 1250000.50
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (cleaned.includes('.') && !cleaned.includes(',')) {
    const parts = cleaned.split('.');
    if (parts.length > 2 || (parts[1] && parts[1].length === 3)) {
      cleaned = cleaned.replace(/\./g, '');
    }
  } else if (cleaned.includes(',') && !cleaned.includes('.')) {
    const parts = cleaned.split(',');
    if (parts.length > 2 || (parts[1] && parts[1].length === 3)) {
      cleaned = cleaned.replace(/,/g, '');
    } else {
      cleaned = cleaned.replace(',', '.');
    }
  }

  const num = Number(cleaned.replace(/[^\d.]/g, ''));
  return {
    value: Number.isFinite(num) ? Math.abs(Math.round(num)) : 0,
    negative,
  };
}

function parseExcelDate(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }
  if (typeof value === 'number' && Number.isFinite(value) && value > 20000 && value < 80000) {
    // Excel serial date (epoch 1899-12-30)
    const utcMs = Math.round((value - 25569) * 86_400_000);
    const d = new Date(utcMs);
    if (!Number.isNaN(d.getTime())) {
      d.setHours(9, 0, 0, 0);
      return d.toISOString();
    }
  }
  if (typeof value === 'string') {
    const s = value.trim();
    // DD/MM/YYYY or DD-MM-YYYY
    const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
    if (dmy) {
      const day = Number(dmy[1]);
      const month = Number(dmy[2]) - 1;
      let year = Number(dmy[3]);
      if (year < 100) year += 2000;
      const d = new Date(year, month, day, 9, 0, 0);
      if (!Number.isNaN(d.getTime())) return d.toISOString();
    }
    const parsed = new Date(s);
    if (!Number.isNaN(parsed.getTime())) {
      parsed.setHours(9, 0, 0, 0);
      return parsed.toISOString();
    }
  }
  return new Date().toISOString();
}

function inferType(rawType: unknown, negativeAmount: boolean, rawCategory: unknown): TransactionType {
  const t = String(rawType ?? '').toLowerCase().trim();
  const c = String(rawCategory ?? '').toLowerCase().trim();
  if (t.includes('transfer') || t.includes('pindah') || c.includes('transfer')) return 'transfer';
  if (
    t.includes('income') ||
    t.includes('masuk') ||
    t.includes('kredit') ||
    t.includes('credit') ||
    t === 'cr' ||
    t === '+' ||
    c.includes('pemasukan') ||
    c.includes('gaji') ||
    c.includes('salary')
  ) {
    return 'income';
  }
  if (
    t.includes('expense') ||
    t.includes('keluar') ||
    t.includes('debit') ||
    t === 'db' ||
    t === '-' ||
    negativeAmount
  ) {
    return 'expense';
  }
  return 'expense';
}

function inferCategory(rawCat: unknown, name: string, type: TransactionType): CategoryKey {
  if (type === 'income') return 'pemasukan';
  if (type === 'transfer') return 'transfer';
  const s = `${String(rawCat ?? '')} ${name}`.toLowerCase();
  if (BUDGET_CATEGORY_KEYS.includes(s.trim() as (typeof BUDGET_CATEGORY_KEYS)[number])) {
    return s.trim() as CategoryKey;
  }
  if (/makan|minum|kopi|food|cafe|resto|warung|indomaret|alfamart|bakso|nasi/.test(s)) return 'makan';
  if (/transport|bensin|gojek|grab|mrt|parkir|tol|kereta|servis|motor|mobil/.test(s)) return 'transport';
  if (/tagihan|listrik|pln|internet|indihome|air|pdam|pulsa|cicilan|bpjs|sewa|kos/.test(s)) return 'tagihan';
  if (/belanja|shop|shopee|tokopedia|baju|mall|kebutuhan/.test(s)) return 'belanja';
  if (/hiburan|netflix|spotify|game|bioskop|liburan|wisata/.test(s)) return 'hiburan';
  if (/sehat|apotek|dokter|obat|rs|vitamin|klinik/.test(s)) return 'kesehatan';
  if (/hutang|piutang|pinjam|loan/.test(s)) return 'hutang';
  return 'lainnya';
}

function matchAccountId(rawAcc: unknown, accounts: BankAccount[], fallbackId: string): string {
  const s = String(rawAcc ?? '').toLowerCase().trim();
  if (!s) return fallbackId;
  if (s === 'later' || s.includes('nanti')) return 'later';
  const exact = accounts.find(
    (a) => a.id.toLowerCase() === s || a.bank.toLowerCase() === s
  );
  if (exact) return exact.id;
  const partial = accounts.find(
    (a) => s.includes(a.bank.toLowerCase()) || a.bank.toLowerCase().includes(s)
  );
  return partial?.id ?? fallbackId;
}

export async function parseSpreadsheetFile(
  file: File,
  accounts: BankAccount[]
): Promise<ParsedImportResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('File Excel tidak memiliki sheet yang dapat dibaca.');
  }
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  if (rows.length === 0) {
    throw new Error(
      'Sheet pertama kosong atau file tidak dapat dibaca — pastikan file Excel/CSV valid, baris header, dan data terisi.'
    );
  }

  const headers = Object.keys(rows[0]);
  const colDate = findColumn(headers, HEADER_ALIASES.date);
  const colName = findColumn(headers, HEADER_ALIASES.name);
  const colType = findColumn(headers, HEADER_ALIASES.type);
  const colCategory = findColumn(headers, HEADER_ALIASES.category);
  const colAccount = findColumn(headers, HEADER_ALIASES.account);
  const colToAccount = findColumn(headers, HEADER_ALIASES.toAccount);
  const colAmount = findColumn(headers, HEADER_ALIASES.amount);
  const colNote = findColumn(headers, HEADER_ALIASES.note);

  if (!colAmount) {
    throw new Error(
      'Kolom nominal tidak ditemukan. Gunakan header seperti "Nominal", "Jumlah", atau "Amount".'
    );
  }

  const defaultAccId = accounts[0]?.id ?? 'bca';
  const altAccId = accounts[1]?.id ?? defaultAccId;
  const items: NewTransactionPayload[] = [];
  let skippedRows = 0;

  for (const row of rows) {
    const parsedAmt = parseAmount(row[colAmount]);
    const rawName = colName ? String(row[colName] ?? '').trim() : '';
    if (!parsedAmt.value) {
      skippedRows += 1;
      continue;
    }

    const type = inferType(
      colType ? row[colType] : '',
      parsedAmt.negative,
      colCategory ? row[colCategory] : ''
    );
    const category = inferCategory(
      colCategory ? row[colCategory] : '',
      rawName,
      type
    );
    const accountId = matchAccountId(colAccount ? row[colAccount] : '', accounts, defaultAccId);
    const toAccountId =
      type === 'transfer'
        ? matchAccountId(colToAccount ? row[colToAccount] : '', accounts, altAccId)
        : undefined;
    const note = colNote ? String(row[colNote] ?? '').trim() : '';
    const name =
      rawName ||
      (type === 'income'
        ? 'Pemasukan Impor'
        : type === 'transfer'
          ? 'Transfer Impor'
          : `Transaksi ${category}`);

    items.push({
      name,
      type,
      category,
      amount: parsedAmt.value,
      accountId,
      toAccountId: type === 'transfer' && toAccountId !== accountId ? toAccountId : undefined,
      date: parseExcelDate(colDate ? row[colDate] : undefined),
      note: note || undefined,
    });
  }

  const detectedColumns = [
    colDate && 'Tanggal',
    colName && 'Judul',
    colType && 'Tipe',
    colCategory && 'Kategori',
    colAccount && 'Rekening',
    colAmount && 'Nominal',
    colNote && 'Catatan',
  ].filter(Boolean) as string[];

  return { items, skippedRows, detectedColumns, sheetName };
}

export function downloadExcelTemplate(): void {
  const sampleRows = [
    {
      Tanggal: new Date().toISOString().slice(0, 10),
      Judul: 'Kopi Susu',
      Tipe: 'expense',
      Kategori: 'makan',
      Rekening: 'blu',
      RekeningTujuan: '',
      Nominal: 25000,
      Catatan: 'Contoh pengeluaran',
    },
    {
      Tanggal: new Date().toISOString().slice(0, 10),
      Judul: 'Gaji Bulan Ini',
      Tipe: 'income',
      Kategori: 'pemasukan',
      Rekening: 'BCA',
      RekeningTujuan: '',
      Nominal: 8400000,
      Catatan: 'Contoh pemasukan',
    },
    {
      Tanggal: new Date().toISOString().slice(0, 10),
      Judul: 'Isi saldo blu',
      Tipe: 'transfer',
      Kategori: 'transfer',
      Rekening: 'BCA',
      RekeningTujuan: 'blu',
      Nominal: 500000,
      Catatan: 'Contoh transfer netral',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  ws['!cols'] = [
    { wch: 12 },
    { wch: 22 },
    { wch: 10 },
    { wch: 12 },
    { wch: 12 },
    { wch: 15 },
    { wch: 12 },
    { wch: 24 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Transaksi');
  XLSX.writeFile(wb, 'template-impor-zhkas.xlsx');
}

export function exportExcelTransactions(transactions: TransactionItem[]): void {
  const rows = transactions.map((t) => ({
    ID: t.id,
    Tanggal: t.date.slice(0, 10),
    Judul: t.name,
    Tipe: t.type,
    Kategori: t.category,
    Rekening: t.accountId,
    RekeningTujuan: t.toAccountId ?? '',
    Nominal: t.amount,
    Catatan: t.note ?? '',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'ZhKas');
  XLSX.writeFile(wb, `zhkas-transaksi-${new Date().toISOString().slice(0, 10)}.xlsx`);
}
