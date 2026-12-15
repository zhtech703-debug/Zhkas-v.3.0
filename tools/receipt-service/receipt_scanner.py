#!/usr/bin/env python3
"""
Receipt Scanner Tool (Alat Scan Struk & Resi Indonesia)
======================================================
Modul & CLI/API untuk memindai struk belanja (Indomaret, Alfamart, supermarket),
resi bank/ATM/transfer/QRIS, struk SPBU (Pertamina, Shell, dll.), restoran, dan
struk belanja lainnya ke dalam format JSON terstruktur untuk aplikasi pencatatan keuangan.

Mendukung 3 mode:
1. AI Vision (Gemini API) - Akurasi tertinggi untuk foto struk buram/kusut/tulisan tangan.
2. Offline OCR (OpenCV + Tesseract) - Berjalan lokal tanpa koneksi internet/API key.
3. Text Parser - Memparsing teks mentah hasil OCR (mis. dari Google ML Kit / Tesseract.js).

Penggunaan CLI:
    python receipt_scanner.py path/to/struk.jpg
    python receipt_scanner.py path/to/struk.jpg --mode ocr --pretty
    python receipt_scanner.py --serve --port 8000
"""

from __future__ import annotations

import argparse
import base64
from dataclasses import asdict, dataclass, field
from datetime import datetime
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import mimetypes
import os
from pathlib import Path
import re
import sys
from typing import Any, Literal
import urllib.error
import urllib.request

ReceiptType = Literal["supermarket", "spbu", "bank", "restoran", "lainnya"]
EngineMode = Literal["auto", "ai", "ocr"]


@dataclass
class ReceiptItem:
    name: str
    qty: float = 1.0
    unit_price: float | None = None
    total_price: float = 0.0


@dataclass
class ReceiptData:
    receipt_type: ReceiptType
    category: str
    merchant_name: str
    transaction_date: str | None = None
    transaction_time: str | None = None
    currency: str = "IDR"
    subtotal: float | None = None
    tax: float | None = None
    discount: float | None = None
    admin_fee: float | None = None
    total_amount: float = 0.0
    payment_method: str = "Lainnya"
    reference_number: str | None = None
    items: list[ReceiptItem] = field(default_factory=list)
    metadata: dict[str, Any] = field(default_factory=dict)
    engine_used: str = "text-parser"
    raw_text: str = ""

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    def to_json(self, indent: int | None = 2) -> str:
        return json.dumps(self.to_dict(), ensure_ascii=False, indent=indent)


# ==============================================================================
# 1. KONSTANTA & PEMETAAN KATEGORI INDONESIA
# ==============================================================================

SUPERMARKET_KEYWORDS = [
    "indomaret", "alfamart", "alfamidi", "superindo", "hypermart",
    "transmart", "lotte mart", "lottemart", "carrefour", "hero",
    "ranch market", "farmers market", "lawson", "circle k", "familymart",
    "yogya", "borma", "tiptop", "hari hari", "naga swalayan", "swalayan",
    "minimarket", "supermarket", "toko", "mart", "ppn", "tunai", "kembali",
]

SPBU_KEYWORDS = [
    "pertamina", "spbu", "shell", "bp-akr", "vivo", "pertalite",
    "pertamax", "solar", "biosolar", "dexlite", "pertamina dex",
    "liter", "ltr", "pompa", "nozzle", "bbm", "v-power", "revvo",
]

BANK_KEYWORDS = [
    "bca", "bri", "mandiri", "bni", "bsi", "cimb", "danamon", "permata",
    "btn", "bank jago", "seabank", "ocbc", "panin", "maybank", "mega",
    "transfer", "tarik tunai", "setor tunai", "pembayaran", "top up",
    "briva", "virtual account", "bi-fast", "bifast", "qris", "edc",
    "atm", "no. ref", "no ref", "referensi", "biaya admin", "saldo",
    "gopay", "ovo", "dana", "shopeepay", "linkaja", "livin", "brimo",
]

