import {
  BankAccount,
  CategoryKey,
  NotificationCandidate,
  NotificationRule,
} from '../data/zhkasData';
import { PendingNotificationItem } from './notificationCapture';

interface FinanceAppMeta {
  match: string[];
  label: string;
  color: string;
  letter: string;
  bankKeywords?: string[];
}

/**
 * Registry sumber notifikasi keuangan.
 * Daftar paket mengikuti NotificationSourceRegistry (aol-mobile) ditambah
 * paket yang terverifikasi di perangkat ZhKas.
 */
const FINANCE_APPS: FinanceAppMeta[] = [
  {
    match: ['com.bca.mybca.omni.android', 'com.bca.mybca', 'com.bca.digital', 'com.bca'],
    label: 'BCA',
    color: '#0060AF',
    letter: 'B',
    bankKeywords: ['bca', 'bank central asia'],
  },
  {
    match: ['com.bcadigital.blu'],
    label: 'blu',
    color: '#0072CE',
    letter: 'b',
    bankKeywords: ['blu', 'bca digital'],
  },
  {
    match: [
      'id.bmri.livin',
      'com.bankmandiri.livin',
      'id.bankmandiri.mandiri',
      'com.bankmandiri.mandirionline',
      'com.bankmandiri',
    ],
    label: "Livin'",
    color: '#003D79',
    letter: 'L',
    bankKeywords: ['mandiri', 'livin'],
  },
  {
    match: [
      'id.co.bri.brimo',
      'com.bri.brimo',
      'com.bri.mobile',
      'id.co.bri',
      'com.bri',
    ],
    label: 'BRImo',
    color: '#00529C',
    letter: 'B',
    bankKeywords: ['bri', 'brimo', 'bank rakyat'],
  },
  {
    match: ['id.bni.wondr', 'src.com.bni', 'id.co.bni.mobile', 'com.bni.mobile', 'com.bni'],
    label: 'BNI',
    color: '#005A9C',
    letter: 'B',
    bankKeywords: ['bni', 'wondr'],
  },
  {
    match: [
      'co.id.bankbsi.superapp',
      'co.id.bankbsi.byond',
      'co.id.bankbsi',
      'id.co.bsi.mobile',
      'com.bsm.activity2',
    ],
    label: 'BSI',
    color: '#00A39D',
    letter: 'B',
    bankKeywords: ['bsi', 'bank syariah', 'syariah'],
  },
  {
    match: ['id.co.cimbniaga.mobile', 'id.co.cimbniaga'],
    label: 'CIMB Niaga',
    color: '#EC1C24',
    letter: 'C',
    bankKeywords: ['cimb', 'octo', 'cimb niaga'],
  },
  {
    match: [
      'id.co.permatabank.mobile',
      'net.myinfosys.permatamobilex',
      'com.permatamobile.permataone',
      'com.permatabank.permataone',
      'com.permatabank',
    ],
    label: 'Permata',
    color: '#00A651',
    letter: 'P',
    bankKeywords: ['permata'],
  },
  {
    match: ['com.jago.digitalbanking', 'com.jago'],
    label: 'Jago',
    color: '#F5A623',
    letter: 'J',
    bankKeywords: ['jago'],
  },
  {
    match: ['id.co.bankbkemobile.digitalbank', 'id.co.seabank', 'com.seabank.id', 'com.seabank'],
    label: 'SeaBank',
    color: '#FF6A00',
    letter: 'S',
    bankKeywords: ['seabank', 'sea bank'],
  },
  {
    match: ['com.krom.android'],
    label: 'Krom',
    color: '#4F46E5',
    letter: 'K',
    bankKeywords: ['krom'],
  },
  {
    match: ['id.co.btpn.jenius', 'com.btpn.digital', 'com.btpn.dc', 'com.btpn'],
    label: 'Jenius',
    color: '#E11D48',
    letter: 'J',
    bankKeywords: ['jenius', 'btpn', 'smbc'],
  },
  {
    match: ['com.bnc.finance'],
    label: 'Neo Bank',
    color: '#0EA5A4',
    letter: 'N',
    bankKeywords: ['neo bank', 'neobank', 'neo commerce', 'bnc'],
  },
  {
    match: ['com.allo.bank', 'id.co.allobank.android'],
    label: 'Allo Bank',
    color: '#FF6B00',
    letter: 'A',
    bankKeywords: ['allo'],
  },
  {
    match: ['com.gojek.gopay', 'com.gojek.gopaymerchant', 'com.gojek.app', 'com.gojek'],
    label: 'GoPay',
    color: '#00AED6',
    letter: 'G',
    bankKeywords: ['gopay', 'gojek', 'go pay'],
  },
  {
    match: ['id.co.ovo.app', 'ovo.id'],
    label: 'OVO',
    color: '#4C3494',
    letter: 'O',
    bankKeywords: ['ovo'],
  },
  {
    match: ['id.dana'],
    label: 'DANA',
    color: '#118EEA',
    letter: 'D',
    bankKeywords: ['dana'],
  },
  {
    match: ['com.shopeepay.id'],
    label: 'ShopeePay',
    color: '#EE4D2D',
    letter: 'S',
    bankKeywords: ['shopeepay', 'shopee pay', 'airpay'],
  },
  {
    match: ['com.shopee.id', 'com.shopee'],
    label: 'Shopee',
    color: '#EE4D2D',
    letter: 'S',
    bankKeywords: ['shopee'],
  },
  {
    match: ['com.tokopedia.tkpd', 'com.tokopedia'],
    label: 'Tokopedia',
    color: '#03AC0E',
    letter: 'T',
    bankKeywords: ['tokopedia', 'tokped'],
  },
  {
    match: ['com.telkom.mwallet', 'com.linkaja.app'],
    label: 'LinkAja',
    color: '#E82529',
    letter: 'L',
    bankKeywords: ['linkaja', 'link aja'],
  },
  {
    match: ['id.co.astrapay', 'com.astrapay'],
    label: 'AstraPay',
    color: '#1D4ED8',
    letter: 'A',
    bankKeywords: ['astrapay', 'astra pay'],
  },
  {
    match: ['id.flip'],
    label: 'Flip',
    color: '#F97316',
    letter: 'F',
    bankKeywords: ['flip', 'fliptech'],
  },
  {
    match: ['com.telkomsel.telkomselcm', 'com.telkomsel'],
    label: 'Telkomsel',
    color: '#E4002B',
    letter: 'T',
    bankKeywords: ['telkomsel'],
  },
  {
    match: ['com.xlaxiata', 'com.xl'],
    label: 'XL',
    color: '#0072CE',
    letter: 'X',
    bankKeywords: ['xl'],
  },
  {
    match: ['com.indosatooredoo', 'com.ioh'],
    label: 'Indosat',
    color: '#E30613',
    letter: 'I',
    bankKeywords: ['indosat', 'im3'],
  },
];

