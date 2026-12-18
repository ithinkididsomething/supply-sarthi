# CV-2R Evidence (Amended) — Fully On-Device, Lightweight Barcode/2D Scanner

- **Branch:** `cv-phase-2r` (branched from `origin/main` `be4e250`)
- **Date:** 2026-12-16
- **Status:** `AWAITING_REVIEW`
- **Diagnosis doc:** [`docs/evidence/cv-2r-diagnosis.md`](cv-2r-diagnosis.md)
- **Plan (amended):** [`docs/plans/cv-2r.md`](../plans/cv-2r.md)
- **Device test template (user fills):** [`docs/evidence/cv-2r-device-test.md`](cv-2r-device-test.md)

## 1. Architecture Change Summary (`CV-D30`..`CV-D34`, prompt labels `CV-D19`..`CV-D23`)
- Barcode/2D capture, preprocessing, decoding, GS1 parsing, and check-digit validation run **100% on-device** inside a lazy-loaded Web Worker (`src/features/capture/scanner/*`). Zero `cv_service` runtime calls; zero cloud CV compute; zero image uploads (`cv_scans.storage_path = null`, already nullable in `20261216000007_cv1_scans.sql` — no DB migration required).
- Packaging OCR (`CV-3`) is **`DEFERRED`** (`CV-D34`); fruit/ripeness (`CV-7`) is **`REMOVED`** (`CV-D27`); scale (`CV-6`) and loose goods (`CV-8`) are **`ON HOLD`**.
- `cv_service/` is retained strictly as dev/eval tooling (fixture generation + Python reference benchmark). `scripts/verify.sh`, Vitest, build, and Playwright E2E all pass with `cv_service/` **stopped**.

## 2. WASM Engine Evaluation (Measured on npm & local bundle)

| Candidate | Version | License | Last Updated | Package Size | Reader WASM Size | Required 12 Formats | Tuning Controls (`binarizer`, `tryDenoise`, `GS1`) | Decision |
|---|---|---|---|---|---|---|---|---|
| **`zxing-wasm`** | `3.1.9` | **MIT** | `2026-12-11` | `3.56 MB` (full+reader+writer) | **`958,792 B` (`406.4 KiB` / `416,165 B` gz)** | **12/12** | **Yes (direct)** | **SELECTED** (reader-only `.wasm?url` bundled locally, zero CDN) |
| `barcode-detector` (ponyfill) | `3.2.6` | MIT | `2026-12-11` | `295.9 KB` | wraps `zxing-wasm` (CDN default) | 12/12 | No (hides zxing-cpp options needed for upscale/GS1) | Rejected |
| `@zxing/library` | `0.23.0` | Apache-2.0 | `2026-04-29` | `11.86 MB` | N/A (legacy JS port) | partial/slower | Limited | Rejected |
| `@undecaf/zbar-wasm` | `0.11.0` | LGPL-2.1+ | `2024-05-22` | `3.30 MB` | ~`1 MB+` | **Missing DataMatrix, PDF417, Aztec** | Limited | Rejected (missing 2D, copyleft, stale) |

Native `BarcodeDetector` is selected automatically **only** when `getSupportedFormats()` includes all 12 required formats on that device; otherwise `zxing-wasm@3.1.9` reader WASM runs in the Web Worker.

## 3. Size & Speed Budgets (Exact Measured Numbers)

| Budget Metric | Target | Measured | Pass? |
|---|---|---|---|
| Lazy scanner chunk (UI + Worker + WASM gzipped) | `<= 600 KB` gz | `CvCapturePage` `11,099 B` + `scanner.worker` `17,991 B` + `zxing_reader.wasm` `416,165 B` = **`445,255 B` (`434.8 KiB` gz)** (`zlib.gzipSync`) | **PASS** (`165 KiB` under) |
| Main bundle growth | unchanged | `1,422.50 kB` (`401.89 kB` gz Vite) vs pre-on-device `1,420.65 kB` (`401.18 kB` gz) → **`+0.71 kB` gz** (EN/HI i18n strings only; **zero** scanner JS/WASM in main bundle) | **PASS** (note i18n delta) |
| Live frame median decode (clean, 12 symbologies) | `<= 100 ms` | **`4.3 ms` median**, `32.8 ms` p95 | **PASS** (`23×` faster) |
| Photo mode decode (168 cases, 12 × 14) | fast fallback | **`73.9 ms` median**, `138.4 ms` p95 | **PASS** |
| Camera-open to first 4-symbol live decode (Chrome E2E, simulated stream) | `<= 2,000 ms` | **`878 ms`** (on `sample_4symbols.png` 290×179 px) | **PASS** (`2.3×` faster) |
| Idle CPU / camera tracks after hide or leave | zero idle | `visibilitychange` `{ stopped: 1, total: 1 }`; SPA leave `{ stopped: 2, total: 2 }` | **PASS** |
| Network requests during decoding | `0` | Upload E2E: `[]`; Live E2E: `[]` | **PASS** |

## 4. On-Device WASM Pipeline Benchmark (12 symbologies × 14 conditions = 168 cases)

