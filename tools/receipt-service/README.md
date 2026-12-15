# Receipt Scanner Service (dev/QA saja — bukan bagian aplikasi)

Salinan `receipt_scanner.py` untuk pemakaian di PC development. Aplikasi
ZhKas (APK Android & web GitHub Pages) **tidak** memanggil service ini:
scan di app berjalan lokal memakai Tesseract.js (`src/lib/receiptOcr.js`),
yang parsernya di-port dari modul ini (lihat `tests/receiptParser.test.js`).

## Menjalankan

```bash
pip install -r requirements.txt   # hanya untuk mode OCR offline
# Mode AI Vision (butuh kunci & internet, data gambar keluar perangkat):
#   set GEMINI_API_KEY=...        (Windows) / export GEMINI_API_KEY=... (Linux/macOS)
python receipt_scanner.py --serve --port 8000
# Endpoint: POST /scan  body JSON {"image_base64": "..."} atau {"raw_text": "...", "mode": "auto|ai|ocr"}

# Sekali jalan via CLI:
python receipt_scanner.py path/foto-struk.jpg --mode ocr --pretty
python receipt_scanner.py --text-file hasil-ocr.txt --pretty
```

Binary `tesseract` juga harus terpasang di sistem untuk mode OCR offline.

Jangan pernah membundel `GEMINI_API_KEY` ke dalam APK/web build.
Server bawaan bind ke `127.0.0.1` — tidak dirancang untuk diakses dari HP pengguna.
