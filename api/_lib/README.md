# Pustaka pihak ketiga

`rapidocr_onnxruntime/` — RapidOCR 1.2.3 (https://github.com/RapidAI/RapidOCR), lisensi **Apache License 2.0**.
Berisi model PaddleOCR (PP-OCRv3 deteksi + pengenal teks, klasifikasi arah v2) dalam format ONNX.
Disertakan langsung (tanpa diubah) agar fungsi Python di Vercel cukup memasang `opencv-python-headless`
(paket aslinya ikut memasang `opencv-python` yang butuh libGL dan melewati batas ukuran fungsi).
Lisensi lengkap: https://www.apache.org/licenses/LICENSE-2.0
