# CV-3 Evidence — Packaging OCR & Barcode Cross-Check

## Status: AWAITING_REVIEW (synthetic verification only; real packaging photos deferred to CV-9)

## Implemented
- `cv_service/app/packaging_ocr.py` (`OcrEngine` protocol, lazy `RapidOcrEngine` via `rapidocr-onnxruntime==1.2.3`, `parse_packaging_fields`, `cross_check_barcode_and_ocr` via `RapidFuzz==3.14.7`).
- `POST /v1/analyze` updated to accept `scan_type=packaging` and optional `barcode_hint`.
- `src/features/capture/CvCapturePage.tsx` renders extracted fields, `packSizeWarning`, `derivedExpiryNotice`, `barcodeOcrMismatch`, and inline `Add batch from scan`.

## Verification Output (`scripts/verify.sh`, 2026-12-16)
- `cv-ruff-lint`: `All checks passed!`
- `cv-ruff-format`: `32 files already formatted`
- `cv-pytest`: `tests\test_packaging_ocr.py .....` (5/5 passed, incl. real `RapidOcrEngine` smoke test on synthetic Pillow label; suite total `78 passed, 1 warning in 3.35s`)
- Frontend `vitest`: `15 passed (15)`, `41 passed (41)`; `typecheck`, `lint`, `build` all GREEN.

## Honest Limitations / Notes
- `rapidocr-onnxruntime==1.2.3` pulled in `opencv-python==5.1.0.95` alongside `opencv-python-headless==5.1.0.95` (works cleanly on Windows laptop; consolidate in CV-9 if containerized).
- No real curved/glossy/dim retail pack accuracy benchmark has been run yet — real photo evaluation is deferred to CV-9.
