export type CategoryKey =
  | 'makan'
  | 'transport'
  | 'belanja'
  | 'tagihan'
  | 'hiburan'
  | 'kesehatan'
  | 'lainnya'
  | 'hutang'
  | 'pemasukan'
  | 'transfer';

export type BudgetCategoryKey =
  | 'makan'
  | 'transport'
  | 'belanja'
  | 'tagihan'
  | 'hiburan'
  | 'kesehatan'
  | 'lainnya'
  | 'hutang';

export type TransactionType = 'expense' | 'income' | 'transfer';

export type CardDesign = 'kaca' | 'sumi' | 'washi' | 'sage' | 'cobalt' | 'terracotta';

export type FoldMode = 'folded' | 'standard' | 'unfolded';

export type AccentId =
  | 'glacier'
  | 'aurora'
  | 'moss'
  | 'persimmon'
  | 'indigo'
  | 'ochre'
  | 'plum'
  | 'clay';

export interface AccentPreset {
  id: AccentId;
  label: string;
  color: string;
  color2: string;
  rgb: string;
}

export const ACCENT_PRESETS: AccentPreset[] = [
  { id: 'glacier', label: 'Es', color: '#7DD3FC', color2: '#67E4B8', rgb: '125,211,252' },
  { id: 'aurora', label: 'Aurora', color: '#A9D8FF', color2: '#C3A7FF', rgb: '169,216,255' },
  { id: 'moss', label: 'Lumut', color: '#AEBD90', color2: '#D29A78', rgb: '174,189,144' },
  { id: 'persimmon', label: 'Kesumba', color: '#E09A76', color2: '#D9BD82', rgb: '224,154,118' },
  { id: 'indigo', label: 'Indigo', color: '#9FB0CC', color2: '#B9ADC9', rgb: '159,176,204' },
  { id: 'ochre', label: 'Oker', color: '#D9BD82', color2: '#D29A78', rgb: '217,189,130' },
  { id: 'plum', label: 'Prem', color: '#CBA6BB', color2: '#D9A98F', rgb: '203,166,187' },
  { id: 'clay', label: 'Tanah Liat', color: '#E9B26B', color2: '#D29A78', rgb: '233,178,107' },
];

export interface BankAccount {
  id: string;
  bank: string;
  theme: 'midnight' | 'ocean' | 'indigo';
  kind: string;
  cardType: string;
  initialBalance: number;
  cardNumber: string;
  holder: string;
  expiry: string;
  network: string;
  gradient: string;
  glow: string;
  accent: string;
}

export interface TransactionItem {
  id: string;
  name: string;
  type: TransactionType;
  category: CategoryKey;
  amount: number;
  accountId: string; // 'later' allowed
  toAccountId?: string; // used for transfer
  debtId?: string; // optional link to debt payment
  date: string; // ISO
  note?: string;
}

export type DebtDirection = 'piutang' | 'hutang';

export interface DebtItem {
  id: string;
  person: string;
  direction: DebtDirection;
  amount: number;
  paidAmount: number;
  dueDate: string; // YYYY-MM-DD
  note?: string;
  createdAt: string;
}

export interface PosTemplate {
  id: string;
  /** Nama template yang tampil di daftar dan chip pilihan. */
  name: string;
  /** Judul transaksi yang diisi otomatis saat template dipakai. */
  title: string;
  type: TransactionType;
  category: CategoryKey;
  /** 0 berarti nominal diisi manual saat mencatat. */
  amount: number;
  accountId: string;
}

export interface SubscriptionItem {
  id: string;
  name: string;
  amount: number;
  dayOfMonth: number;
  accountId: string;
  active: boolean;
}

export interface NotificationCandidate {
  id: string;
  /** Nama aplikasi yang mudah dibaca, mis. "BCA", "GoPay". */
  app: string;
  /** Nama paket Android asli, mis. "com.bca". */
  packageName?: string;
  letter: string;
  color: string;
  title: string;
  time: string;
  text: string;
  amount: number;
  type: 'income' | 'expense';
  category: CategoryKey;
  accountId: string;
}

export type NotificationRuleType = 'auto' | 'income' | 'expense';

/**
 * Template/aturan yang mengubah judul dan kategori notifikasi masuk menjadi
 * transaksi. Pengguna dapat mengatur dan menyimpannya sebagai template.
 */
export interface NotificationRule {
  id: string;
  name: string;
  /** Nama paket Android, label aplikasi, atau "*" untuk semua aplikasi. */
  app: string;
  /** Kata kunci opsional (pisahkan beberapa dengan "|" atau koma). */
  keyword: string;
  /** Judul transaksi; mendukung placeholder {app} dan {title}. */
  title: string;
  category: CategoryKey;
  type: NotificationRuleType;
}

export interface UserProfile {
  name: string;
  incomeTarget: number;
  savingTarget: number;
  emergencyFundTarget: number;
  emergencyFundCurrent: number;
}

export type CloudSyncMode = 'manual' | 'auto';

export interface CloudSettings {
  email: string;
  name: string;
  photoUrl: string;
  syncMode: CloudSyncMode;
  lastSyncAt: string;
  clientId: string;
}

