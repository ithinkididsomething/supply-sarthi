# CV-4 Plan — Confidence Gate, Corrections Logging & Evaluation Harness

## Scope
- Unify confidence gating across all CV modes (`barcode`, `packaging`, `scale`, `fruit`) using one threshold `CV_CONFIDENCE_THRESHOLD = 0.85` (`CV-D11`).
- Log every human correction (`suggested` vs `confirmed`) on `POST /v1/scans/{scan_id}/confirm` inside `cv_scans.user_corrections`.
- Provide honest correction/flag metrics endpoint (`GET /v1/metrics/corrections`) and recent scans listing (`GET /v1/scans`).
- Provide offline JSONL evaluation CLI (`cv_service/scripts/evaluate_cv.py`) computing exact-match accuracy, mean confidence, calibration gap, and confusion matrix — zero fabricated accuracy numbers.

## Acceptance Criteria
- `evaluate_confidence_gate()` flags any field `< threshold`, missing fields, or `extra_reasons` (`duplicate_barcode`, `no_org_product_match`, `barcode_ocr_mismatch`, `single_scale_frame`, `estimate_only`).
- `GET /v1/scans` and `GET /v1/metrics/corrections` enforce Bearer JWT and org scoping via Supabase RLS.
- Unit tests cover gate logic, correction summary aggregation, and JSONL evaluation math.
