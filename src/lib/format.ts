const rupiahFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 1,
});

/** Rp1.000.000 — compact app-native Rupiah format */
export function formatRupiah(value: number): string {
  return rupiahFormatter.format(Math.round(value)).replace(/\s/g, '');
}

/** Splits prefix ("Rp" or "−Rp") from numeric body for wallet cards */
export function formatRupiahParts(value: number): {
  negative: boolean;
  prefix: string;
  body: string;
} {
  const formatted = formatRupiah(value);
  const negative = formatted.startsWith('-');
  return {
    negative,
    prefix: negative ? '−Rp' : 'Rp',
    body: formatted.replace(/^-?Rp/, ''),
  };
}

/** Rp1,2 jt / Rp850 rb for charts and tight spaces */
export function formatRupiahCompact(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '−' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}Rp${numberFormatter.format(abs / 1_000_000_000)} M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp${numberFormatter.format(abs / 1_000_000)} jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp${Math.round(abs / 1_000)} rb`;
  }
  return formatRupiah(value);
}

export function formatTime(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  return new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
    .format(d)
    .replace(':', '.');
}

export function formatHeaderDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatMonthYear(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatGroupDate(isoOrDate: string | Date): string {
  const today = new Date();
  const target = typeof isoOrDate === 'string' ? new Date(isoOrDate) : new Date(isoOrDate);
  today.setHours(0, 0, 0, 0);
  const targetDay = new Date(target);
  targetDay.setHours(0, 0, 0, 0);
  const diff = Math.round((today.getTime() - targetDay.getTime()) / 86_400_000);
  if (diff === 0) return 'Hari ini';
  if (diff === 1) return 'Kemarin';
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(target);
}

export function formatShortDate(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
  }).format(d);
}

export function toDateInputValue(isoOrDate: string | Date = new Date()): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function sameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** Formats raw digit string as Indonesian grouped digits (e.g. "47300" -> "47.300") */
export function formatGroupedDigits(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return '';
  return Number(digits).toLocaleString('id-ID');
}

/** Formats YYYY-MM-DD into a human Indonesian date label (e.g. "Sel, 23 Des") */
export function formatFriendlyDateKey(key: string): string {
  const d = new Date(`${key}T00:00:00`);
  if (Number.isNaN(d.getTime())) return key;
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
    .format(d)
    .replace('.', '');
}

export interface ParsedQuickEntry {
  type: 'expense' | 'income' | 'transfer';
  name: string;
  amount: number;
  category: 'makan' | 'transport' | 'belanja' | 'tagihan' | 'hiburan' | 'kesehatan' | 'hutang' | 'lainnya' | 'pemasukan' | 'transfer';
  accountId?: string;
  toAccountId?: string;
}

/**
 * Parses short everyday Indonesian text into a structured transaction.
 * Examples:
 * - "kopi 25rb" -> expense Makan Rp25.000
 * - "makan siang 45.000" -> expense Makan Rp45.000
 * - "bensin 100k" -> expense Transport Rp100.000
 * - "gaji 5jt" -> income Pemasukan Rp5.000.000
 * - "transfer blu 200rb" -> transfer ke blu Rp200.000
 */
export function parseQuickEntry(
  raw: string,
  accounts: { id: string; bank: string }[] = []
): ParsedQuickEntry | null {
  const text = raw.trim();
  if (!text) return null;

  const amtMatch = text.match(/(\d+(?:[.,]\d{1,3})*)\s*(jt|juta|rb|ribu|k)?\b/i);
  if (!amtMatch) return null;

  const numStr = amtMatch[1];
  const unit = (amtMatch[2] || '').toLowerCase();
  let multiplier = 1;
  if (unit === 'jt' || unit === 'juta') multiplier = 1_000_000;
  else if (unit === 'rb' || unit === 'ribu' || unit === 'k') multiplier = 1_000;

  let value = 0;
  if (multiplier > 1) {
    value = parseFloat(numStr.replace(',', '.'));
  } else {
    value = Number(numStr.replace(/[.,]/g, ''));
  }
  const amount = Math.round(value * multiplier);
  if (!Number.isFinite(amount) || amount <= 0) return null;

  const cleanedName = text
    .replace(amtMatch[0], '')
    .replace(/\s+/g, ' ')
    .replace(/^[-–•:\s]+|[-–•:\s]+$/g, '')
    .trim();

  const lower = text.toLowerCase();

  let type: ParsedQuickEntry['type'] = 'expense';
  let accountId: string | undefined = accounts[0]?.id;
  let toAccountId: string | undefined;

  if (/\b(transfer|tf|kirim|top\s?up|isi saldo)\b/.test(lower)) {
    type = 'transfer';
    const matched = accounts.find(
      (a) =>
        lower.includes(a.bank.toLowerCase()) ||
        (a.id.length > 2 && lower.includes(a.id.toLowerCase()))
    );
    if (matched) {
      toAccountId = matched.id;
      // Sumber transfer harus dompet lain agar form tidak ditolak karena
      // rekening asal dan tujuan sama.
      accountId = accounts.find((a) => a.id !== matched.id)?.id ?? matched.id;
    } else {
      accountId = accounts[0]?.id;
      toAccountId = accounts.find((a) => a.id !== accountId)?.id;
    }
  } else if (/\b(gaji|bonus|income|masuk|pemasukan|terima|honor|thr|freelance|refund|cashback)\b/.test(lower)) {
    type = 'income';
  }

  let category: ParsedQuickEntry['category'] = 'lainnya';
  if (type === 'income') category = 'pemasukan';
  else if (type === 'transfer') category = 'transfer';
  else if (/kopi|coffee|makan|nasi|warteg|bakso|mie|ayam|sarapan|siang|malam|minum|jajan|snack|teh|susu|roti|indomaret|alfamart/.test(lower)) {
    category = 'makan';
  } else if (/bensin|pertalite|pertamax|ojol|gojek|grab|maxim|kereta|mrt|lrt|krl|tj|transjakarta|parkir|tol|taxi|taksi|transport|bus/.test(lower)) {
    category = 'transport';
  } else if (/belanja|baju|sepatu|shopee|tokped|tokopedia|lazada|tiktok|skincare|mall|supermarket/.test(lower)) {
    category = 'belanja';
  } else if (/listrik|pln|air|pdam|wifi|internet|indihome|pulsa|kuota|paket data|bpjs|sewa|kos|kontrakan|cicilan|tagihan/.test(lower)) {
    category = 'tagihan';
  } else if (/nonton|bioskop|netflix|spotify|game|gim|karaoke|liburan|wisata|hiburan|hotel/.test(lower)) {
    category = 'hiburan';
  } else if (/obat|dokter|apotek|rs|rumah sakit|vitamin|klinik|sehat|lab|gigi/.test(lower)) {
    category = 'kesehatan';
  } else if (/hutang|utang|bayar utang|pinjaman|cicil/.test(lower)) {
    category = 'hutang';
  }

  const labelFallback =
    type === 'transfer' ? 'Transfer antar rekening' : type === 'income' ? 'Pemasukan' : 'Pengeluaran';
  const finalName = cleanedName
    ? cleanedName.charAt(0).toUpperCase() + cleanedName.slice(1)
    : labelFallback;

  return { type, name: finalName, amount, category, accountId, toAccountId };
}
