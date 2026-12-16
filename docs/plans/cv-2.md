# CV-2 Plan — Barcode Scan End to End

## Policy Record (Gravitas)
```json
{
  "planning": "compact",
  "context_depth": "dependency",
  "verification_depth": "impact",
  "delegation": "none",
  "reason_codes": ["new-cv-deps", "new-api-endpoints", "private-storage-upload", "shared-ui-proposal"]
}
```

## Goal
Implement the complete **CV-2** barcode-scan pipeline inside `cv_service/` (CPU-fast, no GPU required): multi-pass barcode decoding (`zxing-cpp` + `opencv-python-headless`), per-org product lookup under caller JWT (handling 0, 1, or multiple duplicate-barcode rows), OpenFoodFacts web lookup as suggestion only (`confidence = 0.70`), private Storage upload to `cv-scans`, `public.cv_scans` logging, human confirmation & correction logging via `POST /v1/scans/{scan_id}/confirm`, and forwarding confirmed events to `ingest-cv-event` (contract `1.0`, `pending_review`).

## Slices
1. **Dependencies (`cv_service/requirements.txt`):** Install and pin `zxing-cpp`, `opencv-python-headless`, `numpy`, and `python-multipart` inside Python `3.13.17` venv. (CPU-only here; laptop RTX 5050 GPU reserved for CV-3/CV-7 neural models.)
2. **Core Modules (`cv_service/app/`, CV-owned):**
   - `config.py` — add `cv_max_upload_bytes` (10 MiB), `cv_web_lookup_enabled`, `cv_openfoodfacts_base_url`.
   - `barcode.py` — MIME/size/image validation + multi-pass `zxing-cpp` decode (original, CLAHE grayscale, 90/180/270° rotation, 2× sharpen) with documented heuristic confidences.
   - `web_lookup.py` — async `OpenFoodFactsClient` (`suggestion_only`, `confidence = 0.70`, fails gracefully to `None`).
   - `supabase_client.py` — add `create_cv_scan`, `get_cv_scan`, `update_cv_scan`, `upload_scan_image` (all forwarding caller JWT under RLS).
   - `main.py` — add `POST /v1/analyze` (`scan_type="barcode"`) and `POST /v1/scans/{scan_id}/confirm`.
3. **Synthetic Fixtures & Tests (`cv_service/tests/`, CV-owned):**
   - Pure-Python mathematical EAN-13 fixture generator (zero real photos, zero PII).
   - `test_barcode.py`, `test_web_lookup.py`, `test_analyze_and_confirm.py` (using `httpx.MockTransport`).
4. **Verify:** Run `scripts/verify.sh` (web app + `ruff` + `pytest` + security hygiene) and `scripts/secret-scan.sh` (staged CV files only; NO push to GitHub per user instruction).
5. **Document & Hand off:** Update `docs/CV_CONTEXT.md`, write `docs/evidence/cv-2.md` and `docs/evidence/cv-2-review.md`, set CV-2 to `AWAITING_REVIEW`.

## Proposed `SHARED` Frontend Work (NOT applied in this step — awaiting approval)
- `src/features/capture/BarcodeCapturePage.tsx` (new capture UI page) + route `/inventory/scan` in `src/app/router.tsx` + i18n keys in `src/locales/{en,hi}.json`.
- `src/features/inventory/DetectionsPage.tsx`: add optional `location`/`batch`/`quantity` selectors on approval (gap spotted in CV-0) and link/create batch helper.

## Risks & Mitigations
- **Heuristic barcode confidence:** `zxing-cpp` does not output calibrated probabilities; confidence reflects the preprocessing pass needed (documented clearly in `CV_CONTEXT.md`).
- **Duplicate `products.barcode`:** Always returns full `product_matches` list and sets `low_confidence_flag = true` when `len(matches) != 1`.
- **No `push`:** User explicitly requested not to push to GitHub right now; work stays on local branch `cv-phase-2`.
- **Public repo hygiene:** Only mathematically generated synthetic barcode PNGs are used in tests (no real product/warehouse photos).
