#!/usr/bin/env python3
import os
import sys
import base64
import re

def main():
    if len(sys.argv) < 2:
        print("Usage: decode_keystore.py <output_file>", file=sys.stderr)
        sys.exit(1)

    out_path = sys.argv[1]
    s = os.environ.get("KEYSTORE_B64", "")

    # Strip variable name if pasted with prefix
    if "ANDROID_KEYSTORE_BASE64=" in s:
        s = s.split("ANDROID_KEYSTORE_BASE64=", 1)[1]
    elif "KEYSTORE_B64=" in s:
        s = s.split("KEYSTORE_B64=", 1)[1]

    # Strip leading/trailing quotes
    s = s.strip("'\"")

    # Filter to only base64 characters
    s = re.sub(r"[^A-Za-z0-9+/=]", "", s)

    if not s:
        print("::error::KEYSTORE_B64 is empty or contains no valid base64 characters", file=sys.stderr)
        sys.exit(1)

    try:
        raw = base64.b64decode(s)
    except Exception as e:
        print(f"::error::base64 decode failed: {e}", file=sys.stderr)
        sys.exit(1)

    if len(raw) == 0:
        print("::error::Decoded keystore is 0 bytes", file=sys.stderr)
        sys.exit(1)

    with open(out_path, "wb") as f:
        f.write(raw)

    print(f"Keystore successfully decoded: {len(raw)} bytes saved to {out_path}")

if __name__ == "__main__":
    main()