Measured directly through `src/features/capture/scanner/pipeline.ts` (`runDecodePipeline` with `ZxingWasmEngine`, bilinear upscale with quiet zone, `2000 px` cap matching `useScanner.ts decodePhoto()`):

| Tier | Recall | Target | Notes |
|---|---|---|---|
| **Clean** (12 cases) | **`12/12` (`100.0%`)** | `>= 98%` | All 12 required formats pass |
| **Mild** (72 cases: `0.5x`, `90°`, `180°`, `270°`, `15°`, `jpeg_q30`) | **`72/72` (`100.0%`)** | `>= 90%` | `±15°` photo deskew recovered `PDF417 / rot_15deg` |
| **Harsh** (84 cases: `0.25x`, `blur`, `perspective`, `low_contrast`, `noise`, `glare`, `embedded_12mp`) | **`83/84` (`98.8%`)** | honest report | Single miss: **`Aztec / scale_0.25x`** (bullseye rings collapse below readable pixel width) |

### Per-Symbology Breakdown (`mode: 'photo'`)
- `EAN13`, `EAN8`, `UPCA`, `UPCE`, `Code128`, `Code39`, `ITF`, `Code93`, `QRCode`, `DataMatrix`, `PDF417`: **`clean=1/1, mild=6/6, harsh=7/7`**
- `Aztec`: `clean=1/1, mild=6/6, harsh=6/7` (`Miss: Aztec / scale_0.25x`)

### Local Ground-Truth Sample (`cv_service/local_samples/sample_4symbols.png`, gitignored, 290×179 px)
- **Why nearest-neighbor failed earlier:** `sample_4symbols.png` is anti-aliased; nearest-neighbor upscale distorted tiny 1D `Code128` bars unevenly. Switching `upscaleWithQuietZone()` in `pipeline.ts` to **bilinear interpolation** fixed it immediately!
- **Photo mode (`102.7 ms`):** **`4/4`** — `QRCode`, `PDF417`, `DataMatrix` (`pass0_raw`), **`Code128` (`pass1_stretch_3x`)**
- **Live mode (`28.9 ms`):** **`4/4`** — `QRCode`, `PDF417`, `DataMatrix` (`pass0_raw`), **`Code128` (`pass1_stretch_3x`)**

## 5. Playwright E2E Verification (Real Installed Google Chrome)
Command: `npx playwright test e2e/scanner.spec.ts --reporter=list` (with `cv_service/` stopped)
- `upload photo decodes all 4 symbols with external/API network blocked` → **`PASS` (`1.5s`)**, fixture: `local sample_4symbols.png`, blocked non-lookup requests: `[]`
- `simulated live camera decodes all 4 symbols offline and stops tracks on hidden + leave` → **`PASS` (`2.1s`)**, camera-open to 4-symbol decode: **`878 ms`**, blocked non-lookup requests: `[]`, after `visibilitychange` `{ stoppedCount: 1, totalTracks: 1 }`, after SPA nav to `/inventory/products` `{ stoppedCount: 2, totalTracks: 2 }`

## 6. Reference Python Tooling Benchmark (Earlier CV-2R Run — Dev Only)
`cv_service/eval/barcode_bench.py` (`zxing-cpp 3.2.2`, 180 cases): Clean `12/12` (`100.0%`), Mild `83/84` (`98.8%`; miss `PDF417 / rot_15deg`), Harsh `83/84` (`98.8%`; miss `Aztec / scale_0.25x`), avg `69.7 ms` / p95 `315.6 ms`, `cv2.barcode` extra hits = `0` (excluded), `pyzbar` absent. Full `sample_4symbols.png`: `4/4` (`63.7 ms`).

## 7. Deleted & Missing Files / Honest Caveats
- **Deleted CV-created fruit files (Task A):** `cv_service/app/fruit_ripeness.py`, `cv_service/tests/test_fruit_ripeness.py`.
- **Replaced flat scanner drafts on `cv-phase-2r`:** `LiveBarcodeScanner.tsx`, `barcodeWorker.ts`, `barcodeUtils.ts`, `barcodeUtils.test.ts` → modular `src/features/capture/scanner/*`.
- **Cannot be tested by agent:** real physical phone cameras (Android Chrome / iOS Safari), second laptop browser over HTTPS (`cloudflared`, `ngrok`, `mkcert`, `openssl` not installed here). User must fill [`docs/evidence/cv-2r-device-test.md`](cv-2r-device-test.md).
- **Missing/removed repo workflow files:** `.agent/skills/supply-sarthi-cv/SKILL.md` does not exist; `AGENTS.md`, `docs/PROGRESS.md`, `docs/UPDATES.md`, `scripts/checkpoint.sh`, and `scripts/finish-phase.sh` were removed in teammate commit `526c0ff` on `origin/main`.
- **DB checks:** Docker/Supabase CLI unavailable locally (`verify.sh` skips DB stage honestly). `20261216000007_cv1_scans.sql` already has nullable `storage_path`, so zero migration was needed.