/** Aplikasi non-keuangan yang notifikasinya tidak perlu diproses sebagai transaksi. */
const NON_FINANCE_PACKAGES = new Set([
  'com.whatsapp',
  'com.whatsapp.w4b',
  'org.telegram.messenger',
  'com.facebook.orca',
  'com.facebook.katana',
  'com.instagram.android',
  'com.zhiliaoapp.musically',
  'com.ss.android.ugc.trill',
  'com.google.android.youtube',
  'com.google.android.gm',
  'com.google.android.apps.messaging',
  'com.android.mms',
  'com.google.android.dialer',
  'com.google.android.apps.maps',
  'com.google.android.googlequicksearchbox',
  'com.twitter.android',
  'com.snapchat.android',
  'com.spotify.music',
  'com.netflix.mediaclient',
  'com.google.android.apps.photos',
  'com.android.chrome',
  'com.microsoft.office.outlook',
  'com.linkedin.android',
]);

const DEFAULT_APP_META: FinanceAppMeta = {
  match: [],
  label: 'Notifikasi',
  color: '#3B82F6',
  letter: 'N',
};

function matchesPackage(pkg: string, pattern: string): boolean {
  const p = pkg.toLowerCase();
  const m = pattern.toLowerCase();
  return p === m || p.startsWith(`${m}.`);
}

export function resolveAppMeta(pkg: string): FinanceAppMeta {
  const raw = (pkg || '').trim();
  const found = FINANCE_APPS.find((app) => app.match.some((m) => matchesPackage(raw, m)));
  if (found) return found;
  const last = raw.split('.').filter(Boolean).pop() || raw;
  const label = last
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
  if (!label) return DEFAULT_APP_META;
  return {
    match: [],
    label,
    color: DEFAULT_APP_META.color,
    letter: label.charAt(0).toUpperCase(),
  };
}

export function appLabelForPackage(app: string): string {
  const v = (app || '').trim();
  if (!v || v === '*') return 'Semua aplikasi';
  if (!v.includes('.')) return v;
  return resolveAppMeta(v).label;
}

function isKnownFinancePackage(pkg: string): boolean {
  return FINANCE_APPS.some((app) => app.match.some((m) => matchesPackage(pkg, m)));
}