RESTAURANT_KEYWORDS = [
    "restoran", "resto", "cafe", "kafe", "coffee", "kopi", "warung",
    "kedai", "bakery", "bistro", "kfc", "mcdonald", "hokben", "solaria",
    "starbucks", "janji jiwa", "fore", "mixue", "gacoan", "pb1",
    "service charge", "dine in", "take away", "meja", "table",
]

CATEGORY_MAP = {
    "supermarket": "Belanja Harian",
    "spbu": "Transportasi & BBM",
    "bank": "Transfer & Perbankan",
    "restoran": "Makanan & Minuman",
    "lainnya": "Belanja Lainnya",
}

MONTH_MAP_ID = {
    "jan": "01", "januari": "01",
    "feb": "02", "februari": "02",
    "mar": "03", "maret": "03",
    "apr": "04", "april": "04",
    "mei": "05", "may": "05",
    "jun": "06", "juni": "06",
    "jul": "07", "juli": "07",
    "agu": "08", "agustus": "08", "aug": "08",
    "sep": "09", "september": "09",
    "okt": "10", "oktober": "10", "oct": "10",
    "nov": "11", "november": "11",
    "des": "12", "desember": "12", "dec": "12",
}


# ==============================================================================
# 2. UTILITAS PARSING ANGKA, TANGGAL, & TEKS RUPIAH
# ==============================================================================

def parse_idr_amount(raw: str) -> float | None:
    """Konversi string nominal rupiah (mis. 'Rp 150.000,00' atau '45,500') ke float."""
    if not raw:
        return None
    cleaned = raw.strip()
    cleaned = re.sub(r"(?i)rp\.?\s*", "", cleaned)
    cleaned = re.sub(r"[^\d.,-]", "", cleaned)
    if not cleaned:
        return None

    # Pola Indonesia: 150.000,00 -> hapus titik ribuan, ganti koma desimal
    if re.match(r"^\d{1,3}(\.\d{3})+(,\d{1,2})?$", cleaned):
        cleaned = cleaned.replace(".", "").replace(",", ".")
    # Pola Inggris/EDC: 150,000.00 -> hapus koma ribuan
    elif re.match(r"^\d{1,3}(,\d{3})+(\.\d{1,2})?$", cleaned):
        cleaned = cleaned.replace(",", "")
    # Ribuan pakai titik tanpa desimal: 45.000
    elif re.match(r"^\d+(\.\d{3})+$", cleaned):
        cleaned = cleaned.replace(".", "")
    # Ribuan pakai koma tanpa desimal: 45,000
    elif re.match(r"^\d+(,\d{3})+$", cleaned):
        cleaned = cleaned.replace(",", "")
    else:
        cleaned = cleaned.replace(",", ".")

    try:
        val = float(cleaned)
        return val if val >= 0 else None
    except ValueError:
        return None


def parse_date_id(text: str) -> str | None:
    """Ekstrak tanggal dari teks struk dan normalisasi ke YYYY-MM-DD."""
    # Format DD/MM/YYYY atau DD-MM-YYYY atau DD.MM.YY
    m = re.search(r"\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})\b", text)
    if m:
        d, mo, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
        if y < 100:
            y += 2000
        if 1 <= mo <= 12 and 1 <= d <= 31:
            return f"{y:04d}-{mo:02d}-{d:02d}"

    # Format YYYY-MM-DD atau YYYY/MM/DD
    m = re.search(r"\b(20\d{2})[/\-.](\d{1,2})[/\-.](\d{1,2})\b", text)
    if m:
        y, mo, d = int(m.group(1)), int(m.group(2)), int(m.group(3))
        if 1 <= mo <= 12 and 1 <= d <= 31:
            return f"{y:04d}-{mo:02d}-{d:02d}"

    # Format 15 Des 2026 atau 15 Desember 2026
    m = re.search(
        r"\b(\d{1,2})\s+([A-Za-z]{3,9})\s+(20\d{2})\b",
        text,
        flags=re.IGNORECASE,
    )
    if m:
        d = int(m.group(1))
        mo_str = MONTH_MAP_ID.get(m.group(2).lower())
        y = int(m.group(3))
        if mo_str and 1 <= d <= 31:
            return f"{y:04d}-{mo_str}-{d:02d}"

    return None


