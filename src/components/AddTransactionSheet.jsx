import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  Camera,
  Check,
  Clock,
  HandCoins,
  Landmark,
  Loader2,
  Mic,
  ShieldCheck,
  Square,
  StickyNote,
  Tag,
  X,
  Zap,
} from "lucide-react";
import { useFinance } from "../lib/store";
import { categoryMeta } from "../data";
import { formatRupiah, formatRupiahCompact } from "../lib/format";
import { DEBT_DIRECTIONS } from "../lib/debts";
import { detectDebtKeyword } from "../lib/debtKeywords";
import { missingTransactionFields } from "../lib/transactionForm";
import {
  buildItemTransactions,
  buildScanItemNote,
  shouldOfferItemReview,
  sumReviewItems,
  toReviewItems,
} from "../lib/scanItems.js";
import {
  normalizeStoreShortcuts,
  parseQuickEntryLines,
  suggestCategoryForName,
} from "../lib/quickEntry.js";
import {
  loadPosTemplates,
  mergePosTemplates,
  rememberPosTemplate,
} from "../lib/posTemplates";
import { EDITABLE_CATEGORIES } from "../lib/transactionEdit";
import { registerBackHandler } from "../lib/backStack";
import CategoryIcon from "./CategoryIcon";

function endOfToday() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
}

const expenseCategories = [
  "makan",
  "transport",
  "belanja",
  "tagihan",
  "hiburan",
  "kesehatan",
  "lainnya",
];

const quickAmounts = [10_000, 25_000, 50_000, 100_000];