export function parseNotificationAmount(text: string): number {
  const source = (text || '').replace(/\u00a0/g, ' ');
  let best = 0;
  const re = /(?:(rp\.?|idr)\s*)?(\d[\d.,]*)\s*(rb|ribu|k|jt|juta|m)\b/gi;
  const reDigits = /(?:(rp\.?|idr)\s*)(\d[\d.,]*)/gi;
  const candidates: { value: number; index: number }[] = [];

  const collect = (prefix: string | undefined, token: string, unit: string | undefined, index: number) => {
    if (!prefix && !unit) return;
    let value = parseIdNumber(token);
    const u = (unit || '').toLowerCase();
    if (u === 'rb' || u === 'ribu' || u === 'k') value *= 1_000;
    else if (u === 'jt' || u === 'juta') value *= 1_000_000;
    else if (u === 'm') value *= 1_000_000_000;
    if (!Number.isFinite(value) || value <= 0 || value > 1_000_000_000_000) return;
    const before = source.slice(Math.max(0, index - 28), index).toLowerCase();
    const isBalance = /(saldo|sisa|limit|tersedia|poin|point)[^0-9]{0,16}$/.test(before);
    if (isBalance) return;
    candidates.push({ value: Math.round(value), index });
  };

  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    collect(m[1], m[2], m[3], m.index);
  }
  while ((m = reDigits.exec(source)) !== null) {
    collect(m[1], m[2], undefined, m.index);
  }
  if (candidates.length === 0) return 0;
  candidates.sort((a, b) => a.index - b.index);
  best = candidates[0].value;
  return best;
}

function parseIdNumber(raw: string): number {
  const cleaned = raw.replace(/[^\d.,]/g, '').replace(/[.,]+$/, '');
  if (!cleaned) return 0;
  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');
  if (lastComma >= 0 && lastDot >= 0) {
    if (lastComma > lastDot) {
      return Number(cleaned.replace(/\./g, '').replace(',', '.')) || 0;
    }
    return Number(cleaned.replace(/,/g, '')) || 0;
  }
  if (lastComma >= 0) {
    const decimals = cleaned.length - lastComma - 1;
    if (decimals === 3) return Number(cleaned.replace(/,/g, '')) || 0;
    return Number(cleaned.replace(/,/g, '.')) || 0;
  }
  if (lastDot >= 0) {
    const decimals = cleaned.length - lastDot - 1;
    if (decimals === 3) return Number(cleaned.replace(/\./g, '')) || 0;
    return Number(cleaned) || 0;
  }
  return Number(cleaned) || 0;
}

const OTP_RE =
  /\b(otp|kode verifikasi|kode rahasia|jangan bagikan|jangan berikan|verification code|one[- ]time|kode masuk|login|password|kata sandi|pin|perangkat baru|device baru|verifikasi akun)\b/i;
const PROMO_RE =
  /\b(promo|diskon|voucher|potongan harga|penawaran|spesial|flash sale|gratis|poin reward|ajak teman|undang teman|hadiah menarik|kesempatan|belanja hemat|bunga rendah|limit naik)\b/i;
const STRONG_TXN_RE =
  /\b(transaksi berhasil|pembayaran berhasil|transfer berhasil|pembelian berhasil|telah melakukan|telah membayar|telah mentransfer|berhasil ditransfer|berhasil dikirim|telah masuk|dana masuk|berhasil diterima|telah diterima|saldo anda|debit sebesar|kredit sebesar|penarikan berhasil|top ?up berhasil|isi saldo berhasil|pembayaran anda|pembelian anda|transfer anda|transaksi anda)\b/i;
const TXN_RE =
  /\b(transaksi|pembayaran|pembelian|transfer|belanja|bayar|tagihan|debit|kredit|tarik tunai|penarikan|setor|top ?up|isi saldo|qris|kirim uang|dana masuk|dana keluar|langganan|pulsa|token listrik|berhasil|sukses)\b/i;

function inferType(lower: string): 'income' | 'expense' {
  if (
    /\b(masuk|diterima|menerima|terima|setor|pemasukan|bertambah|menambah|refund|pengembalian dana|cashback|bonus|gaji|thr|hadiah|dividen|bunga)\b/.test(
      lower
    )
  ) {
    return 'income';
  }
  if (/\bkredit\b/.test(lower) && !/kartu kredit/.test(lower)) return 'income';
  return 'expense';
}