export interface AppSettings {
  appLock: boolean;
  /** SHA-256 hash PIN kunci aplikasi (kosong bila kunci belum diatur). */
  appLockPinHash: string;
  hideOnOpen: boolean;
  autoSync: boolean;
  payday: number;
  savingsPct: number;
  lastSyncLabel: string;
  cloud: CloudSettings;
}

export type ZhKasMainTab = 'home' | 'activity' | 'stats' | 'pinjaman' | 'account';
export type ZhKasTab = ZhKasMainTab | 'settings';

export interface CategoryMeta {
  label: string;
  accent: string;
  soft: string;
  bar: string;
}

export const CATEGORY_META: Record<CategoryKey, CategoryMeta> = {
  makan: {
    label: 'Makan & Minum',
    accent: '#9BD9FF',
    soft: 'rgba(139, 211, 255, 0.16)',
    bar: 'linear-gradient(90deg, #5CC6FF, #B6E7FF)',
  },
  transport: {
    label: 'Transportasi',
    accent: '#8CAEFF',
    soft: 'rgba(140, 174, 255, 0.16)',
    bar: 'linear-gradient(90deg, #6D95FF, #B8C9FF)',
  },
  belanja: {
    label: 'Belanja',
    accent: '#B5C6FF',
    soft: 'rgba(181, 198, 255, 0.16)',
    bar: 'linear-gradient(90deg, #8EA5FF, #D6DFFF)',
  },
  tagihan: {
    label: 'Tagihan',
    accent: '#76E2EF',
    soft: 'rgba(118, 226, 239, 0.15)',
    bar: 'linear-gradient(90deg, #46D2E5, #A7F2FB)',
  },
  hiburan: {
    label: 'Hiburan',
    accent: '#AABAD6',
    soft: 'rgba(170, 186, 214, 0.15)',
    bar: 'linear-gradient(90deg, #7D98C5, #C3D1E8)',
  },
  kesehatan: {
    label: 'Kesehatan',
    accent: '#7BE7C7',
    soft: 'rgba(123, 231, 199, 0.15)',
    bar: 'linear-gradient(90deg, #50DDB7, #A9F5DE)',
  },
  lainnya: {
    label: 'Lain-lain',
    accent: '#C4B5FD',
    soft: 'rgba(196, 181, 253, 0.15)',
    bar: 'linear-gradient(90deg, #A78BFA, #DDD6FE)',
  },
  hutang: {
    label: 'Hutang & Piutang',
    accent: '#FFCE8F',
    soft: 'rgba(255, 206, 143, 0.15)',
    bar: 'linear-gradient(90deg, #F4B860, #FFE3B8)',
  },
  pemasukan: {
    label: 'Pemasukan',
    accent: '#67E4B8',
    soft: 'rgba(103, 228, 184, 0.16)',
    bar: 'linear-gradient(90deg, #4BD8A6, #A5F3D3)',
  },
  transfer: {
    label: 'Transfer',
    accent: '#D8B4FE',
    soft: 'rgba(216, 180, 254, 0.16)',
    bar: 'linear-gradient(90deg, #C084FC, #E9D5FF)',
  },
};

export const BUDGET_CATEGORY_KEYS: BudgetCategoryKey[] = [
  'makan',
  'transport',
  'belanja',
  'tagihan',
  'hiburan',
  'kesehatan',
  'lainnya',
  'hutang',
];

/**
 * Aplikasi mulai tanpa dompet contoh. Pengguna menambahkan dompet sendiri
 * lewat menu Akun > Tambah Dompet agar saldo dan laporan tidak tercampur data demo.
 */
export const INITIAL_ACCOUNTS: BankAccount[] = [];

/** Dompet demo dari versi sebelumnya; dibersihkan saat migrasi data lama. */
export const LEGACY_DEMO_ACCOUNTS: { id: string; bank: string }[] = [
  { id: 'kas', bank: 'Kas Tunai' },
  { id: 'bank', bank: 'Bank Utama' },
];

export const DEFAULT_BUDGETS: Record<BudgetCategoryKey, number> = {
  makan: 0,
  transport: 0,
  tagihan: 0,
  belanja: 0,
  hiburan: 0,
  kesehatan: 0,
  lainnya: 0,
  hutang: 0,
};

export const DEFAULT_PROFILE: UserProfile = {
  name: 'Pengguna ZhKas',
  incomeTarget: 0,
  savingTarget: 0,
  emergencyFundTarget: 0,
  emergencyFundCurrent: 0,
};

export const DEFAULT_CLOUD_SETTINGS: CloudSettings = {
  email: '',
  name: '',
  photoUrl: '',
  syncMode: 'manual',
  lastSyncAt: '',
  clientId: '',
};

export const DEFAULT_SETTINGS: AppSettings = {
  appLock: false,
  appLockPinHash: '',
  hideOnOpen: false,
  autoSync: false,
  payday: 25,
  savingsPct: 20,
  lastSyncLabel: 'Belum pernah',
  cloud: { ...DEFAULT_CLOUD_SETTINGS },
};