function toDateInputValue(date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function formatDigits(digits) {
  if (!digits) return "";
  return new Intl.NumberFormat("id-ID").format(Number(digits));
}

export default function AddTransactionSheet({
  open,
  initialType = "expense",
  editingTransaction = null,
  onClose,
  onSaved,
  onUpdated,
  onDebtSaved,
  onOpenAccountSettings,
  initialPrefill = null,
}) {
  const { accounts, transactions, settings, addTransaction, addDebt, updateTransaction, updateSettings } =
    useFinance();
  const isEditing = Boolean(editingTransaction);
  const [type, setType] = useState(initialType);
  const [amountDigits, setAmountDigits] = useState("");
  const [name, setName] = useState("");
  const [pos, setPos] = useState("");
  const [storedPosTemplates, setStoredPosTemplates] = useState(() =>
    loadPosTemplates(),
  );
  const [category, setCategory] = useState("makan");
  const [account, setAccount] = useState(accounts[0]?.bank ?? "");
  const [dateValue, setDateValue] = useState(toDateInputValue(new Date()));
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [scanStatus, setScanStatus] = useState("");
  const [scanning, setScanning] = useState(false);
  const [photoSourceOpen, setPhotoSourceOpen] = useState(false);
  const [scanReview, setScanReview] = useState(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickText, setQuickText] = useState("");
  const [voiceListening, setVoiceListening] = useState(false);
  const recognitionRef = useRef(null);
  const [shortcutDraft, setShortcutDraft] = useState({ shortcut: "", name: "", category: "lainnya" });
  const [debtRoute, setDebtRoute] = useState(null);
  const fileRef = useRef(null);
  const amountRef = useRef(null);
  const nameRef = useRef(null);
  const accountRef = useRef(null);

  // Saat mengedit, semua kategori boleh dipilih — bukan hanya kategori
  // pengeluaran yang dipakai untuk transaksi baru.
  const categories = isEditing
    ? EDITABLE_CATEGORIES
    : type === "income"
      ? ["pemasukan"]
      : expenseCategories;
  const amount = Number(amountDigits || 0);
  const missingFields = missingTransactionFields({ amount, name });
  const isValid = missingFields.length === 0;
  const missingHint = missingFields.map((field) => field.label).join(", ");
  const debtSignal = useMemo(
    () => detectDebtKeyword({ name, note, pos }),
    [name, note, pos],
  );
  const debtMeta = DEBT_DIRECTIONS[debtRoute] ?? null;

  // Template pos: yang pernah diketik/disimpan pengguna ditambah pos dari
  // transaksi lama. Urut paling baru dipakai di depan.
  const posOptions = useMemo(
    () => mergePosTemplates(storedPosTemplates, transactions),
    [storedPosTemplates, transactions],
  );
  const visiblePosTemplates = posOptions.slice(0, 8);

  function rememberCurrentPos() {
    const value = pos.trim();
    if (value) setStoredPosTemplates(rememberPosTemplate(value));
  }

  const recentTemplates = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const tx of transactions) {
      const sameKind = type === "income" ? tx.type === "income" : tx.type === "expense";
      if (!sameKind) continue;
      const key = `${tx.name.toLowerCase()}|${tx.category}|${tx.pos ?? ""}|${tx.account}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(tx);
      if (out.length >= 4) break;
    }
    return out;
  }, [transactions, type]);

  const titleSuggestions = useMemo(() => {
    const q = name.trim().toLowerCase();
    const pool = transactions
      .filter((tx) => (type === "income" ? tx.type === "income" : tx.type === "expense"))
      .map((tx) => tx.name);
    const unique = [...new Set(pool)];
    const filtered = q ? unique.filter((n) => n.toLowerCase().includes(q) && n.toLowerCase() !== q) : unique;
    return filtered.slice(0, 4);
  }, [transactions, type, name]);

  const nameCategoryHint = useMemo(() => {
    if (isEditing || type !== "expense") return null;
    const suggested = suggestCategoryForName(name, transactions);
    return suggested && suggested !== category ? suggested : null;
  }, [name, transactions, isEditing, type, category]);

  function applyTemplate(tx) {
    setName(tx.name);
    if (tx.category !== "pemasukan") setCategory(tx.category);
    setPos(tx.pos ?? "");
    setAccount(tx.account);
    setAmountDigits(String(Math.round(tx.amount || 0)));
    setNote(tx.note && !/dicatat manual|diimpor dari rekap kas/i.test(tx.note) ? tx.note : "");
    setError("");
  }

  useEffect(() => {
    if (!open || !quickOpen) {
      try { recognitionRef.current?.stop?.(); } catch {}
      recognitionRef.current = null;
      setVoiceListening(false);
    }
  }, [open, quickOpen]);

  useEffect(() => {
    if (!open || editingTransaction) return;
    setType(initialType);
    setAmountDigits("");
    setName("");
    setPos("");
    setCategory(initialType === "income" ? "pemasukan" : "makan");
    setAccount(accounts[0]?.bank ?? "");
    setDateValue(toDateInputValue(new Date()));
    setNote("");
    setError("");
    setScanStatus("");
    setScanning(false);
    setPhotoSourceOpen(false);
    setDebtRoute(null);
    setScanReview(null);
    setQuickOpen(false);
    if (initialPrefill) {
      if (initialPrefill.name) setName(initialPrefill.name);
      if (initialPrefill.amount) {
        setAmountDigits(String(Math.round(Number(initialPrefill.amount) || 0)));
      }
      if (initialPrefill.category) setCategory(initialPrefill.category);
      if (initialPrefill.account) setAccount(initialPrefill.account);
      if (initialPrefill.note) setNote(initialPrefill.note);
      if (initialPrefill.date) setDateValue(toDateInputValue(initialPrefill.date));
    }
  }, [open, initialType, accounts, editingTransaction]);

  // Mode edit: isi semua kolom dari transaksi tersimpan, termasuk kategori aslinya.
  useEffect(() => {
    if (!open || !editingTransaction) return;
    setType(editingTransaction.type === "income" ? "income" : "expense");
    setAmountDigits(String(Math.round(editingTransaction.amount || 0)));
    setName(editingTransaction.name ?? "");
    setPos(editingTransaction.pos ?? "");
    setCategory(editingTransaction.category ?? "makan");
    setAccount(editingTransaction.account ?? "");
    setDateValue(toDateInputValue(new Date(editingTransaction.date ?? Date.now())));
    setNote(editingTransaction.note ?? "");
    setError("");
    setScanStatus("");
    setScanning(false);
    setPhotoSourceOpen(false);
    setDebtRoute(null);
    setScanReview(null);
  }, [open, editingTransaction]);

  useEffect(() => {
    if (!open) return undefined;

    function handleKeyDown(event) {
      if (event.key === "Escape") onClose();
    }

    window.addEventListener("keydown", handleKeyDown);
    const unregisterBack = registerBackHandler(onClose);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      unregisterBack();
    };
  }, [open, onClose]);

  // `source` bisa File dari <input> atau data URL base64 dari picker native.
  async function runScan(source) {
    setScanning(true);
    setScanStatus("Membaca foto struk...");
    setError("");
    setDebtRoute(null);
    setScanReview(null);
    try {
      const { recognizeReceipt } = await import("../lib/receiptOcr");
      console.info("[scan] mulai", typeof source === "string" ? `dataUrl ${source.length}` : "file");
      const { parsed, ocrSource, text } = await recognizeReceipt(source, (msg) =>
        setScanStatus(`Membaca foto struk... ${msg}`),
      );
      console.info("[scan] selesai", ocrSource || "tesseract", `teks ${text?.length || 0}`, `nominal ${parsed?.amount || 0}`, `nama ${parsed?.name || "-"}`);
      let filled = 0;
      let futureDate = false;
      const merchantName = parsed.merchantName || parsed.name;
      const applyParsedDate = () => {
        if (!parsed.date) return;
        // Jam perangkat bisa meleset, jadi tanggal struk yang "di masa depan"
        // dijepit ke hari ini supaya form tidak terkunci validasi tanggal.
        if (parsed.date.getTime() > endOfToday().getTime()) {
          setDateValue(toDateInputValue(new Date()));
          futureDate = true;
        } else {
          setDateValue(toDateInputValue(parsed.date));
        }
        filled++;
      };

      if (shouldOfferItemReview(parsed)) {
        // Scan multi-item: tampilkan daftar cek per baris. Pengguna bisa
        // menyimpan item terpilih sebagai transaksi terpisah, atau kembali
        // ke total struk lewat tombol di daftar cek.
        applyParsedDate();
        if (parsed.categoryKey) setCategory(parsed.categoryKey);
        if (!account) setAccount(accounts[0]?.bank ?? "");
        if (type !== "expense") setType("expense");
        const reviewRows = toReviewItems(parsed);
        setScanReview({
          source: "scan",
          rows: reviewRows,
          total: parsed.amount,
          merchantName: merchantName || "",
          note: parsed.note || "",
          noteText: buildScanItemNote({
            merchantName: merchantName || "",
            paymentMethod: parsed.paymentMethod || "Lainnya",
            referenceNumber: parsed.referenceNumber || null,
            note: parsed.note || "",
          }),
          posText: merchantName || "",
          paymentMethod: parsed.paymentMethod || "Lainnya",
          referenceNumber: parsed.referenceNumber || null,
          date: parsed.date || null,
          categoryKey: parsed.categoryKey || null,
        });
        setScanStatus(
          futureDate
            ? "Struk terbaca dengan beberapa item. Tanggal struk di masa depan, dipakai tanggal hari ini. Cek tiap baris di bawah."
            : `Struk terbaca dengan ${reviewRows.length} item. Cek tiap baris di bawah sebelum menyimpan.`,
        );
      } else {
        if (parsed.amount > 0) { setAmountDigits(String(parsed.amount)); filled++; }
        if (merchantName && !name.trim()) { setName(merchantName); filled++; }
        applyParsedDate();
        // Kategori dari jenis struk (belanja/transport/makan/lainnya)
        // sebagai saran auto-fill; pengguna tetap bisa mengubahnya.
        if (parsed.categoryKey) {
          setCategory(parsed.categoryKey);
          filled++;
        }
        if (!account) setAccount(accounts[0]?.bank ?? "");
        if (!note.trim()) {
          const parts = [];
          if (parsed.note) parts.push(parsed.note);
          else if (merchantName) parts.push(`Scan struk: ${merchantName}`);
          if (Array.isArray(parsed.items) && parsed.items.length > 0) {
            const itemText = parsed.items.slice(0, 3).map((it) => it?.name).filter(Boolean).join(", ");
            if (itemText && !parts.join(" ").includes(itemText)) parts.push(itemText);
          }
          if (parsed.paymentMethod && parsed.paymentMethod !== "Lainnya") {
            parts.push(`Bayar: ${parsed.paymentMethod}`);
          }
          if (parsed.referenceNumber) parts.push(`Ref: ${parsed.referenceNumber}`);
          const nextNote = parts.join(" · ").trim();
          if (nextNote) setNote(nextNote.slice(0, 120));
        }
        if (type !== "expense") setType("expense");
        setScanStatus(
          filled > 0
            ? futureDate
              ? "Struk terbaca. Tanggal struk di masa depan, dipakai tanggal hari ini."
              : "Struk terbaca. Cek lalu simpan."
            : "Foto terbaca, tapi nominal/nama belum jelas. Isi manual ya.",
        );
      }
    } catch (err) {
      const msg = String(err?.message || '').trim();
      console.warn("OCR gagal", msg || err);
      setScanStatus("");
      const hint = /network|fetch|download|load|failed to fetch/i.test(msg)
        ? 'Pastikan internet aktif untuk unduh engine OCR pertama kali.'
        : 'Coba foto lebih jelas/terang, atau isi manual.';
      setError(msg ? `Gagal membaca foto struk. ${msg}` : `Gagal membaca foto struk. ${hint}`);
    } finally {
      setScanning(false);
    }
  }

  async function handleScanFile(event) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      await runScan(file);
    } finally {
      // Baru kosongkan setelah file selesai dipakai. Di WebView Android,
      // mengosongkan input lebih awal bisa membuang data foto yang dipilih.
      input.value = "";
    }
  }

  async function handleScanClick() {
    const { isNativeApp } = await import("../lib/photoInput");

    if (!(await isNativeApp())) {
      fileRef.current?.click();
      return;
    }

    // Pilihan sumber foto dibuat di JavaScript (tombol di bawah), bukan
    // dialog native: dialog dari thread latar plugin terbukti tidak pernah
    // tampil dan membuat panggilan menggantung tanpa respon.
    setError("");
    setPhotoSourceOpen(true);
  }

  async function handlePickSource(source) {
    const { isPickerCancel, pickPhotoDataUrl } = await import(
      "../lib/photoInput"
    );
    setPhotoSourceOpen(false);
    setScanning(true);
    setScanStatus("Menghubungi pemilih foto...");
    setError("");
    try {
      const stageText = {
        calling_native: "Menghubungi pemilih foto...",
        received: "Permintaan diterima, membuka pemilih...",
        gallery_opened: "Pemilih foto dibuka, pilih foto struk...",
        camera_opened: "Kamera dibuka, ambil foto struk...",
        scanner_opened: "Scanner dibuka, arahkan kamera ke struk...",
        result: "Foto diterima, memproses...",
        processing: "Foto diterima, memproses...",
      };
      const dataUrl = await pickPhotoDataUrl(source, (stage) => {
        const label = stageText[stage];
        if (label) setScanStatus(label);
      });
      if (dataUrl) {
        await runScan(dataUrl);
      } else {
        setScanning(false);
        setScanStatus("");
      }
    } catch (error) {
      setScanning(false);
      setScanStatus("");
      if (isPickerCancel(error)) return;
      const message = String(error?.message || error || "").trim();
      // Plugin native tidak tersedia / tidak merespons (watchdog): jatuh ke
      // pemilih file bawaan WebView daripada berhenti tanpa respon.
      if (
        error?.code === "PICKER_TIMEOUT" ||
        /not implemented|unable to find plugin|No method found|tidak merespons|gagal disiapkan/i.test(message)
      ) {
        fileRef.current?.click();
        return;
      }
      setError(`Tidak bisa mengambil foto. ${message}`);
    }
  }

  function updateScanRow(key, patch) {
    setScanReview((current) =>
      current
        ? { ...current, rows: current.rows.map((row) => (row.key === key ? { ...row, ...patch } : row)) }
        : current,
    );
  }

  function handleUseScanTotal() {
    if (!scanReview) return;
    if (scanReview.total > 0) setAmountDigits(String(scanReview.total));
    if (scanReview.merchantName && !name.trim()) setName(scanReview.merchantName);
    if (scanReview.date) {
      if (scanReview.date.getTime() > endOfToday().getTime()) {
        setDateValue(toDateInputValue(new Date()));
      } else {
        setDateValue(toDateInputValue(scanReview.date));
      }
    }
    if (scanReview.categoryKey) setCategory(scanReview.categoryKey);
    if (!note.trim()) {
      const nextNote = buildScanItemNote(scanReview);
      if (nextNote) setNote(nextNote);
    }
    setScanReview(null);
    setScanStatus("Pakai total struk. Periksa nominalnya lalu tekan Simpan transaksi.");
    setError("");
  }

  function handleSaveScanItems() {
    if (!scanReview) return;
    const inputs = buildItemTransactions(scanReview.rows, {
      date: previewDate,
      account,
      category: scanReview.categoryKey || category,
      pos:
        scanReview.source === "quick"
          ? scanReview.posText || pos
          : scanReview.merchantName || pos,
      note: scanReview.noteText || buildScanItemNote(scanReview),
    });
    if (!inputs.length) {
      setError("Pilih minimal satu item dulu.");
      return;
    }
    let saved = 0;
    let last = null;
    for (const input of inputs) {
      const tx = addTransaction(input);
      if (tx) {
        saved += 1;
        last = tx;
      }
    }
    if (!saved) {
      setError("Transaksi belum bisa disimpan. Cek kembali datanya.");
      return;
    }
    rememberCurrentPos();
    setScanReview(null);
    onSaved?.(last || { amount: sumReviewItems(scanReview.rows), name: scanReview.merchantName || "Struk" });
    onClose();
  }

  function stopVoice() {
    try {
      recognitionRef.current?.stop?.();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    setVoiceListening(false);
  }

  async function toggleVoice() {
    if (voiceListening) {
      stopVoice();
      return;
    }
    const SpeechRecognition =
      (typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition)) || null;
    if (!SpeechRecognition) {
      setError("Input suara tidak didukung di perangkat ini. Coba ketik manual di Catat cepat.");
      return;
    }
    // Minta izin mikrofon dulu agar WebView memunculkan prompt permission.
    try {
      if (navigator?.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
      }
    } catch (permErr) {
      setError("Izin mikrofon ditolak/tidak tersedia. Izinkan mikrofon lalu coba lagi.");
      return;
    }
    try {
      const recognition = new SpeechRecognition();
      recognition.lang = "id-ID";
      recognition.interimResults = true;
      recognition.continuous = false;
      const baseText = String(quickText || "").trim();
      recognition.onresult = (event) => {
        let finalText = "";
        let interimText = "";
        for (let i = 0; i < event.results.length; i += 1) {
          const part = event.results[i][0]?.transcript || "";
          if (event.results[i].isFinal) finalText += part;
          else interimText += part;
        }
        const transcript = String(finalText || interimText).trim();
        if (!transcript) return;
        setQuickText(baseText ? `${baseText}\n${transcript}` : transcript);
      };
      recognition.onerror = (event) => {
        const code = String(event?.error || "");
        stopVoice();
        if (code === "not-allowed" || code === "service-not-allowed") {
          setError("Izin/layanan suara ditolak. Izinkan mikrofon & layanan Google Speech di HP.");
        } else if (code === "no-speech") {
          setError("Suara tidak terdengar. Coba bicara lebih dekat lalu ulangi.");
        } else if (code === "network") {
          setError("Input suara butuh koneksi internet (layanan Google Speech). Coba lagi saat online.");
        } else {
          setError(`Input suara gagal (${code || "unknown"}). Coba lagi atau ketik manual.`);
        }
      };
      recognition.onend = () => {
        recognitionRef.current = null;
        setVoiceListening(false);
      };
      recognitionRef.current = recognition;
      setVoiceListening(true);
      setError("");
      recognition.start();
    } catch (e) {
      stopVoice();
      setError(`Gagal memulai input suara. ${String(e?.message || e || "")}`.trim());
    }
  }

  function handleQuickParse() {
    const rows = parseQuickEntryLines(quickText, {
      transactions,
      shortcuts: settings.storeShortcuts || [],
    });
    if (!rows.length) {
      setError("Tulis minimal satu baris berisi nama dan harga, mis. kopi 18.");
      return;
    }
    setError("");
    setScanReview({
      source: "quick",
      rows,
      total: rows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0),
      merchantName: "",
      note: "Catat cepat",
      noteText: "Catat cepat",
      posText: pos,
      paymentMethod: "Lainnya",
      referenceNumber: null,
      date: null,
      categoryKey: null,
    });
    setScanStatus(
      `Catat cepat: ${rows.length} baris terbaca. Cek tiap baris di bawah sebelum menyimpan.`,
    );
  }

  function handleAddShortcut() {
    if (!shortcutDraft.shortcut.trim() || !shortcutDraft.name.trim()) return;
    updateSettings({
      storeShortcuts: normalizeStoreShortcuts([
        ...(settings.storeShortcuts || []),
        {
          shortcut: shortcutDraft.shortcut.trim(),
          name: shortcutDraft.name.trim(),
          category: shortcutDraft.category,
        },
      ]),
    });
    setShortcutDraft({ shortcut: "", name: "", category: "lainnya" });
  }

  const previewDate = useMemo(() => {
    if (!dateValue) return new Date();
    const [year, month, day] = dateValue.split("-").map(Number);
    const now = new Date();
    return new Date(year, month - 1, day, now.getHours(), now.getMinutes());
  }, [dateValue]);

  if (!open) return null;

  function changeType(nextType) {
    setType(nextType);
    setCategory(nextType === "income" ? "pemasukan" : "makan");
    setError("");
  }

  // Kategori menentukan jenis transaksi: `pemasukan` = uang masuk, sisanya keluar.
  function selectCategory(item) {
    setCategory(item);
    setType(item === "pemasukan" ? "income" : "expense");
    setError("");
  }

  function handleAmountChange(event) {
    const digits = event.target.value.replace(/\D/g, "").slice(0, 12);
    setAmountDigits(digits);
    setError("");
  }

  function handleSubmit(event) {
    event.preventDefault();

    if (missingFields.length > 0) {
      setError(`Lengkapi dulu: ${missingHint}.`);
      const first = missingFields[0].key;
      if (first === "amount") amountRef.current?.focus();
      else if (first === "name") nameRef.current?.focus();
      return;
    }

    if (previewDate.getTime() > endOfToday().getTime()) {
      setError("Tanggal tidak boleh di masa depan. Periksa tanggal di HP kamu.");
      return;
    }

    if (isEditing) {
      const updated = updateTransaction(editingTransaction.id, {
        name,
        pos,
        amount,
        category: type === "income" ? "pemasukan" : category,
        account,
        note,
        date: previewDate,
      });

      if (!updated) {
        setError("Perubahan belum bisa disimpan. Cek kembali datanya.");
        return;
      }

      rememberCurrentPos();
      onUpdated?.(updated);
      return;
    }

    if (debtRoute === "receivable" || debtRoute === "payable") {
      const debt = addDebt({
        direction: debtRoute,
        counterparty: name,
        amount,
        date: previewDate,
        note,
        recordCash: true,
        account,
      });

      if (!debt) {
        setError("Catatan hutang belum bisa disimpan. Cek kembali datanya.");
        return;
      }

      rememberCurrentPos();
      onDebtSaved?.(debt);
      return;
    }

    const transaction = addTransaction({
      name,
      pos,
      amount,
      category: type === "income" ? "pemasukan" : category,
      account,
      note,
      date: previewDate,
    });

    if (!transaction) {
      setError("Transaksi belum bisa disimpan. Cek kembali datanya.");
      return;
    }

    rememberCurrentPos();
    onSaved?.(transaction);
  }

  return (
    <div className="sheet-layer absolute inset-0 z-[90] flex flex-col justify-end">
      <button
        type="button"
        aria-label="Tutup form transaksi"
        onClick={onClose}
        className="backdrop-in absolute inset-0 bg-[#02050A]/80 backdrop-blur-[3px]"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEditing ? "Edit transaksi" : "Catat transaksi baru"}
        className="sheet-up sheet-panel app-scroll relative max-h-[92%] overflow-y-auto overscroll-contain rounded-t-[34px] border-t border-white/[0.11] bg-[#080D16] pb-8 shadow-[0_-30px_80px_rgba(0,0,0,.6)]"
      >
        <div className="sheet-grabber sticky top-0 z-20 flex justify-center bg-gradient-to-b from-[#080D16] via-[#080D16] to-transparent pb-2 pt-3">
          <span className="h-1 w-10 rounded-full bg-white/15" />
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup"
          className="absolute right-4 top-4 z-30 grid h-9 w-9 place-items-center rounded-full border border-white/[0.07] bg-white/[0.04] text-slate-400 transition hover:bg-white/[0.08] hover:text-white"
        >
          <X size={15} strokeWidth={2} />
        </button>

        <form onSubmit={handleSubmit} className="px-5 pt-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-mint/[0.14] bg-mint/[0.07] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-mint">
              <ShieldCheck size={11} strokeWidth={2.1} />
              Tersimpan lokal
            </span>
            <span className="text-[10.5px] font-medium text-slate-400">
              tanpa koneksi bank
            </span>
          </div>

          <h2 className="mt-3 text-[22px] font-semibold tracking-[-0.035em] text-white">
            {isEditing ? "Edit transaksi" : "Catat transaksi"}
            <span className="text-glacier">.</span>
          </h2>
          <p className="mt-1 text-[11px] font-medium text-slate-400">
            {isEditing
              ? "Ubah nominal, kategori, atau sumber dana. Saldo kartu ikut disesuaikan."
              : "Data hanya masuk ke perangkat ini. Tidak ada PIN, OTP, atau nomor rekening."}
          </p>

          {!isEditing && (
            <>
              <div className="mt-4 flex items-center gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleScanFile}
                />
                <button
                  type="button"
                  onClick={handleScanClick}
                  disabled={scanning}
                  className="inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-white/[0.04] px-3.5 py-2 text-[9px] font-semibold text-slate-200 transition hover:bg-white/[0.08] disabled:opacity-60"
                >
                  {scanning ? <Loader2 size={13} className="animate-spin" /> : <Camera size={13} />}
                  {scanning ? "Membaca struk..." : "Scan foto struk"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuickOpen((value) => !value);
                    setPhotoSourceOpen(false);
                  }}
                  disabled={scanning}
                  className="inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-white/[0.04] px-3.5 py-2 text-[9px] font-semibold text-slate-200 transition hover:bg-white/[0.08] disabled:opacity-60"
                >
                  <Zap size={13} />
                  Catat cepat
                </button>
                <span className="text-[8px] text-slate-500">Isi otomatis nominal/nama/tanggal</span>
              </div>
              {photoSourceOpen && !scanning && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handlePickSource("scan")}
                    className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/25 bg-emerald-300/[0.12] px-3 py-2 text-[9px] font-semibold text-emerald-100 transition hover:bg-emerald-300/[0.18] active:scale-[0.97]"
                  >
                    Scan struk (kamera scan)
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePickSource("gallery")}
                    className="inline-flex items-center gap-1.5 rounded-full border border-sky-200/25 bg-sky-300/[0.1] px-3 py-2 text-[9px] font-semibold text-sky-100 transition hover:bg-sky-300/[0.16] active:scale-[0.97]"
                  >
                    Pilih dari galeri
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePickSource("camera")}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.04] px-3 py-2 text-[9px] font-semibold text-slate-200 transition hover:bg-white/[0.08] active:scale-[0.97]"
                  >
                    Ambil foto biasa
                  </button>
                  <button
                    type="button"
                    onClick={() => setPhotoSourceOpen(false)}
                    className="rounded-full px-2 py-2 text-[9px] font-medium text-slate-500 transition hover:text-slate-300"
                  >
                    Batal
                  </button>
                </div>
              )}
              {scanStatus && (
                <p className="mt-2 text-[8.5px] font-medium text-sky-100/80">{scanStatus}</p>
              )}
              {quickOpen && !scanning && (
                <div className="mt-3 rounded-[18px] border border-white/[0.08] bg-white/[0.03] p-3">
                  <p className="text-[11px] font-semibold text-slate-100">Catat cepat via teks</p>
                  <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
                    Satu baris per transaksi. Angka polos kecil berarti ribuan: "kopi 18" = Rp18.000. Juga bisa 50rb, 18.000, atau 1,5jt.
                  </p>
                  <textarea
                    value={quickText}
                    onChange={(event) => setQuickText(event.target.value)}
                    rows={4}
                    placeholder={"kopi 18\nbensin 50rb\n2x roti 7000"}
                    aria-label="Catatan cepat beberapa baris"
                    className="mt-2 w-full resize-none rounded-[13px] border border-white/[0.08] bg-[#0B1520] px-3 py-2.5 text-[12px] leading-relaxed text-white outline-none placeholder:text-slate-600 focus:border-sky-200/30"
                  />
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={toggleVoice}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-[10px] font-semibold transition active:scale-[0.97] ${
                        voiceListening
                          ? "border-rose-200/30 bg-rose-400/15 text-rose-100"
                          : "border-white/[0.1] bg-white/[0.04] text-slate-200 hover:bg-white/[0.08]"
                      }`}
                    >
                      {voiceListening ? <Square size={12} /> : <Mic size={12} />}
                      {voiceListening ? "Stop suara" : "Input suara"}
                    </button>
                    <button
                      type="button"
                      onClick={handleQuickParse}
                      className="rounded-full bg-[#CFEDFF] px-4 py-2 text-[10px] font-bold text-[#07131F] transition hover:bg-[#E2F6FF] active:scale-[0.97]"
                    >
                      Periksa baris
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickOpen(false)}
                      className="rounded-full px-3 py-2 text-[10px] font-medium text-slate-400 transition hover:text-slate-200"
                    >
                      Batal
                    </button>
                  </div>
                  <div className="mt-3 border-t border-white/[0.06] pt-3">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                      Singkatan toko
                    </p>
                    {(settings.storeShortcuts || []).length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {(settings.storeShortcuts || []).map((sc) => (
                          <span
                            key={sc.id}
                            className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] bg-white/[0.04] py-1 pl-2.5 pr-1.5 text-[10px] font-medium text-slate-200"
                          >
                            {sc.shortcut} → {sc.name}
                            <button
                              type="button"
                              aria-label={`Hapus singkatan ${sc.shortcut}`}
                              onClick={() =>
                                updateSettings({
                                  storeShortcuts: normalizeStoreShortcuts(
                                    (settings.storeShortcuts || []).filter((x) => x.id !== sc.id),
                                  ),
                                })
                              }
                              className="grid h-4 w-4 place-items-center rounded-full text-slate-500 transition hover:text-[#FFC2C2]"
                            >
                              <X size={10} strokeWidth={2.4} />
                            </button>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
                        Belum ada singkatan. Contoh: ketik "mcd" terbaca "McDonalds".
                      </p>
                    )}
                    <div className="mt-2 grid grid-cols-[84px_1fr_104px_auto] gap-1.5">
                      <input
                        type="text"
                        value={shortcutDraft.shortcut}
                        onChange={(event) => setShortcutDraft((d) => ({ ...d, shortcut: event.target.value }))}
                        placeholder="mcd"
                        aria-label="Singkatan"
                        className="rounded-[10px] border border-white/[0.07] bg-[#0B1520] px-2 py-1.5 text-[11px] text-white outline-none placeholder:text-slate-600"
                      />
                      <input
                        type="text"
                        value={shortcutDraft.name}
                        onChange={(event) => setShortcutDraft((d) => ({ ...d, name: event.target.value }))}
                        placeholder="McDonalds"
                        aria-label="Nama lengkap toko"
                        className="rounded-[10px] border border-white/[0.07] bg-[#0B1520] px-2 py-1.5 text-[11px] text-white outline-none placeholder:text-slate-600"
                      />
                      <select
                        value={shortcutDraft.category}
                        onChange={(event) => setShortcutDraft((d) => ({ ...d, category: event.target.value }))}
                        aria-label="Kategori singkatan"
                        className="rounded-[10px] border border-white/[0.07] bg-[#0B1520] px-1.5 py-1.5 text-[11px] text-slate-200 outline-none"
                      >
                        {expenseCategories.map((key) => (
                          <option key={key} value={key}>
                            {categoryMeta[key]?.label ?? key}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleAddShortcut}
                        disabled={!shortcutDraft.shortcut.trim() || !shortcutDraft.name.trim()}
                        className="rounded-[10px] bg-white/[0.07] px-3 py-1.5 text-[10.5px] font-bold text-slate-100 transition hover:bg-white/[0.12] disabled:opacity-50"
                      >
                        Tambah
                      </button>
                    </div>
                  </div>
                </div>
              )}
              {scanReview && (
                <div className="mt-3 rounded-[18px] border border-sky-200/20 bg-sky-300/[0.06] p-3">
                  <p className="text-[11px] font-semibold text-slate-100">
                    {scanReview.source === "quick"
                      ? `Cek baris catatan cepat (${scanReview.rows.length})`
                      : `Cek item struk (${scanReview.rows.length} item)`}
                  </p>
                  <div className="mt-2 space-y-1.5">
                    {scanReview.rows.map((row) => (
                      <label key={row.key} className="flex items-center gap-2 rounded-[12px] bg-white/[0.03] px-2.5 py-2">
                        <input
                          type="checkbox"
                          checked={row.checked}
                          onChange={(event) => updateScanRow(row.key, { checked: event.target.checked })}
                          className="h-4 w-4 shrink-0 accent-[#CFEDFF]"
                          aria-label={`Pilih ${row.name}`}
                        />
                        <input
                          type="text"
                          value={row.name}
                          onChange={(event) => updateScanRow(row.key, { name: event.target.value })}
                          aria-label="Nama item"
                          className="min-w-0 flex-1 bg-transparent text-[11.5px] font-medium text-white outline-none"
                        />
                        {row.category && (
                          <span className="shrink-0 rounded-full bg-white/[0.06] px-2 py-0.5 text-[9px] font-medium text-slate-300">
                            {categoryMeta[row.category]?.label ?? row.category}
                          </span>
                        )}
                        {(row.qty > 1 || row.unitPrice) && (
                          <span className="shrink-0 text-[9px] tabular-nums text-slate-500">
                            {row.qty} × {formatRupiahCompact(row.unitPrice || 0)}
                          </span>
                        )}
                        <span className="shrink-0 text-[10px] text-slate-500">Rp</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={formatDigits(row.amount)}
                          onChange={(event) =>
                            updateScanRow(row.key, { amount: event.target.value.replace(/\D/g, "").slice(0, 12) })
                          }
                          aria-label={`Nominal ${row.name}`}
                          className="w-24 shrink-0 bg-transparent text-right text-[11.5px] font-semibold tabular-nums text-white outline-none"
                        />
                      </label>
                    ))}
                  </div>
                  {scanReview.source !== "quick" && (
                    <p className="mt-2 text-[10px] tabular-nums text-slate-400">
                      Total terpilih {formatRupiah(sumReviewItems(scanReview.rows))} dari total struk{" "}
                      {formatRupiah(scanReview.total)}
                      {sumReviewItems(scanReview.rows) !== scanReview.total &&
                        " — selisih bisa dari pajak/diskon/biaya di luar item."}
                    </p>
                  )}
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleSaveScanItems}
                      disabled={scanReview.rows.filter((r) => r.checked).length === 0}
                      className="rounded-full bg-[#CFEDFF] px-4 py-2 text-[10px] font-bold text-[#07131F] transition hover:bg-[#E2F6FF] disabled:opacity-60"
                    >
                      Simpan {scanReview.rows.filter((r) => r.checked).length} transaksi
                    </button>
                    {scanReview.source !== "quick" && (
                      <button
                        type="button"
                        onClick={handleUseScanTotal}
                        className="rounded-full border border-white/[0.12] px-3.5 py-2 text-[10px] font-semibold text-slate-200 transition hover:bg-white/[0.06]"
                      >
                        Pakai total struk saja
                      </button>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          <div className="mt-5 grid grid-cols-2 gap-1.5 rounded-[18px] border border-white/[0.06] bg-white/[0.028] p-1.5">
            <button
              type="button"
              onClick={() => changeType("expense")}
              aria-pressed={type === "expense"}
              className={`flex items-center justify-center gap-1.5 rounded-[13px] py-2.5 text-[11px] font-semibold transition ${
                type === "expense"
                  ? "bg-[#CFEDFF] text-[#07131F] shadow-[0_8px_22px_-12px_rgba(180,228,255,.9)]"
                  : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
              }`}
            >
              <ArrowUpRight size={13} strokeWidth={2.2} />
              Pengeluaran
            </button>
            <button
              type="button"
              onClick={() => changeType("income")}
              aria-pressed={type === "income"}
              className={`flex items-center justify-center gap-1.5 rounded-[13px] py-2.5 text-[11px] font-semibold transition ${
                type === "income"
                  ? "bg-mint text-[#04140F] shadow-[0_8px_22px_-12px_rgba(103,228,184,.9)]"
                  : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
              }`}
            >
              <ArrowDownLeft size={13} strokeWidth={2.2} />
              Pemasukan
            </button>
          </div>

          <div className="mt-4 rounded-[24px] border border-white/[0.075] bg-[linear-gradient(150deg,rgba(255,255,255,.05),rgba(255,255,255,.015))] px-4 py-4">
            <label htmlFor="tx-amount" className="eyebrow">
              Nominal
            </label>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-[14px] font-medium text-slate-500">Rp</span>
              <input
                id="tx-amount"
                ref={amountRef}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={formatDigits(amountDigits)}
                onChange={handleAmountChange}
                placeholder="0"
                className="w-full bg-transparent text-[30px] font-semibold leading-none tracking-[-0.045em] text-white tabular-nums outline-none placeholder:text-slate-700"
              />
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {quickAmounts.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setAmountDigits(String(value));
                    setError("");
                  }}
                  className="rounded-full border border-white/[0.07] bg-white/[0.035] px-3 py-1.5 text-[10.5px] font-semibold text-slate-300 transition hover:border-sky-200/20 hover:text-white"
                >
                  {formatRupiah(value)}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 rounded-[20px] border border-white/[0.07] bg-white/[0.025] px-3.5 py-3 focus-within:border-sky-200/25">
            <label
              htmlFor="tx-name"
              className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400"
            >
              <Tag size={11} strokeWidth={1.9} />
              Nama transaksi
            </label>
            <input
              id="tx-name"
              ref={nameRef}
              type="text"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setError("");
              }}
              maxLength={60}
              placeholder="Contoh: Kopi Kenangan"
              className="mt-1.5 w-full bg-transparent text-[12.5px] font-medium text-white outline-none placeholder:text-slate-500"
            />
            {name.trim() && titleSuggestions.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {titleSuggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => { setName(suggestion); setError(""); }}
                    className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-[10px] font-medium text-slate-300 transition hover:border-white/[0.16] hover:text-white"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
            {nameCategoryHint && (
              <button
                type="button"
                onClick={() => {
                  setCategory(nameCategoryHint);
                  setError("");
                }}
                className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-sky-200/20 bg-sky-300/[0.08] px-2.5 py-1.5 text-[10px] font-semibold text-sky-100 transition hover:bg-sky-300/[0.14]"
              >
                Biasanya {categoryMeta[nameCategoryHint]?.label ?? nameCategoryHint} — pakai kategori ini
              </button>
            )}
          </div>

          {!isEditing && recentTemplates.length > 0 && (
            <div className="mt-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                Terakhir dipakai
              </p>
              <div className="mt-2 flex gap-2 overflow-x-auto pb-0.5">
                {recentTemplates.map((tx) => (
                  <button
                    key={`${tx.id}-tpl`}
                    type="button"
                    onClick={() => applyTemplate(tx)}
                    className="shrink-0 rounded-[14px] border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-left transition hover:border-sky-200/20 hover:bg-white/[0.05] active:scale-[0.98]"
                  >
                    <p className="max-w-[120px] truncate text-[11px] font-medium text-slate-200">{tx.name}</p>
                    <p className="mt-0.5 text-[10px] text-slate-400 tabular-nums">{formatRupiah(tx.amount)}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="mt-3 rounded-[20px] border border-white/[0.07] bg-white/[0.025] px-3.5 py-3 focus-within:border-sky-200/25">
            <label
              htmlFor="tx-pos"
              className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400"
            >
              Pos / kategori
            </label>
            <input
              id="tx-pos"
              type="text"
              value={pos}
              onChange={(event) => {
                setPos(event.target.value);
                setError("");
              }}
              onBlur={rememberCurrentPos}
              maxLength={60}
              list="tx-pos-options"
              autoComplete="off"
              placeholder="Contoh: biaya operasional"
              className="mt-1.5 w-full bg-transparent text-[12.5px] font-medium text-white outline-none placeholder:text-slate-500"
            />
            <datalist id="tx-pos-options">
              {posOptions.map((option) => (
                <option key={option} value={option} />
              ))}
            </datalist>
            {visiblePosTemplates.length > 0 && (
              <div className="mt-2.5">
                <p className="text-[9px] font-medium uppercase tracking-[0.1em] text-slate-500">
                  Sering dipakai
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {visiblePosTemplates.map((option) => {
                    const active = pos.trim().toLowerCase() === option.toLowerCase();
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => {
                          setPos(option);
                          setError("");
                        }}
                        aria-pressed={active}
                        className={`max-w-full truncate rounded-full border px-2.5 py-1 text-[10.5px] font-medium transition active:scale-[0.97] ${
                          active
                            ? "border-sky-200/30 bg-sky-300/[0.12] text-sky-100"
                            : "border-white/[0.09] bg-white/[0.03] text-slate-300 hover:border-sky-200/25 hover:text-white"
                        }`}
                      >
                        {option}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="mt-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
              Kategori
            </p>
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              {categories.map((item) => {
                const meta = categoryMeta[item];
                const active = category === item;
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => selectCategory(item)}
                    aria-pressed={active}
                    className={`flex items-center gap-1.5 rounded-[14px] border px-2 py-2 text-left text-[10.5px] font-semibold transition ${
                      active
                        ? "border-sky-200/25 bg-white/[0.07] text-white"
                        : "border-white/[0.06] bg-white/[0.022] text-slate-400 hover:border-white/[0.12]"
                    }`}
                  >
                    <span
                      className="grid h-6 w-6 shrink-0 place-items-center rounded-[8px]"
                      style={{ background: meta.soft, color: meta.accent }}
                    >
                      <CategoryIcon category={item} size={12} />
                    </span>
                    <span className="truncate">{meta.label.split(" ")[0]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div ref={accountRef} tabIndex={-1} className="mt-4 outline-none">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
              Sumber dana{" "}
              <span className="font-medium normal-case tracking-normal text-slate-500">
                (opsional)
              </span>
            </p>
            {accounts.length === 0 && (
              <p className="mt-1.5 text-[10.5px] font-medium leading-relaxed text-slate-500">
                Belum ada sumber dana. Tetap bisa disimpan — atur sumber
                dananya kapan saja.
              </p>
            )}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {accounts.map((item) => {
                const active = account === item.bank;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setAccount(item.bank)}
                    aria-pressed={active}
                    className={`flex items-center gap-1.5 rounded-full border px-3 py-2 text-[10.5px] font-semibold transition ${
                      active
                        ? "border-sky-200/25 bg-sky-300/[0.1] text-white"
                        : "border-white/[0.07] bg-white/[0.03] text-slate-400 hover:border-white/[0.12]"
                    }`}
                  >
                    <Landmark size={12} strokeWidth={1.9} />
                    {item.bank}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setAccount("");
                  setError("");
                }}
                aria-pressed={account === ""}
                className={`flex items-center gap-1.5 rounded-full border px-3 py-2 text-[10.5px] font-semibold transition ${
                  account === ""
                    ? "border-white/[0.18] bg-white/[0.09] text-white"
                    : "border-dashed border-white/[0.12] bg-white/[0.02] text-slate-400 hover:border-white/[0.2] hover:text-slate-200"
                }`}
              >
                <Clock size={12} strokeWidth={1.9} />
                Diatur nanti
              </button>
            </div>
            {onOpenAccountSettings && (
              <button
                type="button"
                onClick={onOpenAccountSettings}
                className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-sky-200/15 bg-sky-300/[0.06] px-3 py-1.5 text-[10px] font-semibold text-sky-100/90 transition hover:bg-sky-300/[0.1] active:scale-[0.98]"
              >
                <Landmark size={11} strokeWidth={1.9} />
                Atur sumber dana
              </button>
            )}
          </div>

          <div className="mt-4 grid grid-cols-[1.1fr_1fr] gap-2">
            <div className="rounded-[18px] border border-white/[0.07] bg-white/[0.025] px-3 py-2.5 focus-within:border-sky-200/25">
              <label
                htmlFor="tx-date"
                className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400"
              >
                <CalendarDays size={11} strokeWidth={1.9} />
                Tanggal
              </label>
              <input
                id="tx-date"
                type="date"
                value={dateValue}
                onChange={(event) => {
                  setDateValue(event.target.value);
                  setError("");
                }}
                className="mt-1 w-full bg-transparent text-[11px] font-medium text-slate-200 outline-none"
              />
            </div>

            <div className="rounded-[18px] border border-white/[0.07] bg-white/[0.025] px-3 py-2.5 focus-within:border-sky-200/25">
              <label
                htmlFor="tx-note"
                className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400"
              >
                <StickyNote size={11} strokeWidth={1.9} />
                Catatan
              </label>
              <input
                id="tx-note"
                type="text"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={80}
                placeholder="Opsional"
                className="mt-1 w-full bg-transparent text-[11px] font-medium text-slate-200 outline-none placeholder:text-slate-500"
              />
            </div>
          </div>

          {!isEditing && debtSignal.matched && debtRoute === null && (
            <div className="mt-3 rounded-[20px] border border-[#FFCE8F]/20 bg-[#FFCE8F]/[0.055] px-3.5 py-3">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#FFD9A8]">
                <HandCoins size={12} strokeWidth={2} />
                Terdeteksi &ldquo;{debtSignal.matched}&rdquo;
              </p>
              <p className="mt-1.5 text-[11px] font-medium text-slate-300">
                Catat sebagai apa?
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                {["receivable", "payable"].map((direction) => {
                  const meta = DEBT_DIRECTIONS[direction];
                  const suggested = debtSignal.suggested === direction;
                  return (
                    <button
                      key={direction}
                      type="button"
                      onClick={() => setDebtRoute(direction)}
                      className="rounded-[14px] border border-white/[0.09] bg-white/[0.035] px-2.5 py-2 text-left transition hover:border-white/[0.16] hover:bg-white/[0.06] active:scale-[0.98]"
                    >
                      <span
                        className="flex items-center gap-1 text-[11px] font-bold"
                        style={{ color: meta.accent }}
                      >
                        {direction === "receivable" ? (
                          <ArrowUpRight size={12} strokeWidth={2.2} />
                        ) : (
                          <ArrowDownLeft size={12} strokeWidth={2.2} />
                        )}
                        {meta.label}
                      </span>
                      <span className="mt-0.5 block text-[9.5px] font-medium text-slate-400">
                        {direction === "receivable" ? "uang keluar" : "uang masuk"}
                      </span>
                      {suggested && (
                        <span className="mt-1 inline-block rounded-full bg-white/[0.08] px-1.5 py-0.5 text-[8px] font-semibold text-white/70">
                          Disarankan
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setDebtRoute("dismissed")}
                className="mt-2 w-full rounded-[12px] border border-white/[0.07] bg-white/[0.02] py-2 text-[10px] font-semibold text-slate-400 transition hover:bg-white/[0.05] hover:text-slate-200"
              >
                Simpan sebagai transaksi biasa
              </button>
            </div>
          )}

          {!isEditing && debtMeta && (
            <div
              className="mt-3 rounded-[18px] border px-3.5 py-3"
              style={{ borderColor: `${debtMeta.accent}33`, background: debtMeta.soft }}
            >
              <div className="flex items-start gap-2.5">
                <HandCoins
                  size={16}
                  strokeWidth={2}
                  className="mt-0.5 shrink-0"
                  style={{ color: debtMeta.accent }}
                />
                <div className="min-w-0 flex-1">
                  <p
                    className="text-[9.5px] font-semibold uppercase tracking-[0.12em]"
                    style={{ color: debtMeta.accent }}
                  >
                    Akan dicatat sebagai {debtMeta.label}
                  </p>
                  <p className="mt-1 truncate text-[11.5px] font-semibold text-white">
                    {name.trim() || "Nama belum diisi"}
                    <span className="font-medium text-slate-400">
                      {" · "}
                      {amount > 0 ? formatRupiah(amount) : "Nominal belum diisi"}
                    </span>
                  </p>
                  {!account && (
                    <p className="mt-1 text-[10px] font-medium text-slate-400">
                      Tanpa sumber dana — saldo tidak berubah, atur kapan saja.
                    </p>
                  )}
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setDebtRoute(null)}
                  className="rounded-full border border-white/[0.1] bg-white/[0.04] px-2.5 py-1.5 text-[9.5px] font-semibold text-slate-300 transition hover:bg-white/[0.07] hover:text-white"
                >
                  Ubah arah
                </button>
                <button
                  type="button"
                  onClick={() => setDebtRoute("dismissed")}
                  className="rounded-full border border-white/[0.1] bg-white/[0.04] px-2.5 py-1.5 text-[9.5px] font-semibold text-slate-300 transition hover:bg-white/[0.07] hover:text-white"
                >
                  Jadikan transaksi biasa
                </button>
              </div>
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="mt-3 rounded-[14px] border border-[#FFCE8F]/20 bg-[#FFCE8F]/[0.07] px-3 py-2 text-[10.5px] font-medium text-[#FFD9A8]"
            >
              {error}
            </p>
          )}

          <div className="mt-5 flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-[16px] border border-white/[0.08] bg-white/[0.035] px-4 py-3.5 text-[11px] font-semibold text-slate-300 transition hover:bg-white/[0.06] active:scale-[0.98]"
            >
              Batal
            </button>
            <button
              type="submit"
              aria-disabled={!isValid}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-[16px] py-3.5 text-[11px] font-bold transition active:scale-[0.98] ${
                isValid
                  ? "bg-[#CFEDFF] text-[#07131F] shadow-[0_14px_30px_-14px_rgba(180,228,255,.8)] hover:bg-[#E2F6FF]"
                  : "bg-white/[0.05] text-slate-500 hover:bg-white/[0.08]"
              }`}
            >
              <Check size={14} strokeWidth={2.6} />
              {isEditing ? "Simpan perubahan" : "Simpan transaksi"}
            </button>
          </div>

          {!isValid && !error && (
            <p className="mt-2.5 text-center text-[9.5px] font-medium text-slate-500">
              Lengkapi dulu: {missingHint}
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
