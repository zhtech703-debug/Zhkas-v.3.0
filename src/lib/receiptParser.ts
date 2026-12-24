// @ts-nocheck -- ported 1:1 from the production ZhKas receipt parser (plain JS); typed refactor tracked separately.
/**
 * Parser teks struk / bukti transfer Indonesia (tanpa dependensi jaringan).
 * Dipindahkan dari parser yang sudah teruji di ZhKas sebelumnya; dipakai
 * bersama OCR ML Kit on-device untuk mengisi form transaksi.
 *
 * Hasil parse berisi nominal, merchant, tanggal, kategori, item, dan metadata.
 */

function normalizeNumber(raw) {
  if (!raw) return 0;
  let s = String(raw).trim().toLowerCase();
  s = s.replace(/rp/g, '').replace(/\s/g, '');
  if (/,(\d{2})$/.test(s) && /\./.test(s)) {
    s = s.replace(/\./g, '').replace(/,\d{2}$/, '');
  } else {
    s = s.replace(/[.,](?=\d{3}(\D|$))/g, '');
    s = s.replace(/[.,]\d{2}$/, '');
  }
  const digits = s.replace(/[^\d]/g, '');
  if (!digits) return 0;
  return Number(digits);
}

function parseDate(text) {
  const patterns = [
    /\b(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})\b/,
    /\b(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})\b/,
    /\b(\d{1,2})\s+(jan|feb|mar|apr|mei|may|jun|jul|agu|aug|sep|okt|oct|nov|des|dec)\w*[\s,]+(\d{2,4})\b/i,
    // Gaya AS pada screenshot/email belanja online: "Des 15, 2026".
    /\b(jan|feb|mar|apr|mei|may|jun|jul|agu|aug|sep|okt|oct|nov|des|dec)\w*\s+(\d{1,2}),?\s+(\d{4})\b/i,
  ];
  const months = {jan:1,feb:2,mar:3,apr:4,mei:5,may:5,jun:6,jul:7,agu:8,aug:8,sep:9,okt:10,oct:10,nov:11,des:12,dec:12};
  for (const re of patterns) {
    const m = text.match(re);
    if (!m) continue;
    let y, mo, d;
    if (m[1].length === 4) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if (isNaN(Number(m[1]))) { mo = months[String(m[1]).slice(0,3).toLowerCase()] || 0; d = +m[2]; y = +m[3]; }
    else if (isNaN(Number(m[2]))) { d = +m[1]; mo = months[String(m[2]).slice(0,3).toLowerCase()] || 0; y = +m[3]; if (y < 100) y += 2000; }
    else { d = +m[1]; mo = +m[2]; y = +m[3]; if (y < 100) y += 2000; }
    if (y >= 2000 && y <= 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      const dt = new Date(y, mo - 1, d, 12, 0, 0);
      if (!Number.isNaN(dt.getTime())) return dt;
    }
  }
  return null;
}

function parseAmount(text) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const candidates = [];
  // Frasa total yang dipakai berbagai sumber: struk toko/SPBU ("TOTAL"),
  // mutasi bank ("Nominal Transfer", "Jumlah Transfer"), dan belanja online
  // ("Total Harga", "Total Belanja", "Total Pembayaran"). Skor dibuat
  // bertingkat supaya nominal transfer menang dari total yang sudah termasuk
  // biaya admin, dan TOTAL selalu menang dari TUNAI serta SUBTOTAL.
  const totalRe = /(grand\s*total|total\s*(?:transfer|dikirim|kirim|harga|belanja|pembayaran|tagihan|bayar|semua|transaksi)?|jumlah\s*(?:transfer|dikirim|kirim|dibayar|bayar|tagihan|harga|pembayaran|transaksi)?|nominal\s*(?:transfer|dikirim|kirim|diterima|pembayaran|bayar|transaksi|top\s*up)?|nilai\s*(?:transfer|transaksi)?|amount|tagihan|tunai|cash|debit|kredit|subtotal|sub\s*total)\s*[:=]?\s*(rp\.?\s*)?([0-9][0-9., \t]{2,})/i;
  for (const line of lines) {
    const m = line.match(totalRe);
    if (m) {
      const n = normalizeNumber(m[3]);
      if (n < 100 || n > 1000000000) continue;
      const label = m[1].toLowerCase().replace(/\s+/g, ' ').trim();
      let score = 120;
      if (/^(nominal|jumlah|nilai)\b/.test(label) && /(transfer|dikirim|kirim|diterima|pembayaran|bayar|transaksi|top\s*up)/.test(label)) {
        score = 155;
      } else if (/^(nominal|jumlah|nilai)\b/.test(label)) {
        score = 145;
      } else if (/^(grand\s*total|total\s*(transfer|dikirim|kirim|harga|belanja|pembayaran|tagihan|bayar|semua|transaksi))\b/.test(label)) {
        score = 140;
      } else if (/^(total|jumlah)\b/.test(label)) {
        score = 130;
      } else if (/tunai|cash|debit|kredit/.test(label)) {
        score = 110;
      }
      candidates.push({ n, score });
    }
  }
  // Score line containing words that typically appear next to totals,
  // even if OCR slightly garbles the word (e.g., "TOAL" -> "TOTAL")
  function computeTotalScore(line: string): number {
    const lowered = line.toLowerCase().trim();
    let score = 0;
    // Direct total keywords
    const totalKeywords = ['total', 'grand total', 'subtotal', 'bayar', 'jual', 'beli', 'cash', 'tunai'];
    for (const kw of totalKeywords) {
      if (lowed.includes(kw)) { score += 30; }
    }
    // Fuzzy: if line contains at least 3 chars that overlap with 'total'
    const overlap = totalKeywords.filter(kw => lowered.includes(kw.substring(0, Math.min(3, kw.length))));
    if (overlap.length >= 2) score += 20;
    // Numbers with format Rp. xxx.xxx or Rp xxx,xxx or just digits 3+ often indicate totals
    if (/[0-9]{3,}/.test(lowered)) score += 10;
    return score;
  }

  const moneyRe = /(rp\s*)?([0-9]{1,3}(?:[., \t][0-9]{3})+(?:[.,]\d{2})?|[0-9]{4,})/gi;
  let m;
  const allText = String(text || '');
  while ((m = moneyRe.exec(allText))) {
    const rawNum = m[2];
    const n = normalizeNumber(rawNum);
    if (n < 500 || n > 1000000000) continue;
    let score = n > 100000 ? 8 : 2;
    // Uang kembali bukan total belanja; turunkan skornya.
    const lineStart = allText.lastIndexOf('\n', m.index) + 1;
    const lineEnd = allText.indexOf('\n', m.index);
    const line = allText.slice(lineStart, lineEnd < 0 ? undefined : lineEnd);
    if (/kembali|change/i.test(line)) score -= 5;
    // Nomor struk/ref/invoice (mis. "No. 1507507/KSR/..." / "Ref: 123456")
    // bukan nominal uang. Tandanya: ada label No/Ref/Invoice/Order/ID, atau
    // angka menempel pada garis miring/kode alfanumerik.
    const hasMoneyShape = /[.,]/.test(rawNum) || /rp/i.test(m[1] || '');
    const refLine = /\b(no\.?|ref|invoice|order|id|kode|struk|receipt|nota|bill|transaksi|trx)\b/i.test(line) && /[\/A-Z]/.test(line);
    const numStart = m.index - lineStart + (m[0].length - rawNum.length);
    const before = line[numStart - 1] || '';
    const after = line[numStart + rawNum.length] || '';
    const beforeIsRp = /[pP]/.test(before) && /[rR]/.test(line[numStart - 2] || '');
    const gluedToCode = before === '/' || after === '/' || (/[A-Z]/i.test(after)) || (/[A-Z]/i.test(before) && !beforeIsRp);
    // Angka polos yang nempel ke huruf/kode (mis. "260909K98G90CY") adalah nomor referensi, bukan uang.
    if (!hasMoneyShape && (refLine || gluedToCode)) continue;
    candidates.push({ n, score });
  }
  if (!candidates.length) return 0;
  const topScore = Math.max(...candidates.map((c) => c.score));
  const top = candidates.filter((c) => c.score === topScore);
  // OCR sering salah membaca satu digit pada angka yang tercetak berulang
  // (mis. total 240.000 terbaca 240.003 di salah satu baris). Bila beberapa
  // kandidat skor-tertinggi hampir sama, pilih nilai yang paling sering
  // muncul — nominal asli biasanya tercetak di total dan baris pembayaran.
  const groups = [];
  for (const c of top) {
    const tolerance = Math.max(1, Math.round(c.n * 0.002));
    const group = groups.find((g) => Math.abs(g.value - c.n) <= tolerance);
    if (group) {
      group.count += 1;
    } else {
      groups.push({ value: c.n, count: 1 });
    }
  }
  groups.sort((a, b) => b.count - a.count || b.value - a.value);
  return groups[0].value;
}

