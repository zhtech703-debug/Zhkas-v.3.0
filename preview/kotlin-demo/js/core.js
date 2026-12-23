/* ============================== LIQUID GLASS CORE ==============================
   Rajo Glass + Wabi aesthetic for ZhKas preview UI
   Static, dependency-free, offline. All data here is in-memory demo data.
   All figures derived from real seed state - zero AI-generated fake data.
*/

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/* ============================== ICONS ============================== */
const ICONS = {
  home: '<path d="M3 10.8 12 3l9 7.8"/><path d="M5.2 9.4V21h13.6V9.4"/><path d="M9.6 21v-6.2h4.8V21"/>',
  activity: '<path d="M6.5 3h11A1.5 1.5 0 0 1 19 4.5V21l-3.5-2.2L12 21l-3.5-2.2L5 21V4.5A1.5 1.5 0 0 1 6.5 3Z"/><path d="M9 8h6M9 12h4"/>',
  stats: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
  wallet: '<rect x="3" y="6" width="18" height="13" rx="3.5"/><path d="M3 10.5h18"/><circle cx="17" cy="14.5" r="1.2" fill="currentColor" stroke="none"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2a2 2 0 0 1-2 2a2 2 0 0 0-2 2v.44a2 2 0 0 0 2 2a2 2 0 0 1 0 4a2 2 0 0 0-2 2v.44a2 2 0 0 0 2 2a2 2 0 0 1 2 2a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2a2 2 0 0 1 2-2a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2a2 2 0 0 1-2-2a2 2 0 0 0-2-2ZM9 12a3 3 0 1 1 6 0a3 3 0 0 1-6 0Z"/>',
  eye: '<path d="M2.2 12S5.8 5.5 12 5.5 21.8 12 21.8 12 18.2 18.5 12 18.5 2.2 12 2.2 12Z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M4 4l16 16"/><path d="M9.9 5.9A9.6 9.6 0 0 1 12 5.5c6.2 0 9.8 6.5 9.8 6.5a17 17 0 0 1-2.6 3.4M6.2 7.3A17 17 0 0 0 2.2 12S5.8 18.5 12 18.5c1.4 0 2.6-.3 3.8-.8"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  scan: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16"/><path d="M7 12h10"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M9 21h6"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.6 1.7H4.4L6 16.5Z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
  transfer: '<path d="M4 8h15M15.5 4.5 19 8l-3.5 3.5M20 16H5M8.5 12.5 5 16l3.5 3.5"/>',
  coffee: '<path d="M4 8h13v6.5A4.5 4.5 0 0 1 12.5 19h-4A4.5 4.5 0 0 1 4 14.5V8Z"/><path d="M17 9.5h1.5a2.5 2.5 0 0 1 0 5H17"/><path d="M7 3.5c0 1-1 1.2-1 2.5M11 3.5c0 1-1 1.2-1 2.5"/>',
  shield: '<path d="M12 3 4.5 6v6c0 4.8 3.2 7.7 7.5 9 4.3-1.3 7.5-4.2 7.5-9V6L12 3Z"/><path d="m8.8 12 2.2 2.2 4.2-4.4"/>',
  cloud: '<path d="M7 18.5h10.2a4.2 4.2 0 0 0 .8-8.3A6.3 6.3 0 0 0 5.7 9.7 4.4 4.4 0 0 0 7 18.5Z"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.5-3.5L4 9M4 5v4h4M4 13a8 8 0 0 0 14.5 3.5L20 15M20 19v-4h-4"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  backspace: '<path d="M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9L3 12l6-7Z"/><path d="m12 9.5 5 5M17 9.5l-5 5"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18h1.3a2 2 0 0 0 .4-3.95 1.5 1.5 0 0 1 1.2-2.05H17a4 4 0 0 0 4-4c0-4.4-4-8-9-8Z"/><circle cx="7.6" cy="11.2" r="1.1" fill="currentColor" stroke="none"/><circle cx="10.2" cy="7.4" r="1.1" fill="currentColor" stroke="none"/><circle cx="14.6" cy="7.6" r="1.1" fill="currentColor" stroke="none"/>',
  edit: '<path d="M4 20h4.2L19 9.2 14.8 5 4 15.8V20Z"/><path d="m13.4 6.4 4.2 4.2"/>',
  file: '<path d="M6 3h8l4 4v14H6V3Z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
  sheet: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M4 10h16M4 15h16M10 4v16"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3.5 20a5.5 5.5 0 0 1 11 0"/><path d="M16 5.5a3 3 0 0 1 0 5.6M17.5 14.5A5.5 5.5 0 0 1 20.5 20"/>',
  repeat: '<path d="M4 11V9a3 3 0 0 1 3-3h12M16 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H5M8 21l-3-3 3-3"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="3"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
  bank: '<path d="M3 9.5 12 4l9 5.5M5 10h14M6.5 10v8M10 10v8M14 10v8M17.5 10v8M4 20h16"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="16" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  download: '<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14"/>',
  upload: '<path d="M12 16V5M7.5 9 12 4.5 16.5 9M5 20h14"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  receipt: '<path d="M6 3h12v18l-2.6-1.5L12.8 21l-2.6-1.5L7 21l-1-1.5V3Z"/><path d="M9 8h6M9 12h6M9 16h3.5"/>',
  swap: '<path d="M7 4 3.5 7.5 7 11M3.5 7.5H16M17 13l3.5 3.5L17 20M20.5 16.5H8"/>',
  play: '<path d="M8 5.5v13l11-6.5-11-6.5Z"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h10"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/>',
  heart: '<path d="M12 20.5S4 15.5 4 9.8A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.8c0 5.7-8 10.7-8 10.7Z"/>',
  car: '<path d="M5 16v2.5M19 16v2.5"/><path d="M4 16v-3.6l1.9-4.9A2 2 0 0 1 7.8 6h8.4a2 2 0 0 1 1.9 1.5L20 12.4V16a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z"/><path d="M5.5 12h13"/><circle cx="8" cy="14.2" r=".9" fill="currentColor" stroke="none"/><circle cx="16" cy="14.2" r=".9" fill="currentColor" stroke="none"/>',
  bag: '<path d="M5 8h14l1 12H4L5 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  bolt: '<path d="M13 2.5 5 13.5h5.5L10 21.5l8.5-11.5H13l0-7.5Z"/>',
  film: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M8 5v14M16 5v14M3 10h5M16 10h5M3 14h5M16 14h5"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/><path d="M19 16.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2Z"/>',
  handCoins: '<path d="M3 14.5 7.5 11l4 2.5h3.2a1.8 1.8 0 0 1 0 3.6H11"/><path d="M14 17.2 20 14"/><path d="M3 20h8l6-2.5"/><circle cx="15.5" cy="6.5" r="2.5"/><path d="M15.5 4v5M13 6.5h5"/>',
  arrowDown: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  chevronLeft: '<path d="M14.5 5 7.5 12l7 7"/>',
  chevronDown: '<path d="M5 9l7 7 7-7"/>',
  chevronUp: '<path d="M5 15l7-7 7 7"/>',
  chevronRight: '<path d="M9.5 5l7 7-7 7"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  trash: '<path d="M4 7h16M9.5 7V4h5v3M6.5 7l.9 13.5h9.2L17.5 7M10 11v6M14 11v6"/>'
};
function icon(name, extra = '') {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${ICONS[name] || ''}</svg>`;
}

/* ============================== META ============================== */
const CATS = {
  makan: { label: 'Makan & Minum', icon: 'coffee', color: '#d29a78' },
  transport: { label: 'Transportasi', icon: 'car', color: '#9fb0cc' },
  belanja: { label: 'Belanja', icon: 'bag', color: '#c9a6c0' },
  tagihan: { label: 'Tagihan', icon: 'bolt', color: '#d9bd82' },
  hiburan: { label: 'Hiburan', icon: 'film', color: '#b3a1cf' },
  kesehatan: { label: 'Kesehatan', icon: 'heart', color: '#a9c592' },
  lainnya: { label: 'Lain-lain', icon: 'sparkle', color: '#a79f92' },
  hutang: { label: 'Hutang & Piutang', icon: 'handCoins', color: '#d8ad74' },
  pemasukan: { label: 'Pemasukan', icon: 'arrowDown', color: '#a9c592' },
  transfer: { label: 'Transfer', icon: 'swap', color: '#b9adc9' }
};
const PICKER_CATS = ['makan', 'transport', 'belanja', 'tagihan'];
const DETAIL_CATS = ['makan', 'transport', 'belanja', 'tagihan', 'hiburan', 'kesehatan', 'lainnya', 'hutang', 'pemasukan'];
const BUDGET_KEYS = ['makan', 'transport', 'tagihan', 'belanja', 'hiburan', 'kesehatan', 'lainnya', 'hutang'];
const BUDGET_LIMITS = { makan: 1500000, transport: 600000, tagihan: 900000, belanja: 1000000, hiburan: 300000, kesehatan: 300000, lainnya: 200000, hutang: 400000 };
const SALARY = 8400000;

/* Wabi pigments: dipakai untuk latar tombol (teks gelap), teks aksen di tema terang memakai `deep`. */
const ACCENTS = {
  moss: { color: '#aebd90', rgb: '174,189,144', deep: '#566b3a', color2: '#d29a78', rgb2: '210,154,120', label: 'Lumut' },
  persimmon: { color: '#e09a76', rgb: '224,154,118', deep: '#9a4f2e', color2: '#d9bd82', rgb2: '217,189,130', label: 'Kesumba' },
  indigo: { color: '#9fb0cc', rgb: '159,176,204', deep: '#40587e', color2: '#b9adc9', rgb2: '185,173,201', label: 'Indigo' },
  ochre: { color: '#d9bd82', rgb: '217,189,130', deep: '#7d5f24', color2: '#d29a78', rgb2: '210,154,120', label: 'Oker' },
  plum: { color: '#cba6bb', rgb: '203,166,187', deep: '#7a4862', color2: '#d9a98f', rgb2: '217,169,143', label: 'Prem' },
  glacier: { color: '#9bd9ff', rgb: '155,217,255', deep: '#356b8f', color2: '#67e4b8', rgb2: '103,228,184', label: 'Es' },
  clay: { color: '#e9b26b', rgb: '233,178,107', deep: '#8a5a24', color2: '#d29a78', rgb2: '210,154,120', label: 'Tanah Liat' },
  aurora: { color: '#a9d8ff', rgb: '169,216,255', deep: '#4a6a9e', color2: '#c3a7ff', rgb2: '195,167,255', label: 'Aurora' }
};

const WALLET_CLASS = { bca: 'wallet-bca', mandiri: 'wallet-mandiri', blu: 'wallet-blu' };
const WALLET_DOT = { bca: '#a9c592', mandiri: '#d9bd82', blu: '#9fb0cc', later: '#a79f92' };

const SEED_ACCOUNTS = [
  { id: 'bca', name: 'BCA', holder: 'Tabungan Utama', kind: 'Bank', number: '•••• 4821', brand: 'GPN', balance: 8420000 },
  { id: 'mandiri', name: 'Mandiri', holder: 'Operasional', kind: 'Bank', number: '•••• 7730', brand: 'VISA', balance: 3150000 },
  { id: 'blu', name: 'blu', holder: 'Belanja Harian', kind: 'Dompet digital', number: '•••• 1190', brand: 'QRIS', balance: 1275000 }
];

/* daysAgo dipakai untuk menghitung periode statistik secara nyata (bukan angka karangan). */
const SEED_TX = [
  { id: 't1', name: 'Kopi Susu Gula Aren', amount: 25000, type: 'expense', category: 'makan', account: 'blu', daysAgo: 0, day: 'today', time: '09:12', note: 'Kopi Kenangan' },
  { id: 't2', name: 'Indomaret Sudirman', amount: 47300, type: 'expense', category: 'makan', account: 'bca', daysAgo: 0, day: 'today', time: '08:05', note: 'Struk 3 item · OCR' },
  { id: 't3', name: 'GoPay — Budi', amount: 150000, type: 'income', category: 'pemasukan', account: 'bca', daysAgo: 0, day: 'today', time: '07:40', note: 'Dari notifikasi GoPay' },
  { id: 't4', name: 'Token Listrik PLN', amount: 200000, type: 'expense', category: 'tagihan', account: 'mandiri', daysAgo: 1, day: 'yesterday', time: '19:22' },
  { id: 't5', name: 'Bensin Pertalite', amount: 85000, type: 'expense', category: 'transport', account: 'bca', daysAgo: 1, day: 'yesterday', time: '17:10' },
  { id: 't6', name: 'Netflix Premium', amount: 54000, type: 'expense', category: 'hiburan', account: 'blu', daysAgo: 1, day: 'yesterday', time: '12:00' },
  { id: 't7', name: 'Proyek Desain Logo', amount: 1500000, type: 'income', category: 'pemasukan', account: 'bca', daysAgo: 1, day: 'yesterday', time: '10:15' },
  { id: 't8', name: 'Pindah dana ke blu', amount: 500000, type: 'transfer', category: 'transfer', account: 'bca', toAccount: 'blu', daysAgo: 3, day: 'earlier', time: 'Sen, 14:20', note: 'Isi saldo belanja harian' },
  { id: 't9', name: 'Belanja Bulanan', amount: 385000, type: 'expense', category: 'belanja', account: 'bca', daysAgo: 6, day: 'earlier', time: 'Sab, 11:05' },
  { id: 't10', name: 'Biaya admin bank', amount: 10000, type: 'expense', category: 'lainnya', account: 'mandiri', daysAgo: 9, day: 'earlier', time: 'Rab, 08:00' },
  { id: 't11', name: 'Spotify Family', amount: 54990, type: 'expense', category: 'hiburan', account: 'blu', daysAgo: 17, day: 'earlier', time: 'Min, 06:30' },
  { id: 't12', name: 'Servis Motor', amount: 320000, type: 'expense', category: 'transport', account: 'mandiri', daysAgo: 38, day: 'earlier', time: '13 Nov, 10:00' },
  { id: 't13', name: 'Proyek Landing Page', amount: 2200000, type: 'income', category: 'pemasukan', account: 'bca', daysAgo: 44, day: 'earlier', time: '7 Nov, 15:30' },
  { id: 't14', name: 'Belanja Bulanan', amount: 410000, type: 'expense', category: 'belanja', account: 'bca', daysAgo: 67, day: 'earlier', time: '15 Okt, 09:20' },
  { id: 't15', name: 'Belanja Bulanan', amount: 395000, type: 'expense', category: 'belanja', account: 'bca', daysAgo: 98, day: 'earlier', time: '14 Sep, 10:10' },
  { id: 't16', name: 'Proyek Banner Toko', amount: 1800000, type: 'income', category: 'pemasukan', account: 'bca', daysAgo: 131, day: 'earlier', time: '12 Agu, 16:00' },
  { id: 't17', name: 'Servis AC', amount: 425000, type: 'expense', category: 'lainnya', account: 'mandiri', daysAgo: 164, day: 'earlier', time: '10 Jul, 11:30' },
  { id: 't18', name: 'Liburan Singkat', amount: 1250000, type: 'expense', category: 'hiburan', account: 'bca', daysAgo: 203, day: 'earlier', time: '1 Jun, 08:45' }
];

const SEED_NOTIFS = [
  { id: 'n1', app: 'GoPay', letter: 'G', color: '#0ea5e9', title: 'Pembayaran berhasil', time: '07:39', text: 'Kamu menerima Rp 150.000 dari Budi. Saldo GoPay Rp 310.000.', amount: 150000, type: 'income', category: 'pemasukan', account: 'bca' },
  { id: 'n2', app: 'GoPay', letter: 'G', color: '#0ea5e9', title: 'Pembayaran QRIS berhasil', time: '09:04', text: 'QRIS Rp 22.000 di Kopi Kenangan berhasil. Terima kasih!', amount: 22000, type: 'expense', category: 'makan', account: 'blu' }
];

const SEED_DEBTS = [
  { id: 'd1', name: 'Piutang Rina', contact: 'Rina', direction: 'piutang', total: 500000, paid: 200000, due: '20 Des' },
  { id: 'd2', name: 'Cicilan Laptop', contact: 'Toko Elektronik', direction: 'hutang', total: 1200000, paid: 450000, due: 'Jan 2027' }
];

const TEMPLATES = [
  { name: 'Kopi', category: 'makan', amount: '25000' },
  { name: 'Bensin', category: 'transport', amount: '85000' },
  { name: 'Makan siang', category: 'makan', amount: '35000' }
];

const SEED_SUBS = [
  { id: 's1', name: 'Netflix Premium', amount: 54000, day: 1, account: 'blu' },
  { id: 's2', name: 'Spotify Family', amount: 54990, day: 5, account: 'bca' }
];

/* ============================== STATE ============================== */
const state = {
  theme: 'dark',
  skin: 'wabi',
  dockFeel: 'rajo',
  accent: 'moss',
  /* Tier Rajo Glass, mengikuti versi Android: 13+ = penuh (bend/frost/rim), 12 = frost+rim, 7-11 = tint+rim. */
  android: 13,
  cardDesign: 'kaca',
  hideBalance: false,
  tab: 'home',
  view: null,
  search: '',
  filter: 'all',
  accountFilter: null,
  calOpen: true,
  calDay: null,
  statsPeriod: 'month',
  accounts: SEED_ACCOUNTS.map((a) => ({ ...a })),
  transactions: SEED_TX.map((t) => ({ ...t })),
  notifications: SEED_NOTIFS.map((n) => ({ ...n })),
  debts: SEED_DEBTS.map((d) => ({ ...d })),
  templates: TEMPLATES.map((t) => ({ ...t })),
  subscriptions: SEED_SUBS.map((s) => ({ ...s })),
  blockedOtp: 2,
  settings: { appLock: true, hideOnOpen: false, autoSync: true },
  profile: { name: 'Raka Pratama', incomeTarget: 8400000, savingsTarget: 20, emergencyTarget: 15000000, emergencyCurrent: 6200000 },
  budget: { salary: 8400000, savingsPct: 20, payday: 25, limits: { ...BUDGET_LIMITS } },
  lastSync: 'Hari ini · 09:41',
  syncing: false,
  sheet: null,
  modal: null
};

/* ============================== HELPERS ============================== */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => 'Rp ' + Math.round(Math.abs(n)).toLocaleString('id-ID');
const fmtSigned = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(n);
const fmtCompact = (n) => {
  const a = Math.abs(n);
  if (a >= 1e9) return (n / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 2 }) + ' M';
  if (a >= 1e6) return (n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 2 }) + ' jt';
  if (a >= 1e3) return (n / 1e3).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' rb';
  return String(n);
};
const nowTime = () => new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':');

function getTx(id) { return state.transactions.find((t) => t.id === id); }
function getNotif(id) { return state.notifications.find((n) => n.id === id); }
function getAccount(id) { return state.accounts.find((a) => a.id === id); }
function getDebt(id) { return state.debts.find((d) => d.id === id); }
function accountName(id) { return id === 'later' || !id ? 'Diatur nanti' : (getAccount(id)?.name || 'Akun'); }
function catInfo(t) { return CATS[t.category] || CATS.lainnya; }
function totalBalance() { return state.accounts.reduce((s, a) => s + a.balance, 0); }
function budgetTotal() { return Object.values(state.budget.limits).reduce((a, b) => a + b, 0); }
function txOfMonth() { return state.transactions.filter((t) => (t.daysAgo ?? 0) < 30); }
function monthExpense() { return txOfMonth().filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0); }
function monthIncome() { return txOfMonth().filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0); }
function spentForCat(key) {
  return txOfMonth().filter((t) => t.type === 'expense' && t.category === key).reduce((s, t) => s + t.amount, 0);
}
function budgetSpentTotal() { return BUDGET_KEYS.reduce((s, k) => s + spentForCat(k), 0); }
function budgetPct() { return Math.min(100, Math.round((budgetSpentTotal() / Math.max(1, budgetTotal())) * 100)); }
function debtOutstanding(d) { return Math.max(0, d.total - d.paid); }
function debtTotals() {
  let hutang = 0, piutang = 0;
  state.debts.forEach((d) => { if (d.direction === 'piutang') piutang += debtOutstanding(d); else hutang += debtOutstanding(d); });
  return { hutang, piutang };
}
function isTransfer(t) { return t.type === 'transfer'; }
function transferRoute(t) { return `${accountName(t.account)} → ${accountName(t.toAccount)}`; }
function accountTx(id) { return state.transactions.filter((t) => t.account === id || t.toAccount === id || (id === 'none' && (!t.account || t.account === 'later'))); }
function toDateInput(iso) { return iso; }
function txInWindow(tx, from, to) { const d = tx.daysAgo ?? 0; return d >= from && d < to; }
/* Tanggal transaksi diturunkan dari daysAgo agar kalender & data seed selalu sinkron. */
function txDate(tx) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - (tx.daysAgo ?? 0));
  return d;
}
function sumFlow(list, type) { return list.filter((t) => t.type === type).reduce((s, t) => s + t.amount, 0); }
/* Kategori pengeluaran nyata: transfer & pemasukan tidak pernah dihitung belanja. */
function spendingByCat(list) {
  const out = {};
  list.forEach((t) => {
    if (t.type !== 'expense') return;
    out[t.category] = (out[t.category] || 0) + t.amount;
  });
  return out;
}
function greetingWord() {
  const h = new Date().getHours();
  return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam';
}

/* ============================== THEME ============================== */
function applyTheme() {
  const el = $('#phoneScreen');
  if (!el) return;
  el.dataset.theme = state.theme;
  el.dataset.skin = state.skin || 'wabi';
  el.dataset.dock = state.dockFeel || 'rajo';
  el.dataset.android = String(state.android >= 13 ? 13 : state.android >= 12 ? 12 : 11);
  el.dataset.card = state.cardDesign || 'kaca';
  const a = ACCENTS[state.accent] || ACCENTS.moss;
  el.style.setProperty('--accent', a.color);
  el.style.setProperty('--accent-rgb', a.rgb);
  el.style.setProperty('--accent-deep', a.deep);
  el.style.setProperty('--accent-2', a.color2);
  el.style.setProperty('--accent-2-rgb', a.rgb2);
  const phone = $('#phone');
  if (phone) phone.style.setProperty('--accent-rgb', a.rgb);
  $$('.android-btn').forEach((b) => b.classList.toggle('on', Number(b.dataset.android) === state.android));
  $$('.card-design-btn').forEach((b) => {
    const on = b.dataset.design === (state.cardDesign || 'kaca');
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
}

/* ============================== TOAST ============================== */
let toastTimer = null;
function showToast(message, kind = 'ok') {
  const root = $('#toastRoot');
  if (!root) return;
  clearTimeout(toastTimer);
  root.innerHTML = `<div class="toast">${icon(kind === 'ok' ? 'check' : 'info')}<span>${esc(message)}</span></div>`;
  toastTimer = setTimeout(() => {
    const t = root.querySelector('.toast');
    if (t) t.classList.add('out');
    setTimeout(() => { if (root.querySelector('.toast.out')) root.innerHTML = ''; }, 320);
  }, 2400);
}

/* ============================== EFFECTS ============================== */
function applyTxEffect(tx, dir = 1) {
  if (!tx) return;
  if (tx.type === 'transfer') {
    const src = getAccount(tx.account);
    const dst = getAccount(tx.toAccount);
    if (src) src.balance -= dir * tx.amount;
    if (dst) dst.balance += dir * tx.amount;
    return;
  }
  if (tx.account && tx.account !== 'later') {
    const acc = getAccount(tx.account);
    if (acc) acc.balance += dir * (tx.type === 'income' ? tx.amount : -tx.amount);
  }
  if (tx.debtId) {
    const debt = getDebt(tx.debtId);
    if (debt) debt.paid = Math.max(0, Math.min(debt.total, debt.paid + dir * tx.amount));
  }
}

function addTransaction(input) {
  const tx = {
    id: 't' + Date.now() + Math.floor(Math.random() * 1000),
    day: 'today',
    time: 'Baru saja',
    note: '',
    ...input
  };
  state.transactions.unshift(tx);
  applyTxEffect(tx, 1);
  return tx;
}