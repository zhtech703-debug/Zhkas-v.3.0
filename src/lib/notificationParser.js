/**
 * Parser notifikasi bank/e-wallet (inspirasi aol-mobile, ditulis ulang).
 * Konservatif: hanya sumber finance yang dikenali, butuh nominal jelas,
 * dan hasilnya MASUK ANTRIAN REVIEW (tidak auto-simpan).
 */

const SOURCE_RULES = [
  { key: "bca", label: "BCA", packages: ["com.bca"], senders: ["bca"], account: "BCA" },
  { key: "bri", label: "BRI", packages: ["bri.mobile", "com.bri", "id.co.bri"], senders: ["bri", "brimo"], account: "BRI" },
  { key: "bni", label: "BNI", packages: ["com.bni"], senders: ["bni"], account: "BNI" },
  { key: "mandiri", label: "Mandiri", packages: ["com.bankmandiri", "mandiri"], senders: ["mandiri", "livin"], account: "Mandiri" },
  { key: "bsi", label: "BSI", packages: ["co.id.bankbsi", "bsi"], senders: ["bsi", "bsm"], account: "BSI" },
  { key: "cimb", label: "CIMB", packages: ["id.co.cimbniaga"], senders: ["cimb", "octo"], account: "CIMB" },
  { key: "permata", label: "Permata", packages: ["com.permata"], senders: ["permata"], account: "Permata" },
  { key: "jago", label: "Jago", packages: ["com.jago"], senders: ["jago"], account: "Jago" },
  { key: "seabank", label: "SeaBank", packages: ["com.seabank"], senders: ["seabank"], account: "SeaBank" },
  { key: "gopay", label: "GoPay", packages: ["com.gojek.gopay", "com.gojek.gopaymerchant", "com.gopay"], senders: ["gopay", "gojek"], account: "GoPay" },
  { key: "ovo", label: "OVO", packages: ["ovo.id"], senders: ["ovo"], account: "OVO" },
  { key: "dana", label: "DANA", packages: ["id.dana"], senders: ["dana"], account: "DANA" },
  { key: "shopeepay", label: "ShopeePay", packages: ["com.shopee.id"], senders: ["shopeepay", "shopee"], account: "ShopeePay" },
];

const EXPENSE_RE = /\b(pembayaran|pembelian|berhasil\s+bayar|bayar|debit|didebit|terdebit|purchase|paid|payment|transfer\s+ke|kirim\s+uang|tarik\s+tunai|belanja|qr(?:is)?\s*bayar)\b/i;
const INCOME_RE = /\b(terima|menerima|uang\s+masuk|masuk\s+rekening|kredit|dikredit|credit|refund|cashback\s+diterima|top\s*up\s+diterima|saldo\s+masuk)\b/i;
const TRANSFER_SELF_RE = /\b(transfer\s+antar|pindah\s+dana|ke\s+rekening\s+sendiri|dari\s+rekening\s+sendiri)\b/i;
const PROMO_RE = /\b(promo|diskon|cashback\s+hingga|voucher|ajak\s+teman|undang|bonus\s+spesial|nikmati)\b/i;

function normalizeText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function detectSource({ packageName = "", title = "", text = "" }) {
  const pkg = normalizeText(packageName).toLowerCase();
  const hay = `${normalizeText(title)} ${normalizeText(text)}`.toLowerCase();
  for (const rule of SOURCE_RULES) {
    if (rule.packages.some((p) => pkg.includes(p))) return rule;
    if (rule.senders.some((s) => hay.includes(s))) return rule;
  }
  return null;
}

function parseAmount(text) {
  const s = String(text || "");
  const rp = s.match(/(?:rp|idr)\s*([0-9]{1,3}(?:[.,][0-9]{3})+(?:[.,][0-9]{2})?|[0-9]+(?:[.,][0-9]{2})?)/i);
  const raw = rp ? rp[1] : (s.match(/([0-9]{1,3}(?:[.,][0-9]{3})+(?:[.,][0-9]{2})?)/) || [])[1];
  if (!raw) return 0;
  let n = raw;
  if (/,\d{2}$/.test(n) && /\./.test(n)) n = n.replace(/\./g, "").replace(/,\d{2}$/, "");
  else if (/\.\d{2}$/.test(n) && /,/.test(n)) n = n.replace(/,/g, "").replace(/\.\d{2}$/, "");
  else n = n.replace(/[.,](?=\d{3}(\D|$))/g, "").replace(/[.,]\d{2}$/, "");
  const amount = Math.round(Number(n.replace(/[^\d]/g, "")) || 0);
  if (amount < 100 || amount > 2000000000) return 0;
  return amount;
}

function parseMerchant(text) {
  const s = normalizeText(text);
  const patterns = [
    /(?:di|ke|merchant|tujuan|to)\s*[:\-]?\s*([A-Za-z0-9][A-Za-z0-9 .&'()\-]{2,40})/i,
    /(?:pembayaran|pembelian|bayar)\s+(?:di\s+)?([A-Za-z0-9][A-Za-z0-9 .&'()\-]{2,40})/i,
  ];
  for (const re of patterns) {
    const m = s.match(re);
    if (m) {
      const name = m[1].replace(/\s+(sebesar|senilai|rp|idr|berhasil|sukses).*/i, "").trim();
      if (name && name.length >= 3 && !/^(rp|idr|\d+)$/i.test(name)) return name.slice(0, 48);
    }
  }
  return "";
}

function detectDirection(text) {
  const s = String(text || "");
  const out = EXPENSE_RE.test(s);
  const inc = INCOME_RE.test(s);
  if (out && !inc) return "expense";
  if (inc && !out) return "income";
  return null;
}

export function parseFinanceNotification(input = {}) {
  const title = normalizeText(input.title);
  const text = normalizeText(input.text || input.body || input.message);
  const packageName = normalizeText(input.packageName || input.package || "");
  const postedAt = input.postedAt || input.time || new Date().toISOString();
  const combined = `${title} ${text}`.trim();
  if (!combined) return null;

  const source = detectSource({ packageName, title, text });
  if (!source) return null;
  if (PROMO_RE.test(combined) && !EXPENSE_RE.test(combined) && !INCOME_RE.test(combined)) return null;
  if (TRANSFER_SELF_RE.test(combined)) return null;

  const direction = detectDirection(combined);
  if (!direction) return null;
  const amount = parseAmount(combined);
  if (!amount) return null;

  const merchant = parseMerchant(combined);
  const name = merchant || (direction === "income" ? `Pemasukan ${source.label}` : `Pembayaran ${source.label}`);
  return {
    id: String(input.id || `${packageName}|${postedAt}|${amount}|${direction}`),
    sourceKey: source.key,
    sourceLabel: source.label,
    account: source.account,
    direction,
    amount,
    merchant,
    name,
    title,
    text,
    packageName,
    postedAt,
    raw: combined.slice(0, 280),
  };
}

export function parseNotificationBatch(items = []) {
  const out = [];
  const seen = new Set();
  for (const item of Array.isArray(items) ? items : []) {
    const parsed = parseFinanceNotification(item);
    if (!parsed) continue;
    const key = `${parsed.sourceKey}|${parsed.direction}|${parsed.amount}|${parsed.name.toLowerCase()}|${String(parsed.postedAt).slice(0, 16)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(parsed);
  }
  return out;
}

export const NOTIFICATION_SOURCES = SOURCE_RULES.map(({ key, label, account }) => ({ key, label, account }));
