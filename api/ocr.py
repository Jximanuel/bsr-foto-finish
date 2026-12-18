"""
Model ML pembaca Lembar Juri Finish (Python).

POST /api/ocr  {"url": "<URL foto bertanda tangan dari Supabase Storage>"}
Header: x-ocr-secret: <OCR_SECRET>   (hanya dipanggil oleh server Next.js, bukan browser)

Memakai RapidOCR: model deep learning PaddleOCR PP-OCRv3 (DBNet untuk menemukan teks,
CRNN untuk membaca teks) yang dijalankan dengan ONNX Runtime di CPU.
Balasan: {"lines": [{"text", "conf", "box"}], "ms": <waktu baca>}
"""
import hmac
import json
import os
import sys
import time
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "_lib"))

import cv2  # noqa: E402
import numpy as np  # noqa: E402

MAX_BYTES = 8 * 1024 * 1024
_engine = None


def engine():
    global _engine
    if _engine is None:
        from rapidocr_onnxruntime import RapidOCR

        _engine = RapidOCR()
    return _engine


def allowed_host() -> str:
    url = os.environ.get("SUPABASE_URL") or os.environ.get("NEXT_PUBLIC_SUPABASE_URL") or ""
    return urllib.parse.urlparse(url).netloc


def read_image(url: str):
    u = urllib.parse.urlparse(url)
    if u.scheme != "https" or not u.netloc or u.netloc != allowed_host():
        raise ValueError("URL foto tidak diizinkan")
    with urllib.request.urlopen(url, timeout=20) as r:
        data = r.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise ValueError("Foto terlalu besar")
    img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Foto tidak bisa dibuka")
    return img


def prepare(img):
    """Foto disimpan ≤1280 px. Perbesar ke 1800 px agar tulisan kecil di lembar lebih mudah dibaca."""
    h, w = img.shape[:2]
    k = 1800 / max(h, w)
    if k > 1.05:
        img = cv2.resize(img, (int(w * k), int(h * k)), interpolation=cv2.INTER_CUBIC)
    return img


def recognize(img) -> dict:
    t = time.time()
    res, _ = engine()(prepare(img))
    lines = []
    for box, text, conf in res or []:
        lines.append({
            "text": str(text),
            "conf": round(float(conf), 3),
            "box": [[int(x), int(y)] for x, y in box],
        })
    return {"lines": lines, "ms": int((time.time() - t) * 1000)}


class handler(BaseHTTPRequestHandler):
    def _send(self, status: int, body: dict):
        raw = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        self._send(200, {"ok": True, "model": "RapidOCR PP-OCRv3 (ONNX)"})

    def do_POST(self):
        secret = os.environ.get("OCR_SECRET", "")
        given = self.headers.get("x-ocr-secret", "")
        if not secret or not hmac.compare_digest(secret, given):
            return self._send(401, {"error": "Tidak diizinkan"})
        try:
            n = int(self.headers.get("Content-Length") or 0)
            body = json.loads(self.rfile.read(min(n, 10_000)) or b"{}")
            img = read_image(str(body.get("url", "")))
            self._send(200, recognize(img))
        except ValueError as e:
            self._send(400, {"error": str(e)})
        except Exception as e:  # noqa: BLE001
            self._send(500, {"error": f"OCR gagal: {e.__class__.__name__}"})
