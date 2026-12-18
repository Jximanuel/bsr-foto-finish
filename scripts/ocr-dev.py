"""Jalankan model OCR Python secara lokal: python scripts/ocr-dev.py  → http://127.0.0.1:5328/api/ocr"""
import os
import sys
from http.server import ThreadingHTTPServer

here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(here, "..", "api"))
for line in open(os.path.join(here, "..", ".env.local"), encoding="utf-8"):
    if "=" in line and not line.startswith("#"):
        k, v = line.rstrip("\n").split("=", 1)
        os.environ.setdefault(k.strip(), v)

from ocr import handler  # noqa: E402

print("OCR lokal di http://127.0.0.1:5328/api/ocr")
ThreadingHTTPServer(("127.0.0.1", 5328), handler).serve_forever()