function inferCategory(lower: string, type: 'income' | 'expense'): CategoryKey {
  if (type === 'income') return 'pemasukan';
  if (
    /\b(resto|restoran|restaurant|kafe|kopi|makan|nasi|bakso|mie|ayam|gofood|grabfood|shopeefood|warung|cafe|minuman|jajan|snack)\b/.test(
      lower
    )
  ) {
    return 'makan';
  }
  if (
    /\b(bensin|pertalite|pertamax|ojol|gojek|grab|maxim|kereta|mrt|lrt|krl|transjakarta|parkir|tol|taksi|taxi|transport|bus)\b/.test(
      lower
    )
  ) {
    return 'transport';
  }
  if (
    /\b(listrik|pln|pdam|wifi|internet|indihome|pulsa|kuota|paket data|bpjs|tagihan|langganan|cicilan|sewa|kos|kontrakan|token)\b/.test(
      lower
    )
  ) {
    return 'tagihan';
  }
  if (/\b(nonton|bioskop|netflix|spotify|game|gim|karaoke|hiburan|wisata|hotel|konser)\b/.test(lower)) {
    return 'hiburan';
  }
  if (/\b(obat|dokter|apotek|rumah sakit|vitamin|klinik|kesehatan|lab|gigi)\b/.test(lower)) {
    return 'kesehatan';
  }
  if (/\b(hutang|utang|pinjaman|paylater)\b/.test(lower)) return 'hutang';
  if (
    /\b(qris|belanja|pembelian|shopee|tokopedia|tokped|lazada|blibli|tiktok shop|mall|supermarket|indomaret|alfamart|alfamidi|minimarket)\b/.test(
      lower
    )
  ) {
    return 'belanja';
  }
  if (/\b(transfer keluar|transfer ke|mengirim|kirim uang|top ?up|isi saldo|tarik tunai|penarikan)\b/.test(lower)) {
    return 'transfer';
  }
  return 'lainnya';
}

function inferTitle(
  lower: string,
  rawTitle: string,
  appLabel: string,
  type: 'income' | 'expense'
): string {
  if (/\b(transfer masuk|menerima transfer|transfer diterima|dana masuk|uang masuk)\b/.test(lower)) {
    return 'Transfer masuk';
  }
  if (/\b(transfer keluar|transfer ke|mengirim transfer|kirim uang)\b/.test(lower)) {
    return 'Transfer keluar';
  }
  if (/\bqris\b|\bqr code\b/.test(lower)) return 'Pembayaran QRIS';
  if (/\b(tarik tunai|penarikan tunai|penarikan)\b/.test(lower)) return 'Tarik tunai';
  if (/\b(top ?up|isi saldo)\b/.test(lower)) return `Top up ${appLabel}`;
  if (/\b(bayar|pembayaran|tagihan|langganan|belanja|pembelian|transaksi)\b/.test(lower)) {
    return type === 'income' ? 'Pemasukan' : 'Pembayaran';
  }
  if (/\b(gaji|bonus|cashback|refund|pengembalian dana)\b/.test(lower)) return 'Pemasukan';
  const rt = (rawTitle || '').trim();
  if (
    rt &&
    rt.length <= 48 &&
    rt.toLowerCase() !== appLabel.toLowerCase() &&
    rt.toLowerCase() !== appLabel.toLowerCase().replace(/\s+/g, '')
  ) {
    return rt;
  }
  return type === 'income' ? 'Pemasukan' : 'Pembayaran';
}

export const DEFAULT_NOTIFICATION_RULES: NotificationRule[] = [
  {
    id: 'default-transfer-masuk',
    name: 'Transfer masuk',
    app: '*',
    keyword: 'transfer masuk|menerima transfer|transfer diterima|dana masuk|uang masuk',
    title: 'Transfer masuk',
    category: 'pemasukan',
    type: 'income',
  },
  {
    id: 'default-transfer-keluar',
    name: 'Transfer keluar',
    app: '*',
    keyword: 'transfer keluar|transfer ke|mengirim transfer|kirim uang',
    title: 'Transfer keluar',
    category: 'transfer',
    type: 'expense',
  },
  {
    id: 'default-qris',
    name: 'Pembayaran QRIS',
    app: '*',
    keyword: 'qris|qr code',
    title: 'Pembayaran QRIS',
    category: 'belanja',
    type: 'expense',
  },
  {
    id: 'default-tarik-tunai',
    name: 'Tarik tunai',
    app: '*',
    keyword: 'tarik tunai|penarikan tunai',
    title: 'Tarik tunai',
    category: 'lainnya',
    type: 'expense',
  },
  {
    id: 'default-tagihan',
    name: 'Tagihan & langganan',
    app: '*',
    keyword: 'tagihan|listrik|pln|pdam|internet|pulsa|paket data|bpjs|langganan',
    title: '{app} - Tagihan',
    category: 'tagihan',
    type: 'expense',
  },
  {
    id: 'default-topup',
    name: 'Top up saldo',
    app: '*',
    keyword: 'top up|topup|isi saldo',
    title: 'Top up {app}',
    category: 'lainnya',
    type: 'expense',
  },
];