def parse_time_id(text: str) -> str | None:
    """Ekstrak jam transaksi (HH:MM)."""
    m = re.search(r"\b([01]?\d|2[0-3])[:.]([0-5]\d)(?:[:.]([0-5]\d))?\b", text)
    if m:
        return f"{int(m.group(1)):02d}:{int(m.group(2)):02d}"
    return None


def detect_receipt_type(text: str) -> ReceiptType:
    """Klasifikasikan jenis struk berdasarkan kata kunci domain."""
    lower = text.lower()
    scores = {
        "spbu": sum(2 if kw in lower else 0 for kw in SPBU_KEYWORDS),
        "bank": sum(2 if kw in lower else 0 for kw in BANK_KEYWORDS),
        "supermarket": sum(1 for kw in SUPERMARKET_KEYWORDS if kw in lower),
        "restoran": sum(1 for kw in RESTAURANT_KEYWORDS if kw in lower),
    }
    # Boost khusus untuk indikator kuat
    if any(k in lower for k in ["pertamina", "spbu", "pertalite", "pertamax", "dexlite", "shell"]):
        scores["spbu"] += 5
    if any(k in lower for k in ["transfer", "tarik tunai", "briva", "virtual account", "bi-fast", "resi atm"]):
        scores["bank"] += 5
    if any(k in lower for k in ["indomaret", "alfamart", "alfamidi", "superindo", "hypermart"]):
        scores["supermarket"] += 5

    best_type = max(scores, key=lambda k: scores[k])
    if scores[best_type] == 0:
        return "lainnya"
    return best_type  # type: ignore[return-value]


def detect_payment_method(text: str) -> str:
    lower = text.lower()
    if "qris" in lower:
        return "QRIS"
    if any(k in lower for k in ["gopay", "ovo", "dana", "shopeepay", "linkaja", "e-wallet"]):
        return "E-Wallet"
    if any(k in lower for k in ["transfer", "bi-fast", "va ", "virtual account"]):
        return "Transfer"
    if any(k in lower for k in ["debit", "flazz", "brizzi", "e-money", "tapcash"]):
        return "Debit"
    if any(k in lower for k in ["kredit", "credit", "visa", "mastercard"]):
        return "Kredit"
    if any(k in lower for k in ["tunai", "cash", "kembali"]):
        return "Tunai"
    return "Lainnya"


def extract_merchant_name(lines: list[str], receipt_type: ReceiptType) -> str:
    """Ambil nama merchant/toko/bank dari baris awal struk."""
    known_brands = [
        "INDOMARET", "ALFAMART", "ALFAMIDI", "SUPERINDO", "HYPERMART",
        "TRANSMART", "PERTAMINA", "SHELL", "BP-AKR", "VIVO",
        "BANK BCA", "BCA", "BANK BRI", "BRI", "BANK MANDIRI", "MANDIRI",
        "BANK BNI", "BNI", "BSI", "CIMB NIAGA", "BANK JAGO", "SEABANK",
        "KFC", "MCDONALD", "STARBUCKS", "HOKBEN", "SOLARIA", "LAWSON",
    ]
    joined_top = "\n".join(lines[:6]).upper()
    for brand in known_brands:
        if brand in joined_top:
            return brand.title()

    for line in lines[:5]:
        clean = line.strip()
        if len(clean) >= 3 and not re.match(r"^[\d\W]+$", clean):
            if not any(skip in clean.lower() for skip in ["jalan", "jl.", "telp", "npwp", "tanggal", "tgl"]):
                return clean[:60]

    return f"Merchant {receipt_type.title()}"


# ==============================================================================
# 3. PARSER TEKS STRUK (SUPERMARKET, SPBU, BANK, RESTORAN, LAINNYA)
# ==============================================================================

