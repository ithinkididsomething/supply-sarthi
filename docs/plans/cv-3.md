# CV-3 Plan — Packaging OCR & Barcode Cross-Check

## Scope
- Read printed packaging fields from product photos: product name, net weight, manufacturing date, expiry date (or derived `Best Before N months`), and batch number.
- Cross-check OCR product name against barcode-matched organization product (or OpenFoodFacts suggestion) using `RapidFuzz`.
- Never treat printed net weight as total stock quantity (`pack_size_only_not_stock_quantity`).
- Keep `CV_VLM_FALLBACK_ENABLED=false` (`CV-D16`).

## Design Decisions
- Engine behind `OcrEngine` protocol so models can be swapped later (e.g., GPU EasyOCR/PaddleOCR in CV-9).
- Default implementation: `RapidOcrEngine` (`rapidocr-onnxruntime==1.2.3`), small ~15 MB ONNX model running fast on CPU with optional GPU upgrade later.
- Derived expiry (`mfg_date + Best Before N months/days`) sets `expiry_derived_from_best_before: true` and caps field confidence at `0.80` (`< 0.85`).
- Mismatch between barcode product name and OCR name sets `mismatch_warning: true`, adds `barcode_ocr_mismatch` reason, and caps `product_name` confidence at `0.50`.

## Acceptance Criteria
- `POST /v1/analyze` accepts `scan_type=packaging` with optional `barcode_hint`.
- Unit tests cover field parsing, pack-size warning, relative best-before derivation, mismatch warning, and a real `RapidOcrEngine` smoke test on a synthetic Pillow label.
- `ruff` + `pytest` pass inside `scripts/verify.sh`.
