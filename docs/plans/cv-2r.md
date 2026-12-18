# CV-2R Plan (Amended) — Fully On-Device, Lightweight Barcode/2D Scanner

**Branch:** `cv-phase-2r`  
**Status:** `IN_PROGRESS`  
**Supersedes:** Server-decoder runtime parts of earlier `cv-2r.md` plan (`CV-D30`..`CV-D34`, prompt labels `CV-D19`..`CV-D23`).

## Architecture Split
- **On-device (browser, lazy route chunk + Web Worker):** camera capture, centre-crop sampling, contrast stretch + x2/x3 upscaling, still-photo deep passes, 12-format decoding (`native` `BarcodeDetector` only if all 12 supported, else `zxing-wasm@3.1.9` reader WASM bundled locally), GS1 AI parsing, check-digit validation, lookup variants, zero network calls.
- **Existing Supabase backend (data storage only, user JWT + RLS):** `products` lookup (0/1/many matches), optional prefilled `createProduct`, optional `createBatch` from GS1 dates, `cv_scans` metadata row (`storage_path: null` — **no image uploaded/stored**; already nullable in `20261216000007_cv1_scans.sql`), `ingest-cv-event` Edge Function (contract `1.0`, `pending_review`).
- **`cv_service/` (dev & eval tooling only — never needed at runtime):** fixture generation, reference-decoder benchmark, offline scripts.

## Pre-approved `SHARED` Edits
- `src/features/capture/**` (modular `scanner/`, `ScanOverlay.tsx`, `ScannerDebugPanel.tsx`, `CvCapturePage.tsx`, tests)
- `src/locales/en.json` & `src/locales/hi.json` (capture scanner keys, exact parity)
- `package.json` / `package-lock.json` — **1** dependency only: `zxing-wasm@3.1.9` (already installed, MIT, maintained `2026-12-11`, reader WASM `958,792` B / `418.9 KB` gz)
- `e2e/scanner.spec.ts` (simulated camera + network-blocked zero-request test + power lifecycle)
- `README.md`, `cv_service/README.md`, `docs/MOBILE_TEST_GUIDE.md`

## `cv_service/` Keep / Propose-Delete Inventory (not deleting without user OK)
| Item | Status | Reason |
|---|---|---|
| `cv_service/eval/barcode_bench.py` | **KEEP (dev tooling)** | Reference-decoder synthetic benchmark (`zxing-cpp` baseline) |
| `cv_service/tests/fixtures_barcode.py` | **KEEP (dev tooling)** | Generates synthetic 1D/2D fixtures using `zxing-cpp` writer |
| `cv_service/app/barcode.py`, `barcode_utils.py`, `expiry.py`, `evaluation.py`, `confidence.py` | **KEEP (dev tooling / on-hold reference)** | Not called by browser; kept as Python reference & `pytest` check |
| `cv_service/app/scale_reader.py`, `tests/test_scale_reader.py` | **ON HOLD (`CV-6`)** | Awaiting user decision whether to drop |
| `cv_service/app/packaging_ocr.py`, `tests/test_packaging_ocr.py` | **DEFERRED (`CV-3` / `CV-D34`)** | Not in user flow; keep untouched pending user confirmation |
| `cv_service/app/web_lookup.py`, `tests/test_web_lookup.py` | **PROPOSED TO REMOVE (unused at runtime)** | Only optional enrichment later; ask user before deleting |
| `cv_service/app/fruit_ripeness.py`, `tests/test_fruit_ripeness.py` | **DELETED (`CV-D27`)** | Removed in Task A |

## Implementation Slices
1. **Slice 1 — Core modular `src/features/capture/scanner/`:** `types.ts`, `normalize.ts`, `gs1.ts`, `nativeEngine.ts`, `wasmEngine.ts`, `pipeline.ts` (reusable grayscale/stretch/upscale buffers, live fast path + small-crop x3 merge + still-photo deep passes incl. ±15° skew & 2×2 tiles), `scanner.worker.ts`, `useScanner.ts` (`requestVideoFrameCallback`, adaptive FPS, skip-if-busy, visibilitychange + 60s inactivity auto-stop + resume, in-worker EXIF photo decode), `supabaseCapture.ts` (direct RLS `products` lookup, `cv_scans` insert w/ `storage_path: null`, `ingest-cv-event` invoke, zero `cv_service` calls).
2. **Slice 2 — UI components:** `ScanOverlay.tsx`, `ScannerDebugPanel.tsx`, streamlined `CvCapturePage.tsx` (packaged-items barcode scanner only, zero `cv.service.ts` imports, inline prefilled **Create product** for unknown codes, **Add batch from scan** with GS1 dates, inbound/outbound stock selection, multi-symbol & multi-match pickers, recent scans from Supabase).
3. **Slice 3 — Synthetic fixtures + Vitest:** generate 12-symbology × 12-condition synthetic matrix PNGs (via Python `zxing-cpp` writer) into `src/features/capture/scanner/__fixtures__/` + minimal pure-Node PNG decoder helper (zero extra npm deps) + `gs1.test.ts`, `normalize.test.ts`, `pipeline.test.ts` (testing WASM recall across clean/mild/harsh + gitignored `sample_4symbols.png` when present), `useScanner`/lifecycle + `CvCapturePage.test.tsx`.
4. **Slice 4 — Playwright E2E:** `e2e/scanner.spec.ts` using installed Chrome (`channel: 'chrome'`), simulated `canvas.captureStream()` camera painting the 4-symbol image, network-blocked test verifying zero requests during decode & successful decode, camera/worker stop on page leave / tab hidden.
5. **Slice 5 — Budgets, evidence & gate:** verify `vite build` main bundle did not grow and scanner chunk (`JS + WASM`) ≤ `600 KB` gzipped, run `scripts/verify.sh` with `cv_service` stopped, update `docs/evidence/cv-2r.md`, `docs/evidence/cv-2r-device-test.md`, `README.md`, `cv_service/README.md`, `docs/CV_CONTEXT.md`, set `CV-2R = AWAITING_REVIEW`, **STOP**.