def _extract_labeled_amount(text: str, labels: list[str]) -> float | None:
    pattern = r"(?im)^.*?(?:" + "|".join(labels) + r")\s*[:=]?\s*(?:rp\.?\s*)?([\d.,]+)"
    matches = re.findall(pattern, text)
    if not matches:
        return None
    for raw_val in reversed(matches):
        val = parse_idr_amount(raw_val)
        if val is not None and val > 0:
            return val
    return None


def _extract_items_supermarket(lines: list[str]) -> list[ReceiptItem]:
    items: list[ReceiptItem] = []
    ignore_words = [
        "total", "subtotal", "sub total", "tunai", "cash", "kembali", "change",
        "ppn", "pajak", "tax", "diskon", "discount", "hemat", "voucher",
        "debit", "kredit", "qris", "bayar", "qty", "harga",
    ]
    for i, line in enumerate(lines):
        clean = line.strip()
        if not clean or any(w in clean.lower() for w in ignore_words):
            continue

        # Pola 1 baris: "INDOMIE GORENG 2 x 3.100 6.200" atau "AQUA 600ML 3.500"
        m_full = re.match(
            r"^([A-Za-z0-9\s./\-&]+?)\s+(\d+)\s*[xX*]\s*([\d.,]+)\s+([\d.,]+)$",
            clean,
        )
        if m_full:
            name = m_full.group(1).strip()
            qty = float(m_full.group(2))
            unit_p = parse_idr_amount(m_full.group(3))
            tot_p = parse_idr_amount(m_full.group(4))
            if tot_p is not None and tot_p >= 100:
                items.append(ReceiptItem(name=name, qty=qty, unit_price=unit_p, total_price=tot_p))
            continue

        m_simple = re.match(r"^([A-Za-z][A-Za-z0-9\s./\-&]{2,35})\s+(?:Rp\.?\s*)?([\d.,]{3,12})$", clean)
        if m_simple:
            name = m_simple.group(1).strip()
            tot_p = parse_idr_amount(m_simple.group(2))
            if tot_p is not None and 100 <= tot_p <= 50_000_000:
                items.append(ReceiptItem(name=name, qty=1.0, unit_price=tot_p, total_price=tot_p))
            continue

        # Pola 2 baris (khas Indomaret/Alfamart):
        # Baris i: "NAMA PRODUK"
        # Baris i+1: "2  3.500  7.000"
        if i + 1 < len(lines) and re.match(r"^[A-Za-z]", clean) and len(clean) >= 3:
            next_line = lines[i + 1].strip()
            m_next = re.match(r"^(\d+)\s*[xX*]?\s*([\d.,]+)\s+([\d.,]+)$", next_line)
            if m_next:
                qty = float(m_next.group(1))
                unit_p = parse_idr_amount(m_next.group(2))
                tot_p = parse_idr_amount(m_next.group(3))
                if tot_p is not None and tot_p >= 100:
                    items.append(ReceiptItem(name=clean[:50], qty=qty, unit_price=unit_p, total_price=tot_p))
    return items


