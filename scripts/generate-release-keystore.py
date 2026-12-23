"""Buat keystore rilis Android (PKCS12) untuk ZhKas tanpa butuh Java keytool.

Pemakaian:
    pip install cryptography
    python scripts/generate-release-keystore.py

Menulis:
    <OUT_DIR>/zhkas-release.p12   (keystore, JANGAN di-commit)
    <OUT_DIR>/SECRETS.txt         (nilai untuk 4 secret GitHub Actions)
"""

import base64
import datetime
import os
import secrets
import string

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.serialization import pkcs12
from cryptography.x509.oid import NameOID

OUT_DIR = os.environ.get("KEYSTORE_DIR", os.path.expanduser("~/zhkas-keystore"))
ALIAS = "zhkas-release"


def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    password = "".join(
        secrets.choice(string.ascii_letters + string.digits) for _ in range(28)
    )

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    now = datetime.datetime.now(datetime.timezone.utc)
    name = x509.Name(
        [
            x509.NameAttribute(NameOID.COUNTRY_NAME, "ID"),
            x509.NameAttribute(NameOID.ORGANIZATION_NAME, "ZhKas"),
            x509.NameAttribute(NameOID.COMMON_NAME, "ZhKas Release"),
        ]
    )
    cert = (
        x509.CertificateBuilder()
        .subject_name(name)
        .issuer_name(name)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - datetime.timedelta(days=1))
        .not_valid_after(now + datetime.timedelta(days=365 * 30))
        .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
        .sign(key, hashes.SHA256())
    )

    p12 = pkcs12.serialize_key_and_certificates(
        name=ALIAS.encode(),
        key=key,
        cert=cert,
        cas=None,
        encryption_algorithm=serialization.BestAvailableEncryption(password.encode()),
    )

    ks_path = os.path.join(OUT_DIR, "zhkas-release.p12")
    with open(ks_path, "wb") as f:
        f.write(p12)

    # Verifikasi keystore bisa dibuka kembali sebelum dilaporkan sukses.
    with open(ks_path, "rb") as f:
        loaded_key, loaded_cert, _ = pkcs12.load_key_and_certificates(
            f.read(), password.encode()
        )
    assert loaded_key is not None and loaded_cert is not None

    b64 = base64.b64encode(p12).decode()
    with open(os.path.join(OUT_DIR, "SECRETS.txt"), "w", encoding="utf-8") as f:
        f.write(f"ANDROID_KEYSTORE_BASE64={b64}\n")
        f.write(f"ANDROID_KEYSTORE_PASSWORD={password}\n")
        f.write(f"ANDROID_KEY_ALIAS={ALIAS}\n")
        f.write(f"ANDROID_KEY_PASSWORD={password}\n")

    print("Keystore dibuat & terverifikasi:", ks_path)
    print("Secret lengkap tersimpan di SECRETS.txt")


if __name__ == "__main__":
    main()