function keywordMatches(keyword: string, lower: string): boolean {
  const kws = (keyword || '')
    .split(/[|,]/)
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);
  if (kws.length === 0) return true;
  return kws.some((k) => lower.includes(k));
}

function pickRule(
  rules: NotificationRule[],
  pkg: string,
  appLabel: string,
  lower: string
): NotificationRule | null {
  let best: NotificationRule | null = null;
  let bestScore = -1;
  for (const rule of rules) {
    const app = (rule.app || '').trim().toLowerCase();
    let appScore = 0;
    if (!app || app === '*') {
      appScore = 0;
    } else if (app === pkg.toLowerCase() || app === appLabel.toLowerCase() || pkg.toLowerCase().startsWith(`${app}.`)) {
      appScore = 2;
    } else {
      continue;
    }
    if (!keywordMatches(rule.keyword, lower)) continue;
    const score = appScore * 10 + (rule.keyword.trim() ? 3 : 0);
    // Aturan yang ditambahkan pengguna (belakangan) menang saat skor sama.
    if (score >= bestScore) {
      bestScore = score;
      best = rule;
    }
  }
  return best;
}

function resolveAccountId(pkg: string, text: string, accounts: BankAccount[]): string {
  if (accounts.length === 0) return '';
  const meta = resolveAppMeta(pkg);
  const lower = text.toLowerCase();
  const keywords = [...(meta.bankKeywords ?? []), meta.label.toLowerCase()].filter(Boolean);
  const byMeta = accounts.find((acc) => {
    const bank = acc.bank.toLowerCase();
    return keywords.some((k) => bank.includes(k));
  });
  if (byMeta) return byMeta.id;
  const byText = accounts.find((acc) => {
    const bank = acc.bank.trim().toLowerCase();
    return bank.length > 1 && lower.includes(bank);
  });
  return byText?.id ?? '';
}

export type NotificationEvaluation =
  | { kind: 'candidate'; candidate: NotificationCandidate }
  | { kind: 'blocked' }
  | { kind: 'ignored' };

export function evaluateNotification(
  item: PendingNotificationItem,
  rules: NotificationRule[],
  accounts: BankAccount[],
  now: number = Date.now()
): NotificationEvaluation {
  const pkg = (item.packageName || '').trim();
  if (!pkg || NON_FINANCE_PACKAGES.has(pkg)) return { kind: 'ignored' };

  const rawTitle = (item.title || '').trim();
  const rawBody = (item.text || '').trim();
  const text = `${rawTitle} ${rawBody}`.replace(/\s+/g, ' ').trim();
  if (!text) return { kind: 'ignored' };
  const lower = text.toLowerCase();

  if (OTP_RE.test(lower)) return { kind: 'blocked' };

  const promo = PROMO_RE.test(lower);
  const amount = parseNotificationAmount(text);
  const strongTxn = STRONG_TXN_RE.test(lower);
  const knownFinance = isKnownFinancePackage(pkg);

  if (amount <= 0) {
    if (promo) return { kind: 'blocked' };
    return { kind: 'ignored' };
  }
  if (!knownFinance && !strongTxn) return { kind: 'ignored' };
  if (promo && !strongTxn) return { kind: 'blocked' };
  if (!strongTxn && !TXN_RE.test(lower)) return { kind: 'ignored' };

  const app = resolveAppMeta(pkg);
  const inferredType = inferType(lower);
  const rule = pickRule(rules, pkg, app.label, lower);

  let type: 'income' | 'expense' = inferredType;
  let category: CategoryKey = inferCategory(lower, inferredType);
  let title = inferTitle(lower, rawTitle, app.label, inferredType);

  if (rule) {
    if (rule.type !== 'auto') type = rule.type;
    category = rule.category || category;
    const tpl = (rule.title || '').trim();
    if (tpl) {
      title = tpl
        .replace(/\{app\}/gi, app.label)
        .replace(/\{title\}/gi, rawTitle || app.label);
    }
  }

  const postedAt = Number.isFinite(item.postedAt) && item.postedAt > 0 ? item.postedAt : now;
  const time = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(postedAt));

  const candidate: NotificationCandidate = {
    id: item.id,
    app: app.label,
    packageName: pkg,
    letter: app.letter,
    color: app.color,
    title: title.slice(0, 60),
    time,
    text: rawBody || rawTitle,
    amount,
    type,
    category,
    accountId: resolveAccountId(pkg, text, accounts),
  };

  return { kind: 'candidate', candidate };
}