def parse_receipt_text(raw_text: str, engine_used: str = "text-parser") -> ReceiptData:
    """
    Memparsing teks mentah struk belanja, SPBU, atau resi bank menjadi ReceiptData.
    Fungsi ini bisa langsung dipanggil dari backend aplikasi pencatatan keuangan Anda.
    """
    lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip()]
    receipt_type = detect_receipt_type(raw_text)
    merchant_name = extract_merchant_name(lines, receipt_type)
    tx_date = parse_date_id(raw_text) or datetime.now().strftime("%Y-%m-%d")
    tx_time = parse_time_id(raw_text)
    payment_method = detect_payment_method(raw_text)

    subtotal = _extract_labeled_amount(raw_text, [r"sub\s*total", r"harga\s*jual", r"nominal"])
    tax = _extract_labeled_amount(raw_text, [r"ppn", r"pb1", r"pajak", r"tax"])
    discount = _extract_labeled_amount(raw_text, [r"diskon", r"discount", r"potongan", r"hemat"])
    admin_fee = _extract_labeled_amount(raw_text, [r"biaya\s*admin", r"admin\s*fee", r"adm"])
    total_amount = _extract_labeled_amount(
        raw_text,
        [r"grand\s*total", r"total\s*bayar", r"total\s*belanja", r"total\s*harga", r"jumlah\s*bayar", r"\btotal\b", r"nominal\s*transfer"],
    )

    ref_match = re.search(
        r"(?i)(?:no\.?\s*ref(?:erensi)?|ref\s*no|no\.?\s*struk|no\.?\s*transaksi|trace\s*no)\s*[:=#]?\s*([A-Z0-9\-]{5,30})",
        raw_text,
    )
    reference_number = ref_match.group(1) if ref_match else None

    items: list[ReceiptItem] = []
    metadata: dict[str, Any] = {}

    if receipt_type == "spbu":
        fuel_match = re.search(
            r"(?i)\b(pertalite|pertamax\s*turbo|pertamax|solar|biosolar|dexlite|pertamina\s*dex|v-power|super|revvo\s*\d*)\b",
            raw_text,
        )
        fuel_type = fuel_match.group(1).title() if fuel_match else "BBM"
        liter_match = re.search(r"(?i)(?:volume|liter|qty|jumlah)\s*[:=]?\s*([\d.,]+)\s*(?:l|ltr|liter)?", raw_text)
        if not liter_match:
            liter_match = re.search(r"([\d.,]+)\s*(?:L|LTR|Liter)\b", raw_text)
        liters = float(liter_match.group(1).replace(",", ".")) if liter_match else None
        price_per_liter = _extract_labeled_amount(raw_text, [r"harga\s*/?\s*liter", r"price\s*/?\s*l", r"harga\s*satuan"])

        if total_amount is None and liters and price_per_liter:
            total_amount = round(liters * price_per_liter, 2)

        metadata = {"fuel_type": fuel_type, "liters": liters, "price_per_liter": price_per_liter}
        if total_amount:
            items.append(
                ReceiptItem(
                    name=f"BBM {fuel_type}",
                    qty=liters or 1.0,
                    unit_price=price_per_liter,
                    total_price=total_amount,
                )
            )

    elif receipt_type == "bank":
        tx_kind = "Transaksi Bank"
        lower = raw_text.lower()
        if "tarik tunai" in lower:
            tx_kind = "Tarik Tunai"
        elif "setor tunai" in lower:
            tx_kind = "Setor Tunai"
        elif "transfer" in lower:
            tx_kind = "Transfer"
        elif "pembayaran" in lower or "briva" in lower or "virtual account" in lower:
            tx_kind = "Pembayaran / VA"
        elif "top up" in lower:
            tx_kind = "Top Up"

        rek_match = re.search(r"(?i)(?:ke\s*rekening|tujuan|rek\.?\s*tujuan|no\.?\s*va)\s*[:=]?\s*([0-9*xX\-]{6,25})", raw_text)
        metadata = {
            "transaction_kind": tx_kind,
            "destination_account": rek_match.group(1) if rek_match else None,
        }
        if total_amount is None and subtotal is not None:
            total_amount = subtotal + (admin_fee or 0.0)
        if total_amount:
            items.append(ReceiptItem(name=tx_kind, qty=1.0, unit_price=subtotal or total_amount, total_price=total_amount))
        if payment_method == "Lainnya":
            payment_method = "Transfer"

    else:
        items = _extract_items_supermarket(lines)
        if total_amount is None and items:
            total_amount = sum(it.total_price for it in items)

    # Fallback jika total masih kosong: ambil angka rupiah terbesar di struk
    if total_amount is None:
        candidates = []
        for m in re.findall(r"(?:Rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+)", raw_text):
            val = parse_idr_amount(m)
            if val is not None and 500 <= val <= 500_000_000:
                candidates.append(val)
        total_amount = max(candidates) if candidates else 0.0

    return ReceiptData(
        receipt_type=receipt_type,
        category=CATEGORY_MAP.get(receipt_type, "Belanja Lainnya"),
        merchant_name=merchant_name,
        transaction_date=tx_date,
        transaction_time=tx_time,
        currency="IDR",
        subtotal=subtotal,
        tax=tax,
        discount=discount,
        admin_fee=admin_fee,
        total_amount=float(total_amount or 0.0),
        payment_method=payment_method,
        reference_number=reference_number,
        items=items,
        metadata=metadata,
        engine_used=engine_used,
        raw_text=raw_text.strip(),
    )