function parseMerchant(text) {
  const rawLines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const lines = rawLines.map((l) => l.replace(/[^\p{L}\p{N}\s&.'\-]/gu, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
  // Header toko/minimarket bisa memuat kode cabang 5 digit
  // ("ALFAMART 01234"). Ambil lebih dulu supaya tidak dianggap nomor struk.
  // SPBU tidak diambil di sini: nominal/petugas/nozzle SPBU diambil lewat
  // metadata.store dan test lama mengharapkan name kosong untuk SPBU.
  for (const rawLine of rawLines) {
    if (/^\s*(?:alfamart|indomaret|alfamidi|superindo|hypermart|transmart|lotte\s*mart|carrefour|yogya|borma)\b/i.test(rawLine)) {
      return rawLine.replace(/\s+/g, ' ').trim().slice(0, 60);
    }
  }
  // Nama retail (Indomaret/Alfamart/dll) SENGAJA tidak di-skip: pada struk
  // toko/minimarket nama merchant itulah yang menjadi nama transaksi.
  // Yang di-skip hanya nama bank/platform (screenshot) supaya fallback
  // tidak berhenti di judul aplikasi.
  const skip = /^(struk|receipt|nota|invoice|bon|kasir|cashier|no\.|telp|phone|alamat|jl\.|jalan|tanggal|date|waktu|time|npwp|www\.|http|terima kasih|thank|bukti|transfer|berhasil|sukses|bank|bsi|bca|bri|bni|mandiri|cimb|muamalat|permata|danamon|ocbc|btpn|seabank|sea bank|neo|krom|jago|jenius|blu|superbank|raya|dana|gopay|ovo|linkaja|shopeepay|shopee pay|spbu|pertamina|shell|vivo|bp|tokopedia|shopee|bukalapak|lazada|blibli|baris|qty|pcs|total|subtotal|kembali|tunai|cash|debit|kredit)/i;
  // Label penerima yang dipakai bank/e-wallet: BSI/BNI/Mandiri "Nama
  // Penerima", BCA "Transfer ke", DANA/ShopeePay "Kirim ke", dll.
  const recipientLabels = String.raw`(?:nama\s*penerima(?:\s*dana)?|penerima(?:\s*dana)?|nama\s*pemilik\s*rekening|pemilik\s*rekening|nama\s*tujuan|tujuan(?:\s*transfer)?|transfer\s*ke|kirim\s*(?:uang|dana)?\s*ke|ke|kepada|atas\s*nama|a\s*\/\s*n|nama|merchant|toko|nama\s*toko)`;
  const labelRe = new RegExp(`^${recipientLabels}\\s*[:=\\-]\\s*(.+)$`, 'i');
  const labelOnlyRe = new RegExp(`^${recipientLabels}$`, 'i');
  const labelSpaceRe = new RegExp(`^${recipientLabels}\\s+(.+)$`, 'i');
  const labelStartRe = /^(nama\s*penerima(?:\s*dana)?|penerima(?:\s*dana)?|nama\s*tujuan|tujuan(?:\s*transfer)?|transfer\s*ke|kirim\s*(?:uang|dana)?\s*ke)\b/i;

  // 1) "Label: value" on same line.
  for (const line of lines) {
    const m = line.match(labelRe);
    if (!m) continue;
    const val = cleanRecipientValue(m[1]);
    if (isValidRecipient(val)) return val;
  }

  // 1b) "Label value" tanpa titik dua, gaya mutasi BSI/BCA: "Nama Penerima
  // Khalil Finanda" / "Transfer ke Budi". Tanpa aturan ini, baris judul
  // seperti "Transaksi Berhasil" yang terpilih sebagai nama.
  for (const line of lines) {
    const m = line.match(labelSpaceRe);
    if (!m) continue;
    const val = cleanRecipientValue(m[1]);
    if (isValidRecipient(val)) return val;
  }

  // 2) Label line then value line(s). Lewati baris bank/nomor rekening di
  // antaranya (mis. "Transfer ke" -> "BNI" -> "1234567890" -> nama).
  for (let i = 0; i < lines.length - 1; i++) {
    if (!labelOnlyRe.test(lines[i])) continue;
    const val = pickRecipient(lines, i + 1);
    if (val) return val;
  }

  // 3) BYOND/BSI style: value line then "Nama Penerima ..." label line.
  for (let i = 0; i < lines.length - 1; i++) {
    if (!labelStartRe.test(lines[i + 1])) continue;
    const val = cleanRecipientValue(lines[i]);
    if (!isValidRecipient(val)) continue;
    return val;
  }

  // 4) Fallback.
  for (const line of lines.slice(0, 12)) {
    if (line.length < 3 || line.length > 48) continue;
    if (skip.test(line)) continue;
    if (/^(nama\s*pengirim|pengirim|sumber|dari\s*rek|rekening\s*(?:sumber|asal)|asal\s*dana|atas\s*nama|dari\s*bank)/i.test(line)) continue;
    if (looksLikeBankName(line) || looksLikeMetaName(line)) continue;
    if (/\bby\s+(bsi|bca|bri|bni|mandiri|blu|jago)\b/i.test(line)) continue;
    if (/^\d+[\/\-\.\s\d:]*$/.test(line)) continue;
    if (/^\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}\b/.test(line)) continue;
    if (/^\d{1,2}\s+(jan|feb|mar|apr|mei|may|jun|jul|agu|aug|sep|okt|oct|nov|des|dec)\w*\s+\d{2,4}\b/i.test(line)) continue;
    if (/^(jan|feb|mar|apr|mei|may|jun|jul|agu|aug|sep|okt|oct|nov|des|dec)\b/i.test(line)) continue;
    if (/^(pel\.|pelanggan|sales|member|customer|total|jumlah|subtotal|tax|ppn|diskon|disc|change|kembali|kenbali|kembalian|nominal|saldo|no\.?\s*ref|referensi|berita|catatan|rekening|bank|nama\s*penerima|penerima|produk|product|volume|harga|nozzle|petugas|liter|ongkir|pengiriman|metode|ringkasan)/i.test(line)) continue;
    // Baris jumlah/satuan ("1,00 PCS *", "2 PCS", "3 x 5.000") bukan nama
    // toko. Di struk yang terpotong, baris ini bisa muncul sebelum nama
    // produk sehingga dulu terpilih sebagai merchant ("1 00 PCS").
    if (/^[\d.,\s]+\s*(?:pcs|pc|fcs|unit|buah|item|pack|pck|bks|bungkus|dus|box|btl|botol|sachet|kg|gr|g|ml|l|ltr|liter)\b/i.test(line)) continue;
    if (/^[\d.,\s]+\s*[xX*]\s*[\d.,]+/.test(line)) continue;
    const letters = (line.match(/\p{L}/gu) || []).length;
    if (letters < 3) continue;
    // Fragmen sampah hasil crop (sisa latar di tepi kertas) sering lolos
    // sebagai baris pendek acak ("Wa A", "Nr 1 3 LIAN 122229"). Baris nama
    // asli punya kata-kata panjang dan tidak mengandung deretan angka
    // panjang (nomor struk) maupun label meta (Kasir/Pel./Sales/Member).
    if (/\d{5,}/.test(line)) continue;
    if (/\b(kasir|pel|pelanggan|sales|member|customer)\b/i.test(line)) continue;
    const alphaWords = line.split(/\s+/).filter((w) => /\p{L}/u.test(w));
    const longWords = alphaWords.filter((w) => (w.match(/\p{L}/gu) || []).length >= 3).length;
    if (longWords < Math.ceil(alphaWords.length / 2)) continue;
    // Baris item berkode (mis. "BRPBM4Y - BATERAI RAKKIPANDA ..."): kode
    // item di depan bukan bagian nama barang/toko.
    const codePrefixed = line.match(/^(\S{4,})\s+[-–]\s+(.+)$/);
    if (codePrefixed && /\d/.test(codePrefixed[1]) && /[A-Za-z]/.test(codePrefixed[1])) {
      return codePrefixed[2].trim();
    }
    return line;
  }
  return '';
}

function parseNote(text) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  for (const line of lines) {
    const m = line.match(/^(berita|catatan|keterangan|deskripsi|pesan)\s*[:\-]\s*(.+)$/i);
    if (m && m[2].trim().length >= 2) return m[2].trim().slice(0, 120);
  }
  // "Catatan pinjaman" (no colon)
  for (const line of lines) {
    const m = line.match(/^(berita|catatan|keterangan|deskripsi|pesan)\s+(.+)$/i);
    if (m && m[2].trim().length >= 2 && !/^(transfer|penerima|tujuan|sumber)$/i.test(m[2].trim())) return m[2].trim().slice(0, 120);
  }
  for (let i = 0; i < lines.length - 1; i++) {
    if (/^(berita|catatan|keterangan|deskripsi|pesan)$/i.test(lines[i])) {
      const val = lines[i + 1].trim();
      if (val.length >= 2 && !/^(nominal|tanggal|penerima|tujuan|bank|no\.?\s*ref|referensi)$/i.test(val)) return val.slice(0, 120);
    }
  }
  return '';
}

// --- Parser terstruktur (port dari receipt_scanner.py: parse_receipt_text) ---
// Skema mengikuti ReceiptData python, dengan categoryKey dipetakan ke kunci
// kategori aplikasi (src/data.js categoryMeta). Field lama
// {amount, date, name, note} tetap dipertahankan untuk kompatibilitas.

const RECEIPT_TYPE_KEYWORDS = {
  spbu: ["pertamina", "spbu", "shell", "bp-akr", "vivo", "pertalite", "pertamax", "solar", "biosolar", "dexlite", "pertamina dex", "liter", "ltr", "pompa", "nozzle", "bbm", "v-power", "revvo"],
  bank: ["bca", "bri", "mandiri", "bni", "bsi", "cimb", "danamon", "permata", "btn", "bank jago", "seabank", "sea bank", "neo bank", "bank neo commerce", "neo commerce", "krom bank", "krom", "ocbc", "panin", "maybank", "mega", "transfer", "tarik tunai", "setor tunai", "pembayaran", "top up", "briva", "virtual account", "bi-fast", "bifast", "qris", "edc", "atm", "no. ref", "no ref", "referensi", "biaya admin", "saldo", "gopay", "ovo", "dana", "shopeepay", "shopee pay", "linkaja", "livin", "brimo", "wondr", "byond", "bank aceh"],
  // "ppn/tunai/kembali" sengaja dikeluarkan dari daftar supermarket
  // (penyimpangan dari python): itu kata pembayaran generik yang muncul
  // di semua jenis struk dan membuat restoran selalu kalah skor.
  // "shopee" ditambahkan untuk struk titik pickup/online.
  supermarket: ["indomaret", "alfamart", "alfamidi", "superindo", "hypermart", "transmart", "lotte mart", "lottemart", "carrefour", "hero", "ranch market", "farmers market", "lawson", "circle k", "familymart", "yogya", "borma", "tiptop", "hari hari", "naga swalayan", "swalayan", "minimarket", "supermarket", "toko", "mart", "shopee"],
  restoran: ["restoran", "resto", "cafe", "kafe", "coffee", "kopi", "warung", "kedai", "bakery", "bistro", "kfc", "mcdonald", "hokben", "solaria", "starbucks", "janji jiwa", "fore", "mixue", "gacoan", "pb1", "service charge", "dine in", "take away", "meja", "table"],
};

const RECEIPT_CATEGORY = {
  supermarket: { label: "Belanja Harian", key: "belanja" },
  spbu: { label: "Transportasi & BBM", key: "transport" },
  bank: { label: "Transfer & Perbankan", key: "lainnya" },
  restoran: { label: "Makanan & Minuman", key: "makan" },
  lainnya: { label: "Belanja Lainnya", key: "lainnya" },
};

// Referensi bank/e-wallet Indonesia. Dipakai untuk mengenali penerbit resi
// (metadata.bankName), memilih nominal yang benar, dan menjaga nama bank
// tidak terbaca sebagai nama penerima. Format baru cukup ditambahkan di sini.
const BANK_PROFILES = [
  { key: "bca", label: "BCA", aliases: ["bca", "bank central asia", "mybca", "bca mobile"] },
  { key: "bsi", label: "BSI", aliases: ["bsi", "bank syariah indonesia", "byond by bsi", "byond"] },
  { key: "bni", label: "BNI", aliases: ["bni", "bank negara indonesia", "wondr by bni", "wondr"] },
  { key: "bri", label: "BRI", aliases: ["bri", "bank rakyat indonesia", "brimo", "briva"] },
  { key: "mandiri", label: "Mandiri", aliases: ["mandiri", "bank mandiri", "livin by mandiri", "livin"] },
  { key: "neo", label: "Neo Bank", aliases: ["neo bank", "bank neo commerce", "neo commerce", "neo+"], weakAliases: ["neo"] },
  { key: "krom", label: "Krom Bank", aliases: ["krom bank", "krom"] },
  { key: "shopeepay", label: "ShopeePay", aliases: ["shopeepay", "shopee pay"] },
  { key: "seabank", label: "SeaBank", aliases: ["seabank", "sea bank"] },
  { key: "dana", label: "DANA", aliases: ["dana"] },
  { key: "bankaceh", label: "Bank Aceh", aliases: ["bank aceh", "action bank aceh", "bank aceh syariah"], weakAliases: ["aceh"] },
  { key: "gopay", label: "GoPay", aliases: ["gopay", "go pay"] },
  { key: "ovo", label: "OVO", aliases: ["ovo"] },
  { key: "linkaja", label: "LinkAja", aliases: ["linkaja", "link aja"] },
  { key: "jago", label: "Bank Jago", aliases: ["bank jago", "jago"] },
];

// Nama toko yang sering muncul di struk belanja. Dipakai untuk menormalkan
// nama merchant (mis. "ALFAMART 01234" -> "Alfamart") tanpa mengubah item.
const STORE_PROFILES = [
  { key: "alfamart", label: "Alfamart", re: /\balfamart\b/i },
  { key: "indomaret", label: "Indomaret", re: /\bindomaret\b/i },
  { key: "alfamidi", label: "Alfamidi", re: /\balfamidi\b/i },
  { key: "spbu", label: "SPBU", re: /\bspbu\b/i },
  { key: "superindo", label: "Superindo", re: /\bsuperindo\b/i },
  { key: "hypermart", label: "Hypermart", re: /\bhypermart\b/i },
];

const BANK_NAME_WORDS = /^(bank|action|bca|bsi|bni|bri|mandiri|cimb|permata|danamon|btn|ocbc|panin|maybank|mega|muamalat|bukopin|sinarmas|commonwealth|jago|seabank|sea bank|neo|krom|dana|gopay|ovo|linkaja|jenius|blu|superbank|raya|aceh|shopeepay|shopee pay)\b/i;
const META_NAME_WORDS = /^(transfer|berhasil|sukses|status|tanggal|date|waktu|time|nominal|jumlah|total|subtotal|biaya|admin|fee|saldo|sumber|rekening|tujuan|pengirim|penerima|asal|dari|akun|no\.?|ref|referensi|kode|id|transaksi|metode|jenis|catatan|berita|pesan|bukti|invoice|order|struk|nota|kasir|cashier|pelanggan|sales|member|customer|produk|harga|qty|volume|liter|nozzle|petugas|pembayaran|bayar|tunai|debit|kredit|kembali|diskon|ppn|pajak|tax|ongkir|pengiriman|alamat|telp|phone|www|http|poin|reward|promo|nama)\b/i;

function looksLikeBankName(value) {
  return BANK_NAME_WORDS.test(String(value || "").trim());
}

function looksLikeMetaName(value) {
  return META_NAME_WORDS.test(String(value || "").trim());
}

function cleanRecipientValue(value) {
  let v = String(value || "").replace(/\s+/g, " ").trim();
  v = v.replace(/^[\d*\-.]{6,}\s+/, "");
  v = v.replace(/\s+[\d*\-.]{6,}$/, "");
  return v.trim();
}

function isValidRecipient(value) {
  const v = cleanRecipientValue(value);
  if (v.length < 3 || v.length > 60) return false;
  if (/^\d+$/.test(v)) return false;
  if (looksLikeBankName(v) || looksLikeMetaName(v)) return false;
  return (v.match(/\p{L}/gu) || []).length >= 3;
}

function pickRecipient(lines, start) {
  for (let i = start; i < lines.length && i < start + 4; i += 1) {
    const v = cleanRecipientValue(lines[i]);
    if (isValidRecipient(v)) return v;
  }
  return "";
}

function findBankProfile(text) {
  const lines = String(text || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const destRe = /\b(?:bank\s*tujuan|tujuan|penerima|ke\s*bank|kirim\s*ke|transfer\s*ke)\b/i;
  const matchLine = (line) => {
    const lower = line.toLowerCase();
    let weak = null;
    for (const profile of BANK_PROFILES) {
      for (const alias of profile.aliases || []) {
        if (kwPresent(lower, alias.toLowerCase())) return { profile, weak: false };
      }
      if (!weak) {
        for (const alias of profile.weakAliases || []) {
          if (kwPresent(lower, alias.toLowerCase())) weak = profile;
        }
      }
    }
    return weak ? { profile: weak, weak: true } : null;
  };
  // Utamakan judul aplikasi/header bank pada 3 baris pertama (m-BCA,
  // Wondr by BNI, Neo Bank, dst) supaya "Bank Tujuan : BCA" tidak dianggap
  // sebagai bank penerbit.
  for (const line of lines.slice(0, 3)) {
    if (destRe.test(line)) continue;
    const hit = matchLine(line);
    if (hit && !hit.weak) return hit.profile;
  }
  for (const line of lines) {
    if (destRe.test(line)) continue;
    const hit = matchLine(line);
    if (hit && !hit.weak) return hit.profile;
  }
  for (const line of lines) {
    if (destRe.test(line)) continue;
    const hit = matchLine(line);
    if (hit) return hit.profile;
  }
  return null;
}

function findStoreProfile(text) {
  const raw = String(text || "");
  for (const profile of STORE_PROFILES) {
    if (profile.re.test(raw)) return profile;
  }
  return null;
}

function normalizeAccountToken(raw) {
  const compact = String(raw || "").replace(/[\s-]/g, "").replace(/[\u2022\u00b7]/g, "*");
  if (compact.length < 6 || compact.length > 25) return null;
  if (!/^[0-9*xX]+$/.test(compact)) return null;
  if ((compact.match(/\d/g) || []).length < 3) return null;
  return compact;
}

function leadingAccountToken(rest) {
  const s = String(rest || "").trim();
  // Ambil deret digit/topeng/penghubung; nomor rekening 10-16 digit tidak
  // boleh terpotong oleh pengelompokan 2-6 digit.
  const m = s.match(/^[0-9*\u2022\u00b7xX][0-9*\u2022\u00b7xX\s-]{4,38}/);
  if (!m) return null;
  const token = m[0].replace(/[\s-]+$/, "");
  return normalizeAccountToken(token);
}

const DEST_ACCOUNT_LABELS = String.raw`(?:no(?:mor)?\.?\s*)?(?:rek(?:ening)?\.?(?:\s*(?:tujuan|penerima|penerimaan))?|akun\s*tujuan|va|virtual\s*account|tujuan(?:\s*transfer)?|ke\s*rek(?:ening)?)`;
const SOURCE_ACCOUNT_LABELS = String.raw`(?:dari\s*rek(?:ening)?|rek(?:ening)?\.?\s*(?:sumber|asal)|sumber(?:\s*dana)?|asal(?:\s*dana)?|akun\s*(?:sumber|asal)|pengirim|dari\s*akun)`;

function accountFromLabel(text, labels) {
  const lines = String(text || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const inlineRe = new RegExp(`^(?:${labels})\\s*[:=]?\\s*(.+)$`, "i");
  const onlyRe = new RegExp(`^(?:${labels})\\s*[:=]?$`, "i");
  for (const line of lines) {
    const m = line.match(inlineRe);
    if (!m) continue;
    const acc = leadingAccountToken(m[1]);
    if (acc) return acc;
  }
  for (let i = 0; i < lines.length - 1; i += 1) {
    if (!onlyRe.test(lines[i])) continue;
    for (let j = i + 1; j < Math.min(lines.length, i + 3); j += 1) {
      const acc = leadingAccountToken(lines[j]);
      if (acc) return acc;
    }
  }
  return null;
}

function extractDestinationAccount(text) {
  const fromLabel = accountFromLabel(text, DEST_ACCOUNT_LABELS);
  if (fromLabel) return fromLabel;
  const lines = String(text || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    const m = line.match(/(?:\u2022|\u00b7|\u00bb|\u203a|->|=>)\s*(.+)$/);
    if (!m) continue;
    if (/\b(?:sumber|asal|dari\s+rek|pengirim)\b/i.test(line)) continue;
    const acc = leadingAccountToken(m[1]);
    if (acc) return acc;
  }
  return null;
}

function extractSourceAccount(text) {
  return accountFromLabel(text, SOURCE_ACCOUNT_LABELS);
}

function extractSourceBank(text) {
  const lines = String(text || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const sourceRe = /\b(?:sumber|asal|dari\s+(?:bank|rekening|akun)|rek(?:ening)?\s*(?:sumber|asal)|pengirim|bank\s*(?:sumber|asal))\b/i;
  for (const line of lines) {
    if (!sourceRe.test(line)) continue;
    const profile = findBankProfile(line);
    if (profile) return profile.label;
  }
  return null;
}

function extractSenderName(text, recipientName) {
  const rawLines = String(text || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const lines = rawLines
    .map((l) => l.replace(/[^\p{L}\p{N}\s&.'\-]/gu, " ").replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const labels = String.raw`(?:nama\s*pengirim|pengirim(?:\s*dana)?|dari\s*rek(?:ening)?(?:\s*atas\s*nama)?|atas\s*nama\s*pengirim|sumber\s*dana|asal\s*dana|akun\s*pengirim|rek(?:ening)?\s*(?:sumber|asal)|dari)`;
  const inlineRe = new RegExp(`^(?:${labels})\\s*[:=]\\s*(.+)$`, "i");
  const inlineSpaceRe = new RegExp(`^(?:${labels})\\s+(.+)$`, "i");
  const onlyRe = new RegExp(`^(?:${labels})\\s*[:=]?$`, "i");
  for (const line of lines) {
    for (const re of [inlineRe, inlineSpaceRe]) {
      const m = line.match(re);
      if (!m) continue;
      const val = cleanRecipientValue(m[1]);
      if (isValidRecipient(val) && val !== recipientName) return val;
    }
  }
  for (let i = 0; i < lines.length - 1; i += 1) {
    if (!onlyRe.test(lines[i])) continue;
    const val = pickRecipient(lines, i + 1);
    if (val && val !== recipientName) return val;
  }
  // Beberapa aplikasi bank menaruh nama pengirim pada baris berawalan ":".
  for (const raw of rawLines) {
    const m = raw.match(/^:\s*([\p{L}][\p{L}\s.'-]{2,50})$/u);
    if (!m) continue;
    const val = cleanRecipientValue(m[1]);
    if (isValidRecipient(val) && val !== recipientName) return val;
  }
  return null;
}

function extractStoreDetails(text) {
  const lines = String(text || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const profile = findStoreProfile(text);
  const out = {};
  if (profile) {
    out.storeKey = profile.key;
    out.storeName = profile.label;
  }
  const branch = lines
    .map((line) => line.match(/^(alfamart|indomaret|alfamidi|spbu)\s+([0-9][0-9.\-]{1,15})\b/i))
    .find(Boolean);
  if (branch) out.storeBranch = branch[2];
  const addressLine = lines.find((line) => /^(?:alamat|jl\.?|jalan)\b/i.test(line));
  if (addressLine) {
    out.storeAddress = addressLine.replace(/^alamat\s*[:=]?\s*/i, "").slice(0, 120);
  }
  const cashierLine = lines.find((line) => /^kasir\s*[:=]?\s*\S/i.test(line));
  if (cashierLine) {
    const m = cashierLine.match(/^kasir\s*[:=]?\s*(.+)$/i);
    const val = (m?.[1] || "")
      .replace(/\s+\d{1,2}[:.]\d{2}(?:[:.]\d{2})?.*$/, "")
      .replace(/\s+/g, " ")
      .trim();
    if (val.length >= 2 && !/^\d+$/.test(val)) out.cashier = val.slice(0, 40);
  }
  const customerLine = lines.find((line) => /^(?:pel\.?|pelanggan|member|customer)\s*[:=]\s*\S/i.test(line));
  if (customerLine) {
    const m = customerLine.match(/^(?:pel\.?|pelanggan|member|customer)\s*[:=]\s*(.+)$/i);
    const val = (m?.[1] || "").replace(/\s+/g, " ").trim();
    if (val.length >= 2) out.customerName = val.slice(0, 60);
  }
  return out;
}

function extractNozzle(text) {
  const lines = String(text || "").split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/\bnoz(?:zle|el)\s*[:=#]?\s*(\d{1,2})\b/i);
    if (m) return Number(m[1]);
  }
  return null;
}

function extractAttendant(text) {
  const lines = String(text || "").split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/\b(?:petugas|operator|attendant)\s*[:=]?\s*([A-Za-z][A-Za-z .'-]{1,35})/i);
    if (!m) continue;
    const val = m[1]
      .split(/\b(?:nozzle|produk|harga|volume|total|no\.?)\b/i)[0]
      .replace(/\s+/g, " ")
      .trim();
    if (val.length >= 2) return val.slice(0, 40);
  }
  return null;
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const keywordReCache = new Map();
// Kata kunci dicocokkan dengan batas kata supaya "dana" tidak ikut
// terdeteksi di dalam "Sederhana"/"Finanda" (bug substring versi python).
function kwPresent(lower, kw) {
  let re = keywordReCache.get(kw);
  if (!re) {
    re = new RegExp(`(^|[^a-z])${escapeRegExp(kw)}([^a-z]|$)`);
    keywordReCache.set(kw, re);
  }
  return re.test(lower);
}

function detectReceiptType(text) {
  const lower = String(text || '').toLowerCase();
  const scores = { spbu: 0, bank: 0, supermarket: 0, restoran: 0 };
  for (const kw of RECEIPT_TYPE_KEYWORDS.spbu) if (kwPresent(lower, kw)) scores.spbu += 2;
  for (const kw of RECEIPT_TYPE_KEYWORDS.bank) if (kwPresent(lower, kw)) scores.bank += 2;
  for (const kw of RECEIPT_TYPE_KEYWORDS.supermarket) if (kwPresent(lower, kw)) scores.supermarket += 1;
  for (const kw of RECEIPT_TYPE_KEYWORDS.restoran) if (kwPresent(lower, kw)) scores.restoran += 1;
  if (["pertamina", "spbu", "pertalite", "pertamax", "dexlite", "shell"].some((k) => kwPresent(lower, k))) scores.spbu += 5;
  if (["transfer", "tarik tunai", "briva", "virtual account", "bi-fast", "resi atm"].some((k) => kwPresent(lower, k))) scores.bank += 5;
  if (["indomaret", "alfamart", "alfamidi", "superindo", "hypermart"].some((k) => kwPresent(lower, k))) scores.supermarket += 5;
  let best = "lainnya";
  let bestScore = 0;
  for (const t of ["spbu", "bank", "supermarket", "restoran"]) {
    if (scores[t] > bestScore) {
      best = t;
      bestScore = scores[t];
    }
  }
  return best;
}

function detectPaymentMethod(text) {
  const lower = String(text || '').toLowerCase();
  if (/\bqris\b/.test(lower)) return "QRIS";
  if (/\b(gopay|ovo|dana|shopeepay|linkaja)\b/.test(lower) || /e-wallet/.test(lower)) return "E-Wallet";
  if (/\b(transfer|kirim\s*ke|bi-fast|virtual\s+account)\b/.test(lower) || /\bva\b/.test(lower)) return "Transfer";
  if (/\b(debit|flazz|brizzi|e-money|tapcash)\b/.test(lower)) return "Debit";
  if (/\b(kredit|credit|visa|mastercard)\b/.test(lower)) return "Kredit";
  if (/\b(tunai|cash|kembali)\b/.test(lower)) return "Tunai";
  return "Lainnya";
}

function parseTimeId(text) {
  const m = String(text || '').match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)(?:[:.]([0-5]\d))?\b/);
  if (!m) return null;
  return `${String(Number(m[1])).padStart(2, "0")}:${m[2]}`;
}

// Nominal setelah label tertentu; kemunculan terakhir yang dipakai
// (seperti python). Persen opsional di antara label dan nominal
// dilewati ("PPN 10% 4.500" -> 4500, bukan 10).
function extractLabeledAmount(text, labels) {
  const re = new RegExp(
    `(?:${labels.join('|')})\\s*(?:\\d+(?:[.,]\\d+)?\\s*%)?\\s*[:=]?\\s*(?:rp\\.?\\s*)?[-\u2013]?\\s*([0-9][0-9.,]*)`,
    'gi',
  );
  const matches = [...String(text || '').matchAll(re)];
  if (!matches.length) return null;
  for (let i = matches.length - 1; i >= 0; i -= 1) {
    const v = normalizeNumber(matches[i][1]);
    if (v > 0) return v;
    if (v === 0) return 0;
  }
  return null;
}

function extractReferenceNumber(text) {
  const clean = String(text || '');
  const refLabel = String.raw`(?:no\.?\s*ref(?:erensi)?\.?|nomor\s*ref(?:erensi)?|ref(?:erensi)?(?:\.?\s*no\.?)?|no\.?\s*transaksi|nomor\s*transaksi|id\s*transaksi|transaction\s*id|trx\s*id|kode\s*(?:transaksi|referensi)|no\.?\s*jurnal|nomor\s*jurnal|no\.?\s*struk|nomor\s*struk|no\.?\s*nota|nomor\s*nota|no\.?\s*invoice|nomor\s*invoice|invoice(?:\s*(?:no|number|id))?|order\s*(?:id|no|number)|no\.?\s*order|rrn|trace\s*no|stan|no\.?\s*resi)`;
  const value = String.raw`((?=[A-Za-z0-9.\/-]*\d)[A-Za-z0-9][A-Za-z0-9.\/-]{3,39})`;
  const inlineRe = new RegExp(`(?:^|[^A-Za-z0-9])${refLabel}\\s*(?:[:=#]\\s*|\\s+)${value}`, 'i');
  const m = clean.match(inlineRe);
  if (m) return m[1].replace(/[.,]+$/, '');
  const lines = clean.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const onlyRe = new RegExp(`^(?:${refLabel})\\s*[:=#]?$`, 'i');
  const nextRe = new RegExp(`^${value}$`);
  for (let i = 0; i < lines.length - 1; i += 1) {
    if (!onlyRe.test(lines[i])) continue;
    const mm = lines[i + 1].match(nextRe);
    if (mm) return mm[1].replace(/[.,]+$/, '');
  }
  const plain = clean.match(
    /(?:^|\n)\s*no\.?\s*[:=]\s*((?=[A-Za-z0-9.\/-]*\d)[A-Za-z0-9][A-Za-z0-9.\/-]{3,39})/i,
  );
  return plain ? plain[1].replace(/[.,]+$/, '') : null;
}

function parseDecimalId(raw) {
  if (!raw) return null;
  const s = String(raw).replace(/\s/g, '').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function extractItems(lines) {
  const ignoreWords = [
    "total", "subtotal", "sub total", "tunai", "cash", "kembali", "change",
    "ppn", "pajak", "tax", "diskon", "discount", "hemat", "voucher",
    "debit", "kredit", "qris", "bayar", "qty", "harga",
  ];
  const items = [];
  let prevName = "";
  for (let i = 0; i < lines.length; i += 1) {
    const clean = lines[i].trim();
    if (!clean) continue;
    const lower = clean.toLowerCase();
    // Header toko/SPBU, alamat, kasir, dan member bukan item belanja.
    if (/^(?:alfamart|indomaret|alfamidi|superindo|hypermart|transmart|lotte\s*mart|carrefour|yogya|borma|spbu)\b/i.test(clean)) continue;
    if (/^(?:jl\.?|jalan|alamat|kasir|cashier|member|pelanggan|pel\.?|customer|sales|telp|phone|tanggal|date|waktu|time|struk|nota|no\.)\b/i.test(clean)) continue;
    if (ignoreWords.some((w) => lower.includes(w))) continue;
    let m;
    // Satu baris: "NAMA 2 x 5.000 10.000"
    if ((m = clean.match(/^([A-Za-z0-9\s.\/\-&]+?)\s+(\d+)\s*[xX*]\s*([\d.,]+)\s+([\d.,]+)$/))) {
      const tot = normalizeNumber(m[4]);
      if (tot >= 100) {
        items.push({ name: m[1].trim(), qty: Number(m[2]), unitPrice: normalizeNumber(m[3]) || null, totalPrice: tot });
      }
      prevName = "";
      continue;
    }
    // Satu baris tanpa "x" (format Alfamart/Indomaret): "AQUA 600ML 2 7.000 14.000".
    // Hanya diterima bila total cocok dengan qty x harga satuan supaya baris
    // tanggal/nominal acak tidak ikut menjadi item.
    if ((m = clean.match(/^([A-Za-z][A-Za-z0-9\s.\/\-&]{2,}?)\s+(\d{1,3})\s+([\d.,]+)\s+([\d.,]+)$/))) {
      const qty = Number(m[2]);
      const unit = normalizeNumber(m[3]);
      const tot = normalizeNumber(m[4]);
      const tolerance = Math.max(2, Math.round(tot * 0.02));
      if (tot >= 100 && unit > 0 && Math.abs(qty * unit - tot) <= tolerance) {
        items.push({ name: m[1].trim(), qty, unitPrice: unit, totalPrice: tot });
      }
      prevName = "";
      continue;
    }
    // Baris qty lanjutan dari baris nama sebelumnya:
    // "BRPBM4Y - BATERAI ..." lalu "1,00 PCS x 240.000,00= 240.000,00".
    // Baris qty hasil OCR bisa diawali sampah non-digit ("’ 1,00 FCS x ...")
    // dan satuan bisa salah baca (PCS->FCS), jadi strip sampah di depan
    // dan terima kata satuan apa pun sebelum "x".
    const qtyCandidate = clean.replace(/^[^\d]+/, "");
    if (
      prevName &&
      /\p{L}{4,}/u.test(prevName) &&
      (m = qtyCandidate.match(/^([\d.,]+)\s*(?:[A-Za-z]{0,4}\s*)?[xX*]\s*([\d.,]+)\s*=?\s*([\d.,\s]+)$/i))
    ) {
      const tot = normalizeNumber(m[3]);
      if (tot >= 100) {
        items.push({ name: prevName, qty: parseDecimalId(m[1]) ?? 1, unitPrice: normalizeNumber(m[2]) || null, totalPrice: tot });
        prevName = "";
      }
      continue;
    }
    // Satu baris: "NAMA ... nominal". Fragmen sampah kadang berbentuk
    // "KATA 1 3 KATA 122229" (dua token angka murni di nama) -> ditolak.
    if ((m = clean.match(/^([A-Za-z][A-Za-z0-9\s.\/\-&]{2,35})\s+(?:Rp\.?\s*)?([\d.,]{3,12})$/))) {
      const tot = normalizeNumber(m[2]);
      const pureDigitTokens = m[1].trim().split(/\s+/).filter((t) => /^\d+$/.test(t)).length;
      if (tot >= 100 && pureDigitTokens < 2) {
        items.push({ name: m[1].trim(), qty: 1, unitPrice: tot, totalPrice: tot });
      }
      prevName = "";
      continue;
    }
    // Dua baris (khas Indomaret/Alfamart): nama, lalu "2 3.500 7.000"
    if (i + 1 < lines.length && /^[A-Za-z]/.test(clean)) {
      const mm = lines[i + 1].trim().match(/^(\d+)\s*[xX*]?\s*([\d.,]+)\s+([\d.,]+)$/);
      if (mm) {
        const tot = normalizeNumber(mm[3]);
        if (tot >= 100) {
          items.push({ name: clean.slice(0, 50), qty: Number(mm[1]), unitPrice: normalizeNumber(mm[2]) || null, totalPrice: tot });
        }
        prevName = "";
        continue;
      }
    }
    if (/^[A-Za-z]/.test(clean) && clean.length >= 3) prevName = clean;
    if (items.length >= 20) break;
  }
  return items;
}

function cleanMerchantCandidate(name) {
  return String(name || "")
    .replace(/^(?=[A-Za-z0-9 ]*\d)[A-Za-z0-9]{2,}(?:\s+[A-Za-z0-9]{2,}){0,2}\s*[-\u2013]\s*(?=[A-Za-z]{2,})/, "")
    .replace(/\s+/g, " ")
    .trim() || name;
}

function isoDateLocal(dt) {
  if (!dt) return null;
  const p = (n) => String(n).padStart(2, "0");
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`;
}

export function parseReceiptText(text) {
  const clean = String(text || '');
  const amount = parseAmount(clean);
  const date = parseDate(clean);
  const name = parseMerchant(clean);
  const note = parseNote(clean);

  const receiptType = detectReceiptType(clean);
  const categoryInfo = RECEIPT_CATEGORY[receiptType] || RECEIPT_CATEGORY.lainnya;
  const lines = clean.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  const subtotal = extractLabeledAmount(clean, [String.raw`sub\s*total`, String.raw`harga\s*jual`, "nominal"]);
  const tax = extractLabeledAmount(clean, ["ppn", "pb1", "pajak", "tax"]);
  const discount = extractLabeledAmount(clean, ["diskon", "discount", "potongan", "hemat"]);
  const adminFee = extractLabeledAmount(clean, [String.raw`biaya\s*admin`, String.raw`admin\s*fee`, String.raw`\badm\b`]);

  let items = [];
  const metadata = {};
  const storeDetails = extractStoreDetails(clean);
  if (Object.keys(storeDetails).length > 0) metadata.store = storeDetails;

  if (receiptType === "spbu") {
    const fuelRaw = (clean.match(/\b(pertalite|pertamax\s*turbo|pertamax|solar|biosolar|dexlite|pertamina\s*dex|v-power|super|revvo\s*\d*)\b/i) || [])[1] || "BBM";
    const fuelType = fuelRaw.toLowerCase().split(/\s+/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
    let liters = null;
    const lm = clean.match(/(?:volume|liter|qty|jumlah)\s*[:=]?\s*([\d.,]+)\s*(?:l|ltr|liter)?/i)
      || clean.match(/([\d.,]+)\s*(?:L|LTR|Liter)\b/i);
    if (lm) liters = parseDecimalId(lm[1]);
    const pricePerLiter = extractLabeledAmount(clean, [String.raw`harga\s*/?\s*liter`, String.raw`price\s*/?\s*l`, String.raw`harga\s*satuan`]);
    metadata.fuelType = fuelType;
    metadata.liters = liters;
    metadata.pricePerLiter = pricePerLiter;
    const nozzle = extractNozzle(clean);
    if (nozzle !== null) metadata.nozzle = nozzle;
    const attendant = extractAttendant(clean);
    if (attendant) metadata.attendant = attendant;
    if (amount > 0) {
      items = [{ name: `BBM ${fuelType}`, qty: liters || 1, unitPrice: pricePerLiter, totalPrice: amount }];
    }
  } else if (receiptType === "bank") {
    const lower = clean.toLowerCase();
    let txKind = "Transaksi Bank";
    if (lower.includes("tarik tunai")) txKind = "Tarik Tunai";
    else if (lower.includes("setor tunai")) txKind = "Setor Tunai";
    else if (lower.includes("transfer") || lower.includes("kirim ke")) txKind = "Transfer";
    else if (lower.includes("pembayaran") || lower.includes("briva") || lower.includes("virtual account")) txKind = "Pembayaran / VA";
    else if (lower.includes("top up")) txKind = "Top Up";
    const bankProfile = findBankProfile(clean);
    const sourceBank = extractSourceBank(clean);
    const rek = extractDestinationAccount(clean)
      || (clean.match(/(?:ke\s*rekening|tujuan|rek\.?\s*tujuan|no\.?\s*va)\s*[:=]?\s*([0-9*xX\-]{6,25})/i) || [])[1]
      || null;
    const sourceAccount = extractSourceAccount(clean);
    const recipientName = cleanMerchantCandidate(name) || null;
    metadata.transactionKind = txKind;
    metadata.destinationAccount = rek;
    metadata.sourceAccount = sourceAccount;
    if (bankProfile) {
      metadata.bankKey = bankProfile.key;
      metadata.bankName = bankProfile.label;
    }
    if (sourceBank) metadata.sourceBank = sourceBank;
    if (recipientName) metadata.recipientName = recipientName;
    const senderName = extractSenderName(clean, recipientName);
    if (senderName) metadata.senderName = senderName;
    if (amount > 0) {
      items = [{ name: txKind, qty: 1, unitPrice: subtotal ?? amount, totalPrice: amount }];
    }
  } else {
    items = extractItems(lines);
  }

  const cleanName = String(name || "")
    .replace(/^(?=[A-Za-z0-9 ]*\d)[A-Za-z0-9]{2,}(?:\s+[A-Za-z0-9]{2,}){0,2}\s*[-–]\s*(?=[A-Za-z]{2,})/, "")
    .replace(/\s+/g, " ")
    .trim() || name;
  return {
    amount,
    date,
    name: cleanName,
    note,
    receiptType,
    category: categoryInfo.label,
    categoryKey: categoryInfo.key,
    merchantName: cleanName,
    transactionDate: isoDateLocal(date),
    transactionTime: parseTimeId(clean),
    subtotal,
    tax,
    discount,
    adminFee,
    totalAmount: amount,
    paymentMethod: detectPaymentMethod(clean),
    referenceNumber: extractReferenceNumber(clean),
    items,
    metadata,
  };
}