# ==============================================================================
# 4. ENGINE SCAN GAMBAR (GEMINI VISION API & OFFLINE OPENCV + TESSERACT OCR)
# ==============================================================================

GEMINI_PROMPT = """
Anda adalah sistem ekstraksi struk dan resi keuangan Indonesia berakurasi tinggi.
Analisis gambar struk/resi ini (bisa berupa struk supermarket/minimarket seperti Indomaret/Alfamart,
resi bank/ATM/transfer/QRIS, struk SPBU Pertamina/Shell, struk restoran, atau nota belanja lainnya).

Kembalikan HANYA JSON valid dengan struktur persis seperti berikut:
{
  "receipt_type": "supermarket | spbu | bank | restoran | lainnya",
  "category": "Belanja Harian | Transportasi & BBM | Transfer & Perbankan | Makanan & Minuman | Belanja Lainnya",
  "merchant_name": "string nama toko / bank / SPBU",
  "transaction_date": "YYYY-MM-DD atau null",
  "transaction_time": "HH:MM atau null",
  "currency": "IDR",
  "subtotal": number atau null,
  "tax": number atau null,
  "discount": number atau null,
  "admin_fee": number atau null,
  "total_amount": number (angka tanpa titik/koma ribuan, misal 45000),
  "payment_method": "Tunai | QRIS | Debit | Kredit | Transfer | E-Wallet | Lainnya",
  "reference_number": "string nomor referensi/struk atau null",
  "items": [
    {"name": "string", "qty": number, "unit_price": number atau null, "total_price": number}
  ],
  "metadata": {
    "fuel_type": "opsional untuk SPBU",
    "liters": "opsional angka liter untuk SPBU",
    "transaction_kind": "opsional untuk resi bank (Transfer/Tarik Tunai/QRIS/VA)",
    "destination_account": "opsional rekening tujuan"
  },
  "raw_text": "transkripsi teks penting dari struk"
}
"""


def scan_with_gemini_vision(
    image_path: str | Path,
    api_key: str | None = None,
    model: str = "gemini-2.5-flash",
) -> ReceiptData:
    """Scan gambar struk menggunakan Gemini Multimodal REST API (tanpa SDK tambahan)."""
    key = api_key or os.getenv("GEMINI_API_KEY")
    if not key:
        raise ValueError("GEMINI_API_KEY tidak ditemukan. Set environment variable GEMINI_API_KEY atau gunakan --mode ocr.")

    path = Path(image_path)
    if not path.exists():
        raise FileNotFoundError(f"File gambar tidak ditemukan: {path}")

    mime_type, _ = mimetypes.guess_type(str(path))
    if not mime_type or not mime_type.startswith("image/"):
        mime_type = "image/jpeg"

    img_b64 = base64.b64encode(path.read_bytes()).decode("utf-8")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}"

    payload = {
        "contents": [
            {
                "parts": [
                    {"text": GEMINI_PROMPT.strip()},
                    {"inline_data": {"mime_type": mime_type, "data": img_b64}},
                ]
            }
        ],
        "generationConfig": {
            "temperature": 0.1,
            "responseMimeType": "application/json",
        },
    }

    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=45) as resp:
            body = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="ignore")
        raise RuntimeError(f"Gemini API error ({exc.code}): {detail}") from exc

    text_out = body["candidates"][0]["content"]["parts"][0]["text"]
    parsed = json.loads(text_out)

    items = [
        ReceiptItem(
            name=str(it.get("name", "Item")),
            qty=float(it.get("qty") or 1.0),
            unit_price=float(it["unit_price"]) if it.get("unit_price") is not None else None,
            total_price=float(it.get("total_price") or 0.0),
        )
        for it in parsed.get("items", [])
    ]

    r_type = parsed.get("receipt_type", "lainnya")
    if r_type not in ("supermarket", "spbu", "bank", "restoran", "lainnya"):
        r_type = "lainnya"

    return ReceiptData(
        receipt_type=r_type,
        category=parsed.get("category") or CATEGORY_MAP[r_type],
        merchant_name=parsed.get("merchant_name") or "Tidak Diketahui",
        transaction_date=parsed.get("transaction_date"),
        transaction_time=parsed.get("transaction_time"),
        currency=parsed.get("currency") or "IDR",
        subtotal=parsed.get("subtotal"),
        tax=parsed.get("tax"),
        discount=parsed.get("discount"),
        admin_fee=parsed.get("admin_fee"),
        total_amount=float(parsed.get("total_amount") or 0.0),
        payment_method=parsed.get("payment_method") or "Lainnya",
        reference_number=parsed.get("reference_number"),
        items=items,
        metadata=parsed.get("metadata") or {},
        engine_used=f"gemini-vision ({model})",
        raw_text=parsed.get("raw_text") or "",
    )


def preprocess_image_for_ocr(image_path: str | Path) -> Any:
    """Pra-pemrosesan gambar struk thermal agar lebih tajam dibaca Tesseract."""
    try:
        import cv2
    except ImportError as exc:
        raise ImportError(
            "opencv-python belum terpasang. Jalankan: pip install opencv-python pytesseract pillow"
        ) from exc

    img = cv2.imread(str(image_path))
    if img is None:
        raise ValueError(f"Gagal membaca gambar: {image_path}")

    # Perbesar gambar kecil agar OCR angka/titik ribuan lebih akurat
    h, w = img.shape[:2]
    if w < 1000:
        scale = 1000.0 / max(w, 1)
        img = cv2.resize(img, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    denoised = cv2.bilateralFilter(gray, 9, 75, 75)
    thresh = cv2.adaptiveThreshold(
        denoised, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 31, 15
    )
    return thresh


def scan_with_offline_ocr(image_path: str | Path, lang: str = "ind+eng") -> ReceiptData:
    """Scan gambar struk secara offline menggunakan OpenCV + Tesseract OCR."""
    try:
        import pytesseract
    except ImportError as exc:
        raise ImportError(
            "pytesseract belum terpasang. Jalankan: pip install pytesseract opencv-python pillow"
        ) from exc

    processed = preprocess_image_for_ocr(image_path)
    config = "--oem 3 --psm 6"
    try:
        raw_text = pytesseract.image_to_string(processed, lang=lang, config=config)
    except pytesseract.TesseractError:
        # Fallback ke eng jika language pack 'ind' belum terinstal
        raw_text = pytesseract.image_to_string(processed, lang="eng", config=config)

    return parse_receipt_text(raw_text, engine_used="tesseract-ocr")


class ReceiptScanner:
    """Kelas utama pemindai struk untuk diintegrasikan ke aplikasi pencatatan keuangan."""

    def __init__(self, gemini_api_key: str | None = None, model: str = "gemini-2.5-flash"):
        self.gemini_api_key = gemini_api_key or os.getenv("GEMINI_API_KEY")
        self.model = model

    def scan(self, image_path: str | Path, mode: EngineMode = "auto") -> ReceiptData:
        if mode == "ai":
            return scan_with_gemini_vision(image_path, api_key=self.gemini_api_key, model=self.model)
        if mode == "ocr":
            return scan_with_offline_ocr(image_path)

        # Mode auto: gunakan AI Vision jika API key tersedia, jika tidak fallback ke OCR
        if self.gemini_api_key:
            try:
                return scan_with_gemini_vision(image_path, api_key=self.gemini_api_key, model=self.model)
            except Exception:
                return scan_with_offline_ocr(image_path)
        return scan_with_offline_ocr(image_path)

    def scan_text(self, raw_text: str) -> ReceiptData:
        """Parsing langsung jika frontend/mobile app sudah mengirim teks hasil OCR."""
        return parse_receipt_text(raw_text, engine_used="text-parser")


# ==============================================================================
# 5. MINI HTTP API SERVER (SIAP PAKAI UNTUK INTEGRASI FRONTEND OPENCODE)
# ==============================================================================

def run_http_server(host: str = "127.0.0.1", port: int = 8000) -> None:
    """Menjalankan REST API lokal: POST /scan dengan JSON {'image_base64': ...} atau {'raw_text': ...}."""
    scanner = ReceiptScanner()

    class Handler(BaseHTTPRequestHandler):
        def _send_json(self, status: int, data: dict[str, Any]) -> None:
            body = json.dumps(data, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_OPTIONS(self) -> None:
            self.send_response(204)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.end_headers()

        def do_POST(self) -> None:
            if self.path != "/scan":
                self._send_json(404, {"error": "Endpoint tidak ditemukan. Gunakan POST /scan"})
                return

            length = int(self.headers.get("Content-Length", "0"))
            raw_body = self.rfile.read(length)
            try:
                payload = json.loads(raw_body.decode("utf-8"))
            except json.JSONDecodeError:
                self._send_json(400, {"error": "Body harus berupa JSON valid"})
                return

            try:
                if "raw_text" in payload and payload["raw_text"]:
                    result = scanner.scan_text(payload["raw_text"])
                    self._send_json(200, {"status": "ok", "data": result.to_dict()})
                    return

                if "image_base64" in payload and payload["image_base64"]:
                    b64 = payload["image_base64"]
                    if "," in b64:
                        b64 = b64.split(",", 1)[1]
                    import tempfile
                    with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as tmp:
                        tmp.write(base64.b64decode(b64))
                        tmp_path = tmp.name
                    try:
                        mode = payload.get("mode", "auto")
                        result = scanner.scan(tmp_path, mode=mode)
                        self._send_json(200, {"status": "ok", "data": result.to_dict()})
                    finally:
                        Path(tmp_path).unlink(missing_ok=True)
                    return

                self._send_json(400, {"error": "Kirim 'image_base64' atau 'raw_text' pada payload JSON"})
            except Exception as exc:
                self._send_json(500, {"error": str(exc)})

    server = HTTPServer((host, port), Handler)
    print(f"Receipt Scanner API berjalan di http://{host}:{port}/scan")
    server.serve_forever()


# ==============================================================================
# 6. ENTRY POINT CLI
# ==============================================================================

def main() -> int:
    parser = argparse.ArgumentParser(
        description="Alat Scan Struk Belanja, Resi Bank, Supermarket, & SPBU ke JSON"
    )
    parser.add_argument("image", nargs="?", help="Path ke file gambar struk (jpg/png)")
    parser.add_argument("--mode", choices=["auto", "ai", "ocr"], default="auto", help="Mode ekstraksi")
    parser.add_argument("--text-file", help="Path file teks hasil OCR untuk di-parse langsung")
    parser.add_argument("--pretty", action="store_true", help="Format output JSON rapi")
    parser.add_argument("--serve", action="store_true", help="Jalankan mini REST API server")
    parser.add_argument("--port", type=int, default=8000, help="Port HTTP server (default: 8000)")
    args = parser.parse_args()

    if args.serve:
        run_http_server(port=args.port)
        return 0

    scanner = ReceiptScanner()
    if args.text_file:
        raw = Path(args.text_file).read_text(encoding="utf-8")
        result = scanner.scan_text(raw)
        print(result.to_json(indent=2 if args.pretty else None))
        return 0

    if not args.image:
        parser.print_help()
        return 1

    result = scanner.scan(args.image, mode=args.mode)
    print(result.to_json(indent=2 if args.pretty else None))
    return 0


if __name__ == "__main__":
    sys.exit(main())