# CV Service Context (SUPPLY SARTHI)

> **Agent rules.** Read this file fully at the start of every session, right after `AGENTS.md`. Update it after every step: decision, file created/changed/deleted, state-changing command, test result, status change. Never delete history; append, or mark entries `SUPERSEDED`. If a fact is not here, in the repo or in `.agent/skills/supply-sarthi-cv/SKILL.md`, do not guess: add it to section 11 and ask.
> Decisions that affect shared rules (migrations, contract, scripts, CI) must **also** get one line in `docs/DECISIONS.md` (append-only table). Commit details live in `docs/UPDATES.md`; reference UPDATE IDs here instead of copying them.

## 1. Snapshot

SUPPLY SARTHI is a multi-tenant warehouse, inventory and logistics app on React/TypeScript and Supabase (see `README.md`, `docs/USER_GUIDE.md`). Per `CV-D30` (prompt `CV-D19`) and `CV-D31` (prompt `CV-D20`), the **barcode/2D scanner runs fully on the user's device** (browser Web Worker: native `BarcodeDetector` when all 12 formats are supported, else locally bundled `zxing-wasm@3.1.9` reader WASM). There is **no server or cloud CV compute** in the scan path, and images are **not uploaded or stored by default** (`CV-D33`). Product lookups, `cv_scans` metadata rows (`storage_path: null`), and `cv_events` (`pending_review`) go directly to the existing Supabase backend under caller JWT/RLS. `cv_service/` (Python/FastAPI) is dev and evaluation tooling only — never required at runtime.

Ownership (BLUEPRINT, AGENTS §9): CV/scanner and expiry logic = Taha. Web app, database, maps, integration endpoints = Parth.

## 2. Current status

- **Active CV phase:** CV-2R (Amended: fully on-device, lightweight, zero-server barcode/2D scanner)
- **Status:** AWAITING_REVIEW
- **Next action:** Taha reviews `docs/evidence/cv-2r.md`, tests real devices in `docs/evidence/cv-2r-device-test.md` (with `cv_service/` stopped), decides on open questions (manager approval vs direct RPC; `CV-6`/`CV-8` hold vs drop; `web_lookup.py` removal), and confirms how to commit `cv-phase-2r` (since `scripts/checkpoint.sh` was removed on `origin/main` in `526c0ff`).
- **Last updated:** 2026-12-16

## 3. Phase tracker

All CV phases are human gates: the agent sets `AWAITING_REVIEW`; Taha sets `DONE`. Status values: `TODO | IN_PROGRESS | AWAITING_REVIEW | DONE | BLOCKED | ON HOLD | DEFERRED | REMOVED`.

| Phase | Name | Status | Plan | Evidence | UPDATE IDs |
|---|---|---|---|---|---|
| CV-0 | Setup and alignment | DONE | `docs/plans/cv-0.md` | `docs/evidence/cv-0.md` | checkpointed with CV-1 (`docs/UPDATES.md`, later removed in `526c0ff`) |
| CV-1 | Data layer, auth and event client | DONE | `docs/plans/cv-1.md` | `docs/evidence/cv-1.md` | local branch (merged via `be4e250`) |
| CV-2 | Barcode scan end to end | AWAITING_REVIEW *(reopened by CV-2R: scanner does not work reliably on phone and laptop)* | `docs/plans/cv-2.md` | `docs/evidence/cv-2.md` | merged in `be4e250` |
| CV-2R | On-device scanner (1D + 2D, Web Worker, zero server, GS1, lightweight, packaged-items scope) | AWAITING_REVIEW *(amended 2026-12-16 to run fully on-device)* | `docs/plans/cv-2r.md` | `docs/evidence/cv-2r.md`, `docs/evidence/cv-2r-diagnosis.md` | uncommitted on `cv-phase-2r` |
| CV-3 | Packaging OCR | DEFERRED *(per `CV-D34` / prompt `CV-D23`; if revived, must be optional, on-device, lazy-loaded)* | `docs/plans/cv-3.md` | `docs/evidence/cv-3.md` | merged in `be4e250` |
| CV-4 | Confidence gate, corrections, evaluation | AWAITING_REVIEW | `docs/plans/cv-4.md` | `docs/evidence/cv-4.md` | merged in `be4e250` |
| CV-5 | Expiry status engine (printed/GS1 dates) | AWAITING_REVIEW | `docs/plans/cv-5.md` | `docs/evidence/cv-5.md` | merged in `be4e250` |
| CV-6 | Scale display reading | ON HOLD *(not packaged items; do not build; user to confirm whether to drop)* | `docs/plans/cv-6.md` | `docs/evidence/cv-6.md` | merged in `be4e250` |
| CV-7 | Fruit and ripeness | REMOVED *(per `CV-D27` / prompt `CV-D18`; code, UI, tests, and i18n removed in CV-2R)* | `docs/plans/cv-7.md` | `docs/evidence/cv-7.md` | removed on `cv-phase-2r` |
| CV-8 | Assisted selection for loose goods | ON HOLD *(not packaged items; do not build; user to confirm whether to drop)* | | | |
| CV-9 | Hardening, evaluation, demo (`on-device barcode/2D scan → confirm → approve → stock updates`) | TODO | | | |
| S1-S3 | Stretch: counting, damage, number plates | ON HOLD | | | |

## 4. Decisions log (append-only)

Status: `CONFIRMED` (user decided) or `PROPOSED` (agent suggestion, needs user confirmation; keep working conservatively until answered).

| ID | Date | Decision | Reason | Status |
|---|---|---|---|---|
| CV-D1 | (initial) | CV backend is a FastAPI (Python) service integrated into the existing Supabase-based repo | User decision after reviewing the repo | CONFIRMED |
| CV-D2 | (initial) | Two modes via phone camera: (1) barcode and packaging for labelled products, (2) scale weight, fruit and ripeness for loose products | User decision | CONFIRMED |
| CV-D3 | (initial) | Flow: capture, CV suggests, confidence gate, human confirms, `cv_events` `pending_review`, manager approves | Matches AGENTS §3.7 and the existing Detections queue | CONFIRMED |
| CV-D4 | (initial) | Confidence score on every field; every human correction logged with the image | User decision | CONFIRMED *(amended by `CV-D33` / prompt `CV-D22`: no image uploaded or stored by default)* |
| CV-D5 | (initial) | Barcode product data comes from the web as a suggestion; confirmed products live in `products` | User decision; Indian coverage on free sources is patchy | CONFIRMED |
| CV-D6 | (initial) | OCR reads product name and printed net weight (plus mfg, expiry, batch number) from the pack; cross-checked with the barcode | User decision | CONFIRMED |
| CV-D7 | (initial) | Scale weight read from the display via CV using several frames | User decision | CONFIRMED |
| CV-D8 | (initial) | Fruit ripeness checked via CV and mapped to an estimated shelf life | User decision | SUPERSEDED by CV-D27 (prompt CV-D18) |
| CV-D9 | (initial) | Prototype hosting: images go to the backend service; in-browser models deferred | User + agent | SUPERSEDED for scanning by CV-D30 (prompt CV-D19) |
| CV-D10 | (initial) | Loose atta, rice and similar are not auto-named; human picks from a shortlist, CV reads weight | They look alike; accuracy would be unreliable | CONFIRMED |
| CV-D11 | (initial) | One confidence threshold, 0.85, equal to the app's low-confidence flag (config `CV_CONFIDENCE_THRESHOLD`) | Avoid two conflicting thresholds | CONFIRMED |
| CV-D12 | (initial) | Interactive capture forwards the user's JWT to Supabase; no `service_role` in the service; integration keys only for unattended devices | AGENTS §3.1 and §3.5; least privilege | CONFIRMED |
| CV-D13 | (initial) | Keep contract `1.0` unchanged; extra metadata goes in the request body and is stored in `raw_payload` | Function stores the whole body; avoids breaking tests | CONFIRMED |
| CV-D14 | (initial) | New migrations limited to `cv_scans` + a private Storage bucket; `products` unchanged initially (brand and net weight stay in `cv_scans`) | Smallest change to Parth's schema | CONFIRMED |
| CV-D15 | (initial) | Ripeness-based expiry is a labelled estimate and never overwrites a real `batches.expiry_date` | Same honesty rule as "simulated GPS" | SUPERSEDED by CV-D27 (prompt CV-D18) |
| CV-D16 | (initial) | Vision-language-model OCR fallback is off by default and needs approval | Cost, internet dependency, key handling | CONFIRMED |
| CV-D17 | (initial) | CV phases use branches `cv-phase-N`; every CV phase is a human gate | Matches user's wish to check each phase | CONFIRMED |
| CV-D18 | 2026-12-16 | Use Python 3.13.17 (not host default 3.15.2) for `cv_service/.venv` | Better prebuilt wheel compatibility for upcoming CV/ML packages (`opencv`, `zxing-cpp`, OCR) while meeting `>=3.11` | CONFIRMED |
| CV-D19 | 2026-12-16 | `SKILL.md` is absent; use `docs/CV_CONTEXT.md` + `docs/INTEGRATION_CONTRACTS.md` + `ingest-cv-event` as CV source of truth | User confirmed `SKILL.md` is not available (CV-1 answer A2) | CONFIRMED |
| CV-D20 | 2026-12-16 | Build CV-1 Python auth/contract/Supabase HTTP layer with `httpx.MockTransport` unit tests first; defer `cv_scans` migration & pgTAP tests until Docker + Supabase CLI are installed | User confirmed (CV-1 answer A5); never fake DB verification | CONFIRMED |
| CV-D21 | 2026-12-16 | Use dedicated dev/test hosted Supabase project `supply_sarthi` (`<dev-project-ref>`, no Docker) and local laptop CPU/GPU (NVIDIA RTX 5050 Laptop GPU, 8 GB VRAM) for `cv_service/`; never run `seed.sql` weak demo passwords on hosted DB | User confirmed both teammates have NVIDIA GPUs and will not use Docker; `AGENTS.md` §2 amended | CONFIRMED |
| CV-D22 | 2026-12-16 | Barcode decoding uses `zxing-cpp` + `opencv-python-headless` on CPU with documented pass-based heuristic confidence (`0.96`, `0.90`, `0.88`, `0.80`) and OpenFoodFacts fallback as suggestion only (`0.70`, `< 0.85`) | Fast, zero native DLL issues on Windows, no GPU bloat needed for barcodes; `zxing-cpp` has no calibrated probability output | SUPERSEDED for runtime scanning by CV-D30 (dev tooling only) |
| CV-D23 | 2026-12-16 | Packaging OCR uses `rapidocr-onnxruntime==1.2.3` behind `OcrEngine` protocol + `RapidFuzz==3.14.7` for barcode-vs-OCR cross-check; derived `Best Before N months` expiry capped at `0.80` (`< 0.85`) | Lightweight ~15 MB ONNX model runs fast on CPU and keeps `OcrEngine` swappable for GPU OCR in CV-9; keeps `CV_VLM_FALLBACK_ENABLED=false` | SUPERSEDED / DEFERRED by CV-D34 (prompt CV-D23) |
| CV-D24 | 2026-12-16 | Baseline fruit/ripeness uses HSV color/dark-spot heuristic (`hsv_baseline_heuristic`) for 5 fruits (`banana`, `apple`, `tomato`, `mango`, `orange`) behind `FruitRipenessModel` protocol; confidence capped at `0.82` (`< 0.85`), always `is_estimate: true` | Honest, zero-fake-accuracy baseline before real labelled photos are collected for RTX 5050 GPU neural training in CV-9; respects `CV-D15` | SUPERSEDED by CV-D27 (prompt CV-D18) |
| CV-D25 | 2026-12-16 | Default `CV_EXPIRING_SOON_DAYS=7` (configurable via env and `POST /v1/expiry/recompute` request body); real `batches.expiry_date` always overrides estimates | Standard conservative perishable/retail warning window; editable without code changes | CONFIRMED |
| CV-D26 | 2026-12-16 | Mobile LAN access uses single-origin Vite proxy (`/cv-api` → `http://127.0.0.1:8000`, `host: '0.0.0.0'`) + `<input type="file" capture="environment">` primary capture (optional `getUserMedia` guarded by `window.isSecureContext`) | Phones on plain Wi-Fi HTTP only hit port `5173` (avoids CORS & second firewall port) and still get native camera capture on Android/iOS | SUPERSEDED for CV runtime proxy by CV-D30 (no CV server required) |
| CV-D27 | 2026-12-16 | *(Prompt label `CV-D18`; assigned `CV-D27` because `CV-D18` is already Python `3.13.17` in append-only history.)* Fruit, vegetable and ripeness detection is removed from scope; the CV model handles **packaged items only** (barcode/2D codes, packaging OCR, expiry from printed/GS1 dates, confidence gate, corrections). `CV-D8`, `CV-D15`, and `CV-D24` are superseded. | User decision (CV-2R Task A) | CONFIRMED |
| CV-D28 | 2026-12-16 | Server barcode decoder (`cv_service/app/barcode.py`) uses multi-pass `zxing-cpp 3.2.2` with explicit 12-format list (8× 1D + 4× 2D), EXIF orientation, white alpha composite, x2/x3/x4 cubic upscale, CLAHE/adaptive/Otsu binarizers, 1D gradient ROI + 2×2 overlapping tiles, `1500 ms` budget, check-digit validation (flag, never discard), lookup variants, and GS1 AI parsing (`01/10/11/17/21`). `cv2.barcode` excluded after `0` extra hits on synthetic misses; `pyzbar` not installed. | Measured on 180-case matrix (`12/12` clean, `83/84` mild, `83/84` harsh, `69.7 ms` avg, `315.6 ms` p95) and local `sample_4symbols.png` (`4/4` full in `63.7 ms` vs baseline `3/4`) | SUPERSEDED for runtime by CV-D30 (retained as dev reference decoder & fixture generator) |
| CV-D29 | 2026-12-16 | Live browser scanner (`src/features/capture/LiveBarcodeScanner.tsx` + `barcodeWorker.ts`) uses `zxing-wasm@3.1.9` bundled locally via Vite 8 (`.wasm?url`, zero CDN) and selects native `BarcodeDetector` **only** when `getSupportedFormats()` includes all 12 required formats on that device. | Measured `zxing-wasm`: `12/12` clean symbologies decoded validly at `4.5 ms` warm avg (`6.1 ms` warm on `sample_4symbols.png` hitting 3/4 raw); UI never blocks thanks to Web Worker + 1-in-flight frame sampling (~8 fps) | SUPERSEDED / REFINED by CV-D32 (`src/features/capture/scanner/*` modular architecture) |
| CV-D30 | 2026-12-16 | *(Prompt label `CV-D19`; assigned `CV-D30` because `CV-D19` is already `SKILL.md` absent in append-only history.)* Scanning and decoding run **fully on-device** (browser Web Worker); no server or cloud compute in the scan path. Works with network off. `cv_service/` is dev/eval tooling only. `CV-D9` superseded for scanning. | User decision (on-device CV-2R amendment) | CONFIRMED |
| CV-D31 | 2026-12-16 | *(Prompt label `CV-D20`.)* The website's role is inventory management, product detection, and adding/removing stock; the scanner is a lightweight, efficient client-side feature. | User decision (on-device CV-2R amendment) | CONFIRMED |
| CV-D32 | 2026-12-16 | *(Prompt label `CV-D21`.)* Engine order behind one `ScannerEngine` interface: browser native `BarcodeDetector` only when `getSupportedFormats()` covers all 12 required formats, otherwise reader-only `zxing-wasm@3.1.9` WASM (`958,792` bytes / `418.9 KB` gzip) in a Web Worker. | Covers Android Chrome + iOS Safari + Windows/Linux desktops with zero CDN and lowest measured size/speed (`barcode-detector` ponyfill hides tuning options; `@zxing/library` is 11.86 MB legacy port; `@undecaf/zbar-wasm` lacks 2D formats & is LGPL-2.1+ stale since 2024) | PROPOSED |
| CV-D33 | 2026-12-16 | *(Prompt label `CV-D22`.)* Images are processed in memory and **never uploaded or stored by default**. `cv_scans` logs decoded text, format, engine, timings, and edited fields only (`storage_path: null`, already nullable in `20261216000007_cv1_scans.sql` — no DB migration required). Amends `CV-D4`. | Privacy, bandwidth, storage savings, and zero-upload scanning | PROPOSED |
| CV-D34 | 2026-12-16 | *(Prompt label `CV-D23`.)* Packaging OCR (`CV-3`) is **DEFERRED**. If revived, it must be optional, on-device, lazy-loaded only on tap, and add zero bytes to the scanner chunk. GS1 2D codes already supply GTIN, batch, mfg, and expiry without OCR. | Keeps scanner lightweight and avoids unneeded OCR runtime/server dependency | PROPOSED |

## 5. Verified repo facts (snapshot of 2026-12-16; agent re-verifies in CV-0 and records any drift here)

- `products.barcode` is indexed per organisation but **not unique**; no brand or net-weight columns.
- `batches` hold `batch_number`, `manufacturing_date`, `expiry_date`; `stock_balances` need `location_id` and `batch_id`.
- Contract `1.0` payload and `ingest-cv-event` behaviour: see SKILL §1. Duplicate `event_id` is idempotent; `invalid` for unknown product/warehouse or quantity ≤ 0; low-confidence flag below 0.85; auto-approve is hard-wired off; full body stored in `raw_payload`.
- `approve_cv_event` lets the reviewer supply location, batch and quantity; outbound needs a note.
- `ingest-expiry-status`: JWT, fields per `docs/INTEGRATION_CONTRACTS.md`; the app never recomputes expiry.
- Existing UI: `DetectionsPage`, `integrations.service.ts`; mock clients in `scripts/`.
- `docs/PROGRESS.md` marks Phase 6 DONE; the Phase 6 handoff note was not seen in the last lines of the file (to check).
- Local seed accounts exist (see README); they are fake and local only.

### CV-0 Re-verification (2026-12-16, HEAD `110f98b502b53ce612124fec331e0b9174a8d9f3`)

- **Git state:** Latest commit is `110f98b` (`docs(log): record update` by `saxenaparth`, 2026-12-16 04:03:58 +0530). Pre-existing dirty files seen before CV-0: deleted `.agent/workflows/{build-all,debug-loop,final-audit,next-phase}.md` and untracked `.gravitas/` (left untouched). Latest `UPDATES.md` entry is `U-0026` (`e07e860`); latest `DECISIONS.md` entry is Phase 6 (`CV_AUTO_APPROVE = false`).
- **Drift — missing skill file:** `.agent/skills/supply-sarthi-cv/SKILL.md` does **not** exist in the repo, even though `CV_CONTEXT.md`, `.agent/workflows/cv-next-phase.md`, and the prompt reference its §1 and §8.
- **Confirmed — `products`, `batches`, `stock_balances` (`20261216000002_phase2_inventory.sql`):**
  - `products.barcode` is nullable, indexed via `idx_products_org_barcode` (`WHERE barcode IS NOT NULL`), and **not unique**. No brand or net-weight columns exist.
  - `batches` has `batch_number`, `manufacturing_date`, `expiry_date`, `UNIQUE (product_id, batch_number)`.
  - `stock_balances` requires `organization_id`, `warehouse_id`, `location_id`, `product_id`, `batch_id` with `UNIQUE (location_id, batch_id)`.
- **Confirmed + minor drift — `ingest-cv-event` & `20261216000006_phase6_integrations.sql`:**
  - `CV_AUTO_APPROVE = false` and `CV_CONFIDENCE_THRESHOLD = 0.85` are hard-wired in `supabase/functions/ingest-cv-event/index.ts`.
  - Full request JSON body is saved in `cv_events.raw_payload`.
  - Duplicate `event_id` returns `{ deduplicated: true, id, status, auto_approve: false }` (`docs/INTEGRATION_CONTRACTS.md` omits `id` and `auto_approve` from its example).
  - `validateCvPayload` does **not** verify `contract_version === '1.0'` (it overwrites `parsed.data.contract_version` with `'1.0'`), silently coerces malformed `batch_id`/`location_id` strings to `null`, and rejects `quantity <= 0` with HTTP 400 before the RPC (so `status = 'invalid'` for `quantity <= 0` only happens when calling `ingest_cv_event_record` directly).
  - Auth: `x-integration-key` (SHA-256 matched against `integration_clients.key_hash` with `cv:ingest` scope, using `service_role` inside the Edge Function) OR `Authorization: Bearer <jwt>` (`admin | warehouse_manager | inventory_staff`).
- **Confirmed + UI gap — `approve_cv_event` & `DetectionsPage.tsx`:**
  - RPC accepts `p_location_id`, `p_batch_id`, `p_quantity`, `p_note` (outbound requires trimmed length `>= 3`) and requires `admin | warehouse_manager`.
  - **Gap:** `src/features/inventory/DetectionsPage.tsx` calls `approveCvEvent({ cvEventId: row.id, note: 'Approved from CV Detections queue' })` with no UI controls to pick/override `locationId`, `batchId`, or `quantity`.
- **Confirmed + minor drift — `ingest-expiry-status`:**
  - Accepts `Authorization: Bearer <jwt>` only (no `x-integration-key` support).
  - Calls `upsert_batch_expiry_status` (`admin | warehouse_manager | inventory_staff`).
  - Checks `typeof body.days_remaining !== 'number'` (does not check `Number.isInteger`, though DB column is `integer`).
  - Has **no** `index_test.ts` file (unlike `ingest-cv-event` and `ingest-location`).
- **Confirmed — mock clients & Phase 6 handoff:**
  - `scripts/mock-cv-client.ts` and `scripts/mock-expiry-client.ts` call Supabase RPCs directly via `supabase-js`, not the Edge Function HTTP endpoints.
  - `docs/PROGRESS.md` marks Phase 6 `DONE`, and **confirmed missing**: there is no Phase 6 handoff note (last handoff note is Phase 5).
- **Script & CI compatibility (read-only inspection):**
  - `scripts/checkpoint.sh`: passes `<phase>` through to `log-update.sh` (so `cv-0` prints `Phase cv-0`), **but** runs `git add -A` (would commit unrelated deleted `.agent/workflows/*.md` and `.gravitas/`), always pushes to `origin HEAD`, and runs only web-app `verify.sh` (no Python checks).
  - `scripts/finish-phase.sh`: hard-codes `BR="phase-$N"` and `TAG="phase-$N-done"` — does **not** match `cv-phase-N` (CV-D17); merges to `main`, creates a GitHub Release, and runs `verify.sh` without Python checks.
  - `scripts/verify.sh`: no Python / `cv_service/` checks (`ruff`, `pytest`); `no-service-role-in-frontend` greps only `src/`, not `cv_service/`.
  - `.github/workflows/ci.yml`: Node + Supabase CLI only; no Python / `cv_service/` job.
  - `scripts/secret-scan.sh`: scans `git diff --cached` (staged files only) and includes `cv_service/` (note: pathspec `:!.env.example` excludes root `.env.example` only, so `cv_service/.env.example` is scanned too).
- **Host environment (observed 2026-12-16):**
  - Host Python: `3.15.2` (default) and `3.13.17` (`py -3.13`).
  - Git Bash: `C:\Program Files\Git\bin\bash.exe` (note: `where.exe bash` resolves WSL shim first on PowerShell).
  - `gh`: installed at `C:\Program Files\GitHub CLI\gh.exe`.
  - `docker` and `supabase` CLI: not found on `PATH` or at the default locations noted in `PROGRESS.md` Phase 0 handoff.

## 6. Tech stack and versions

(Agent fills with versions actually installed.)

| Component | Choice | Version | Notes |
|---|---|---|---|
| Python | 3.13 (venv) | `3.13.17` | Host also has `3.15.2` default; `cv_service/.venv` pinned to 3.13 (`>=3.11` required) |
| Web framework | FastAPI + uvicorn | `0.168.1` / `0.57.0` | `starlette==1.10.0` |
| HTTP client | httpx | `0.29.0` | Supabase REST and Edge Functions; note Starlette 1.10 warns `TestClient` prefers `httpx2` |
| Validation | pydantic v2 + pydantic-settings | `2.14.4` / `2.16.4` | `pydantic_core==2.50.5`, `python-dotenv==1.2.4` |
| Barcode (server) | zxing-cpp | `3.2.2` | Multi-pass 12-format 1D+2D decoder (`barcode.py`) + GS1/check-digit/variant utils (`barcode_utils.py`); pass-based heuristic confidence |
| Barcode (browser) | zxing-wasm | `3.1.9` | Offline Web Worker live scanner (`.wasm` bundled in `dist/assets/zxing_reader-*.wasm`); native `BarcodeDetector` only when all 12 formats supported |
| OCR | `rapidocr-onnxruntime` + `onnxruntime` | `1.2.3` / `1.32.0` | Small ONNX CPU baseline behind `OcrEngine`; pulls `opencv-python==5.1.0.95`, `pillow==13.0.0`, `shapely==2.2.0`, `pyclipper==1.4.0` |
| Vision | OpenCV (headless + rapidocr dep) + numpy | `5.1.0.95` / `2.5.5` | image validation, CLAHE/rotate/sharpen, 7-segment LCD/LED scale reader, HSV fruit heuristic |
| Multipart upload | python-multipart | `0.0.34` | FastAPI `UploadFile` support for `POST /v1/analyze` (up to 10 frames) |
| Fuzzy match | RapidFuzz | `3.14.7` | `token_set_ratio` for barcode-vs-OCR cross-check |
| Tests / lint | pytest, ruff | `9.2.0` / `0.17.7` | exact transitive pins in `cv_service/requirements.txt` |

## 7. File registry

| Path | Purpose | Phase | Zone | Last changed |
|---|---|---|---|---|
| `docs/CV_CONTEXT.md` | this file | CV-0 | CV-owned | 2026-12-16 |
| `.agent/skills/supply-sarthi-cv/SKILL.md` | agent skill (**MISSING — not found in repo**) | CV-0 | CV-owned | (absent) |
| `.agent/workflows/cv-next-phase.md` | CV phase workflow | CV-0 | CV-owned | pre-existing |
| `docs/plans/cv-0.md` | CV-0 implementation plan & SHARED proposals | CV-0 | CV-owned | 2026-12-16 |
| `docs/evidence/cv-0.md` | CV-0 verification & acceptance evidence | CV-0 | CV-owned | 2026-12-16 |
| `docs/evidence/cv-0-review.md` | CV-0 hostile diff/rule review | CV-0 | CV-owned | 2026-12-16 |
| `cv_service/.gitignore` | ignores `.venv`, caches, `.env`, raw photos | CV-0 | CV-owned | 2026-12-16 |
| `cv_service/.env.example` | public/non-secret local CV config template | CV-0 | CV-owned | 2026-12-16 |
| `cv_service/pyproject.toml` | `ruff` and `pytest` config (`requires-python >=3.11`) | CV-0 | CV-owned | 2026-12-16 |
| `cv_service/requirements.txt` | exact pinned runtime + dev packages | CV-0 | CV-owned | 2026-12-16 |
| `cv_service/README.md` | setup, run, test, and proposed root `.env.example` diff | CV-0 | CV-owned | 2026-12-16 |
| `cv_service/app/__init__.py` | package docstring | CV-0 | CV-owned | 2026-12-16 |
| `cv_service/app/config.py` | typed env settings (`pydantic-settings`, upload/web-lookup config) | CV-2 | CV-owned | 2026-12-16 |
| `cv_service/app/barcode.py` | MIME/size validation + multi-pass `zxing-cpp` barcode decoder | CV-2 | CV-owned | 2026-12-16 |
| `cv_service/app/web_lookup.py` | OpenFoodFacts suggestion-only client (`confidence=0.70`) | CV-2 | CV-owned | 2026-12-16 |
| `cv_service/app/logging_config.py` | stdlib stdout logging config | CV-0 | CV-owned | 2026-12-16 |
| `cv_service/app/errors.py` | Blueprint §15.4 error taxonomy (`CvServiceError`) | CV-1 | CV-owned | 2026-12-16 |
| `cv_service/app/auth.py` | Bearer JWT extraction + `CallerIdentity` | CV-1 | CV-owned | 2026-12-16 |
| `cv_service/app/contracts.py` | contract `1.0` Pydantic models + `needs_review()` | CV-1 | CV-owned | 2026-12-16 |
| `cv_service/app/supabase_client.py` | RLS-respecting `httpx.AsyncClient` wrapper + `cv_scans`/Storage helpers | CV-2 | CV-owned | 2026-12-16 |
| `cv_service/app/packaging_ocr.py` | `OcrEngine` protocol, `RapidOcrEngine`, pack field parser, barcode cross-check | CV-3 | CV-owned | 2026-12-16 |
| `cv_service/app/confidence.py` | unified `0.85` `ConfidenceGate` + correction metrics aggregator | CV-4 | CV-owned | 2026-12-16 |
| `cv_service/app/evaluation.py` | offline JSONL accuracy/calibration/confusion-matrix helper | CV-4 | CV-owned | 2026-12-16 |
| `cv_service/scripts/evaluate_cv.py` | CLI wrapper for offline JSONL CV evaluation | CV-4 | CV-owned | 2026-12-16 |
| `cv_service/app/expiry.py` | `ok`/`expiring_soon`/`expired` engine (`CV-D15` precedence) | CV-5 | CV-owned | 2026-12-16 |
| `cv_service/app/scale_reader.py` | OpenCV 7-segment LCD/LED reader + multi-frame consensus | CV-6 | CV-owned | 2026-12-16 |
| `cv_service/app/fruit_ripeness.py` | **DELETED in CV-2R** (per `CV-D27` / prompt `CV-D18`) | CV-7 / CV-2R | CV-owned | 2026-12-16 |
| `cv_service/app/barcode_utils.py` | Normalization, GS1 check digit, UPC-E expansion, lookup variants, GS1 AI parser | CV-2R | CV-owned | 2026-12-16 |
| `cv_service/eval/barcode_bench.py` | 12-symbology × 15-condition synthetic benchmark + local sample & `cv2.barcode` probe | CV-2R | CV-owned | 2026-12-16 |
| `cv_service/tests/test_barcode_utils.py` | Check-digit, variant, UPC-E, and GS1 HRI/FNC1 unit tests | CV-2R | CV-owned | 2026-12-16 |
| `cv_service/tests/test_fruit_ripeness.py` | **DELETED in CV-2R** (per `CV-D27` / prompt `CV-D18`) | CV-7 / CV-2R | CV-owned | 2026-12-16 |
| `src/features/capture/scanner/{types,normalize,gs1,nativeEngine,wasmEngine,pipeline,scanner.worker,useScanner,supabaseCapture}.ts` | Modular on-device barcode/2D scanner engine (zero server, zero image upload) | CV-2R | SHARED (pre-approved) | 2026-12-16 |
| `src/features/capture/{ScanOverlay,ScannerDebugPanel}.tsx` | Scan-zone overlay & dev-only debug panel (`?cv_debug=1`) | CV-2R | SHARED (pre-approved) | 2026-12-16 |
| `src/features/capture/scanner/{normalize,gs1,pipeline}.test.ts` & `testPng.ts` | On-device scanner unit + real WASM pipeline tests + zero-dep PNG helper | CV-2R | SHARED (pre-approved) | 2026-12-16 |
| `src/features/capture/scanner/__fixtures__/*.png` | 13 tiny pure synthetic PNG fixtures (`215 KB` total, zero real photos) | CV-2R | SHARED (pre-approved) | 2026-12-16 |
| `e2e/scanner.spec.ts` | Playwright Chrome E2E: offline upload, simulated camera, track stop on hidden/leave | CV-2R | SHARED (pre-approved) | 2026-12-16 |
| `src/features/capture/{LiveBarcodeScanner.tsx,barcodeWorker.ts,barcodeUtils.ts,barcodeUtils.test.ts}` | **REPLACED/DELETED** by modular `src/features/capture/scanner/*` | CV-2R | SHARED (pre-approved) | 2026-12-16 |
| `docs/plans/cv-2r.md` | CV-2R Task A deletion list & Task B implementation plan | CV-2R | CV-owned | 2026-12-16 |
| `docs/evidence/cv-2r-diagnosis.md` | CV-2R Step 1 root-cause diagnosis (10 causes + enum audit) | CV-2R | CV-owned | 2026-12-16 |
| `docs/evidence/cv-2r.md` | CV-2R benchmark numbers, deletions, misses & verification evidence | CV-2R | CV-owned | 2026-12-16 |
| `docs/evidence/cv-2r-device-test.md` | Real laptop/phone test matrix template (user fills) | CV-2R | CV-owned | 2026-12-16 |
| `README.md` | Added Camera & HTTPS Setup section linking to `MOBILE_TEST_GUIDE.md` | CV-2R | SHARED (pre-approved) | 2026-12-16 |
| `package.json` & `package-lock.json` | Added single barcode dependency `zxing-wasm@3.1.9` | CV-2R | SHARED (pre-approved) | 2026-12-16 |
| `cv_service/app/main.py` | FastAPI factory: `/health`, `/v1/me`, `/v1/analyze`, `/v1/scans`, `/v1/scans/{id}/confirm`, `/v1/metrics/corrections`, `/v1/expiry/recompute` | CV-7 | CV-owned | 2026-12-16 |
| `cv_service/tests/__init__.py` | test package docstring | CV-0 | CV-owned | 2026-12-16 |
| `cv_service/tests/fixtures_barcode.py` | pure synthetic EAN-13 & blank PNG generators | CV-2 | CV-owned | 2026-12-16 |
| `cv_service/tests/test_health.py` | `/health` and `Settings` smoke tests (6 tests) | CV-0 | CV-owned | 2026-12-16 |
| `cv_service/tests/test_auth.py` | Bearer auth & `/v1/me` tests (11 tests) | CV-1 | CV-owned | 2026-12-16 |
| `cv_service/tests/test_contracts.py` | contract `1.0` validation tests (12 tests) | CV-1 | CV-owned | 2026-12-16 |
| `cv_service/tests/test_supabase_client.py` | `httpx.MockTransport` Supabase client tests (12 tests) | CV-1 | CV-owned | 2026-12-16 |
| `cv_service/tests/test_barcode.py` | barcode decode & upload validation tests (6 tests) | CV-2 | CV-owned | 2026-12-16 |
| `cv_service/tests/test_web_lookup.py` | OpenFoodFacts suggestion client tests (2 tests) | CV-2 | CV-owned | 2026-12-16 |
| `cv_service/tests/test_analyze_and_confirm.py` | `/v1/analyze` & `/v1/scans/{id}/confirm` tests (9 tests) | CV-2 | CV-owned | 2026-12-16 |
| `supabase/migrations/20261216000007_cv1_scans.sql` | `cv_scans` table + private `cv-scans` bucket + RLS | CV-1/2 | SHARED (applied) | 2026-12-16 |
| `docs/plans/cv-2.md` | CV-2 plan + proposed capture UI (`SHARED`) | CV-2 | CV-owned | 2026-12-16 |
| `docs/evidence/cv-2.md` | CV-2 verification & DB setup evidence | CV-2 | CV-owned | 2026-12-16 |
| `docs/evidence/cv-2-review.md` | CV-2 hostile review | CV-2 | CV-owned | 2026-12-16 |
| `docs/plans/cv-1.md` | CV-1 plan + deferred `cv_scans` SQL proposal | CV-1 | CV-owned | 2026-12-16 |
| `docs/evidence/cv-1.md` | CV-1 verification evidence | CV-1 | CV-owned | 2026-12-16 |
| `docs/evidence/cv-1-review.md` | CV-1 hostile review | CV-1 | CV-owned | 2026-12-16 |
| `AGENTS.md` | §9 addendum for `cv_service/` | CV-1 | SHARED (approved) | 2026-12-16 |
| `.env.example` | public CV env variables | CV-1 | SHARED (approved) | 2026-12-16 |
| `.github/workflows/ci.yml` | Python 3.13 `cv-service` CI job | CV-1 | SHARED (approved) | 2026-12-16 |
| `eslint.config.js` | ignore `cv_service/.venv` only (fixes `verify.sh` lint) | CV-1 | SHARED (minimal fix) | 2026-12-16 |
| `scripts/verify.sh` | `cv-ruff-lint`, `cv-ruff-format`, `cv-pytest`, `no-service-role-in-cv` | CV-1 | SHARED (approved) | 2026-12-16 |
| `scripts/checkpoint.sh` | optional scoped `-- <files>` mode (backwards-compatible) | CV-1 | SHARED (approved) | 2026-12-16 |
| `scripts/finish-phase.sh` | `cv-N` → `cv-phase-N` / `cv-phase-N-done` (backwards-compatible) | CV-1 | SHARED (approved) | 2026-12-16 |
| `docs/DECISIONS.md` | CV-1 & CV-3..7 shared-impact decision rows | CV-7 | SHARED (approved) | 2026-12-16 |
| `cv_service/tests/test_packaging_ocr.py` | packaging OCR, cross-check & real `RapidOcrEngine` tests (5 tests) | CV-3 | CV-owned | 2026-12-16 |
| `cv_service/tests/test_confidence_and_eval.py` | confidence gate, correction metrics & eval tests (3 tests) | CV-4 | CV-owned | 2026-12-16 |
| `cv_service/tests/test_expiry.py` | expiry status boundaries & precedence tests (6 tests) | CV-5 | CV-owned | 2026-12-16 |
| `cv_service/tests/test_scale_reader.py` | synthetic LCD/LED 7-segment & consensus tests (3 tests) | CV-6 | CV-owned | 2026-12-16 |
| `cv_service/tests/test_fruit_ripeness.py` | fruit/ripeness heuristic & `is_estimate` tests (3 tests) | CV-7 | CV-owned | 2026-12-16 |
| `supabase/functions/ingest-expiry-status/index.ts` | strict integer `days_remaining` + valid `computed_at` validation | CV-5 | SHARED | 2026-12-16 |
| `supabase/functions/ingest-expiry-status/index_test.ts` | Deno test file (not executed locally — no Deno installed) | CV-5 | SHARED | 2026-12-16 |
| `vite.config.ts` | LAN `host: '0.0.0.0'` + single-origin `/cv-api` proxy to `127.0.0.1:8000` | CV-7 | SHARED | 2026-12-16 |
| `src/services/cv.service.ts` | strictly typed frontend client defaulting to `/cv-api` | CV-7 | SHARED | 2026-12-16 |
| `src/features/capture/CvCapturePage.tsx` | mobile-first 4-mode scanner, correction form, expiry trigger & scan log | CV-7 | SHARED | 2026-12-16 |
| `src/features/capture/CvCapturePage.test.tsx` | Vitest tests for mode switch, suggestion/estimate badges & corrections (3 tests) | CV-7 | SHARED | 2026-12-16 |
| `src/features/inventory/DetectionsPage.tsx` | added `Edit & Approve` drawer (`batch`, `location`, `quantity`, `note`) | CV-7 | SHARED | 2026-12-16 |
| `src/app/layouts/AppLayout.tsx` | added `/inventory/scan` nav link (`inventory:write`) | CV-7 | SHARED | 2026-12-16 |
| `src/app/router.tsx` | lazy-loaded `/inventory/scan` route behind `RoleGuard` | CV-7 | SHARED | 2026-12-16 |
| `src/locales/en.json` & `src/locales/hi.json` | added `nav.cvCapture`, `integrations.*` drawer keys, `cvCapture.*` keys | CV-7 | SHARED | 2026-12-16 |
| `docs/MOBILE_TEST_GUIDE.md` | laptop + phone Wi-Fi setup & end-to-end test checklist | CV-7 | CV-owned | 2026-12-16 |
| `docs/plans/cv-3.md`..`cv-7.md` | plans for CV-3 through CV-7 | CV-3..7 | CV-owned | 2026-12-16 |
| `docs/evidence/cv-3.md`..`cv-7.md` | verification evidence & honest synthetic-only caveats | CV-3..7 | CV-owned | 2026-12-16 |

(Add a row for every file created, renamed or deleted. Mark SHARED files clearly.)

## 8. Database changes (migrations added by CV work)

- **Hosted dev Supabase project:** `supply_sarthi` (`<dev-project-ref>`, `eu-west-1`, Postgres `17.12.0.002`; real URL stored only in gitignored `.env` files).
- **Applied migrations (7/7, verified via `list_migrations`):** `phase1_auth_rls`, `phase2_inventory`, `phase3_logistics`, `phase4_tracking`, `phase5_analytics`, `phase6_integrations`, `cv1_scans`.
- **New CV migration (`supabase/migrations/20261216000007_cv1_scans.sql`):**
  - Table `public.cv_scans` (`id`, `organization_id`, `uploaded_by`, `scan_type`, `storage_path`, `raw_fields`, `field_confidences`, `user_corrections`, `low_confidence_flag`, `linked_cv_event_id`, `created_at`, `updated_at`), indexes, `trg_cv_scans_updated_at`.
  - RLS enabled; `anon` revoked; `DELETE` revoked from `authenticated`; org-member `SELECT`; staff (`admin | warehouse_manager | inventory_staff`) `INSERT` (checking `uploaded_by`) and `UPDATE` (with `USING` + `WITH CHECK`).
  - Private Storage bucket `cv-scans` (`public = false`, 10 MiB limit, `image/jpeg | image/png | image/webp`) with regex-guarded org-prefix `storage.objects` policies (`SELECT`, `INSERT`, `UPDATE`).
- **RLS Audit:** `audit-rls.sql` returned `[]` (0 violations across all 24 `public` tables).
- **Edge Functions:** Both deployed `ACTIVE` v1 on `supply_sarthi` (`<dev-project-ref>`):
  - `ingest-cv-event` (`verify_jwt: false`, handles JWT + `x-integration-key` internally; live `POST` returned `401`).
  - `ingest-expiry-status` (`verify_jwt: true`, enforces `Number.isInteger(body.days_remaining)` + valid `Date.parse(body.computed_at)`).
- **Seed data:** `supabase/seed.sql` was **intentionally not run** on the hosted project (contains weak known password `DemoPass123!`).

## 9. CV service API

### Implemented (CV-0)

- **`GET /health`**
  - **Auth:** None (public non-sensitive readiness probe; never returns `supabase_anon_key` or env dumps).
  - **Request:** No body or query parameters.
  - **Response (`200 OK`):**
    ```json
    {
      "status": "ok",
      "service": "supply-sarthi-cv-service",
      "version": "0.1.0",
      "environment": "local",
      "confidence_threshold": 0.85,
      "auto_approve": false,
      "vlm_fallback_enabled": false
    }
    ```
  - **Errors:** None expected for valid requests (`405` on unsupported methods from FastAPI).

### Implemented (CV-1)

- **`GET /v1/me`**
  - **Auth:** `Authorization: Bearer <supabase-user-jwt>` (forwarded to Supabase Auth + PostgREST under RLS; raw token never logged or returned).
  - **Request:** No body or query parameters.
  - **Response (`200 OK`):**
    ```json
    {
      "auth_user_id": "uuid",
      "email": "staff@alpha.local",
      "profile_id": "uuid",
      "memberships": [
        { "organization_id": "uuid", "role": "inventory_staff", "status": "active" }
      ]
    }
    ```
  - **Errors:** `401` (`auth`) for missing/invalid header or rejected JWT, `403` (`permission`), `502` (`external`), `503` (`network`). All errors use `{"error": {"kind": "<taxonomy>", "message": "<safe-text>"}}`.

### Implemented (CV-2)

- **`POST /v1/analyze`** (`multipart/form-data`)
  - **Auth:** `Authorization: Bearer <supabase-user-jwt>` (RLS enforced).
  - **Request:** `organization_id` (UUID form field), `scan_type` (default `"barcode"`; only `"barcode"` enabled in CV-2), `file` (JPEG/PNG/WebP, max 10 MiB).
  - **Response (`200 OK`):** `scan_id`, `scan_type`, `storage_path`, `barcodes[]`, `selected_barcode`, `product_matches[]` (0, 1, or multiple duplicate-barcode rows), `web_suggestion` (OpenFoodFacts `suggestion_only: true`, `confidence: 0.70`, or `null`), `field_confidences`, `low_confidence_flag`, `needs_human_confirmation: true`, `auto_approve: false`, `confidence_threshold`.
  - **Errors:** `400` (`validation`) for unsupported `scan_type`, invalid MIME, empty/oversize/corrupt image; `401` (`auth`), `403` (`permission`), `502` (`external`), `503` (`network`).

- **`POST /v1/scans/{scan_id}/confirm`**
  - **Auth:** `Authorization: Bearer <supabase-user-jwt>`.
  - **Request (JSON):** `organization_id`, `product_id`, `warehouse_id`, `quantity` (`> 0`), `direction` (`"inbound" | "outbound"`), optional `batch_id`, `location_id`, `confirmed_barcode`, `event_id` (idempotency), `notes`.
  - **Response (`200 OK`):** `scan_id`, `cv_event` (`pending_review`, `auto_approve: false`), `user_corrections` (`{"barcode": {"suggested": ..., "confirmed": ...}}` when corrected), `auto_approve: false`.
  - **Errors:** `403` (`permission`) on cross-org scan mismatch; `404` (`validation`) if scan not found under RLS; `401`/`502`/`503`.

### Implemented (CV-3 through CV-7)

- **`GET /health`** now also returns `expiring_soon_days` (`7`) and `supported_scan_types` (`["barcode", "packaging", "scale", "fruit"]`).
- **`POST /v1/analyze`** (`multipart/form-data`) now supports all 4 modes: `barcode`, `packaging` (optional `barcode_hint`), `scale` (multi-frame `files` up to 10, `unit_hint: "kg" | "g"`), and `fruit` (optional `fruit_hint`). Returns unified `AnalyzeResponse` with `confidence_gate` (`threshold: 0.85`, `low_confidence_flag`, `flagged_fields`, `reasons`), `needs_human_confirmation: true`, `auto_approve: false`.
- **`POST /v1/scans/{scan_id}/confirm`** logs `user_corrections` across all modes via `confirmed_fields` (plus `confirmed_barcode`) and attaches `is_estimate` / `estimated_shelf_life_days` / `estimated_expiry_date` metadata for fruit scans.
- **`GET /v1/scans`** (`?organization_id=<uuid>&limit=50`): lists recent org scans under caller RLS.
- **`GET /v1/metrics/corrections`** (`?organization_id=<uuid>&limit=200`): returns `total_scans`, `flagged_count`, `flagged_rate`, `corrected_scan_count`, `correction_rate`, `corrections_by_field`, `scans_by_type`.
- **`POST /v1/expiry/recompute`** (`{ organization_id, expiring_soon_days? }`): fetches org batches, computes `ok | expiring_soon | expired` in Python, skips null `expiry_date`, and posts updates to deployed `ingest-expiry-status`.

### Implemented (CV-2R — Packaged items only, 1D + 2D barcode repair & tuning)

- **`GET /health`**: `supported_scan_types` is now `["barcode", "packaging", "scale"]` (`"fruit"` removed; `scale` remains on hold in backend, hidden in UI).
- **`POST /v1/analyze`** (`scan_type="barcode"`):
  - Decodes explicit 12 formats (8× 1D: `EAN13`, `EAN8`, `UPCA`, `UPCE`, `Code128`, `Code39`, `ITF`, `Code93`; 4× 2D: `QRCode`, `DataMatrix`, `PDF417`, `Aztec`) with `CV_BARCODE_TIME_BUDGET_MS` (`1500` ms default).
  - Returns legacy `barcodes[]` plus `symbols[]` (with `text`, `format`, `confidence`, `stage`, `position`, `content_type`, `symbology_identifier`, `check_digit_valid`, `lookup_variants`, `gs1`), `failure_reason` (`too_small | too_blurry | too_dark | time_budget_exceeded | no_barcode_found`), `decode_ms`, and `gs1_suggestions` (`gtin`, `batch_number`, `mfg_date`, `expiry_date`, `serial`, `raw_ais`, `confidence`).
  - Lookup tries every normalized variant across all decoded symbols (incl. UPC-A→EAN-13 `0` prefix and GS1 GTIN). Invalid check digits are flagged (`invalid_check_digit` in `confidence_gate.reasons`), never discarded.
  - Rejects `scan_type="fruit"` with HTTP `400` (`validation`).

### Planned (CV-9; CV-6 & CV-8 ON HOLD)

Real-photo packaged-item evaluation & hardening, demo path: `barcode/2D scan → pack OCR → confirm → approve → expiry status updates`. (`CV-6` scale display and `CV-8` loose goods remain `ON HOLD` awaiting user confirmation.)

## 10. Change log and results

**Change log (append-only, newest at the bottom)**

| Date | Phase | Change | Files | UPDATE IDs |
|---|---|---|---|---|
| | CV-0 | Context, skill and workflow files added | docs/CV_CONTEXT.md, .agent/... | |
| 2026-12-16 | CV-0 | Re-verified repo/contract/script facts (found missing `SKILL.md` and minor drift); built `cv_service/` FastAPI skeleton on local branch `cv-phase-0`; verified `ruff`, `pytest`, live `/health`, and `secret-scan.sh` (uncommitted pending checkpoint approval) | `cv_service/**`, `docs/CV_CONTEXT.md`, `docs/plans/cv-0.md`, `docs/evidence/cv-0.md`, `docs/evidence/cv-0-review.md` | pending |
| 2026-12-16 | CV-1 | Applied approved CV-0 SHARED changes (`AGENTS.md` §9, `.env.example`, `ci.yml`, `verify.sh`, `checkpoint.sh`, `finish-phase.sh`, `DECISIONS.md`, `eslint.config.js` ignoring `cv_service/.venv`); built `errors.py`, `auth.py`, `contracts.py`, `supabase_client.py`, `GET /v1/me`, and 35 new pytest tests (41 total); `verify.sh` GREEN (DB skipped — no Docker) | `cv_service/**`, approved SHARED files, `docs/CV_CONTEXT.md`, `docs/plans/cv-1.md`, `docs/evidence/cv-1.md`, `docs/evidence/cv-1-review.md` | see `docs/UPDATES.md` |
| 2026-12-16 | CV-2 | Amended `AGENTS.md` §2 for dev hosted Supabase + local RTX 5050 GPU; applied all 7 migrations (incl. `cv1_scans` + private `cv-scans` bucket) to `supply_sarthi`, deployed `ingest-cv-event` (`ACTIVE`, live `401` verified), created gitignored local `.env` files, built `barcode.py` (`zxing-cpp` + OpenCV), `web_lookup.py`, `POST /v1/analyze`, `POST /v1/scans/{id}/confirm`, synthetic EAN-13 generator & 17 new tests (58 total); `verify.sh` GREEN (no push per user request) | `AGENTS.md`, `docs/DECISIONS.md`, `supabase/migrations/20261216000007_cv1_scans.sql`, `cv_service/**`, `docs/CV_CONTEXT.md`, `docs/plans/cv-2.md`, `docs/evidence/cv-2.md`, `docs/evidence/cv-2-review.md` | uncommitted (no push) |
| 2026-12-16 | CV-3..7 | Built Packaging OCR (`RapidOCR` + `RapidFuzz`), unified `0.85` `ConfidenceGate` + corrections/eval CLI, Expiry engine + deployed `ingest-expiry-status` (`ACTIVE`), multi-frame 7-segment LCD/LED Scale reader, HSV baseline Fruit/Ripeness classifier (`is_estimate: true`); connected React `CvCapturePage` (`/inventory/scan`) + `DetectionsPage` `Edit & Approve` drawer + `en`/`hi` keys + Vite `/cv-api` LAN proxy (`0.0.0.0:5173`); hardened email/password auth UX (`errors.ts` specific codes, `AuthProvider` race guard, `LoginPage` resend confirmation email, accurate `SignupPage` copy), updated `.env.example` templates & scrubbed project refs/LAN IPs from public docs | `cv_service/**`, `supabase/functions/ingest-expiry-status/**`, `vite.config.ts`, `src/services/{cv,auth}.service.ts`, `src/features/capture/**`, `src/features/inventory/DetectionsPage.tsx`, `src/app/{AuthProvider,router,layouts/AppLayout,auth/LoginPage,auth/SignupPage,auth/AuthFlow.test}.tsx`, `src/lib/{errors,errors.test}.ts`, `src/locales/{en,hi}.json`, `.env.example`, `docs/{CV_CONTEXT,DECISIONS,MOBILE_TEST_GUIDE}.md`, `docs/{plans,evidence}/cv-{3..7}.md` | branch `cv-phase-3-to-7` |
| 2026-12-16 | CV-2R | Task A: narrowed CV scope to packaged items only (`CV-D27`, prompt `CV-D18`), superseded `CV-D8`/`CV-D15`, removed `fruit_ripeness.py`/`test_fruit_ripeness.py`, cleaned fruit code/UI/i18n/tests, marked `CV-7 = REMOVED` and `CV-6`/`CV-8 = ON HOLD`. Task B: diagnosed 10 scanner root causes (`cv-2r-diagnosis.md`), built `barcode_utils.py`, multi-pass 12-format `barcode.py` (EXIF, alpha composite, x2/x3/x4 upscale, CLAHE/adaptive/Otsu, 1D ROI + 2×2 tiles, budget, failure reason, GS1/check-digit/variants), `eval/barcode_bench.py`, installed `zxing-wasm@3.1.9` (bundled locally via Vite 8), built `barcodeWorker.ts` + `LiveBarcodeScanner.tsx` (focus/torch/stabilization/debug flag), updated `CvCapturePage.tsx` (packaged-only tabs, live scanner, always-visible manual entry, clickable multi-symbol picker, GS1 batch prefill, failure guidance, EN/HI), updated README/MOBILE_TEST_GUIDE/DECISIONS, wrote `cv-2r.md` & `cv-2r-device-test.md`. | `cv_service/**`, `src/features/capture/**`, `src/services/cv.service.ts`, `src/locales/{en,hi}.json`, `package.json`, `package-lock.json`, `.env.example`, `README.md`, `docs/{CV_CONTEXT,DECISIONS,MOBILE_TEST_GUIDE}.md`, `docs/plans/cv-2r.md`, `docs/evidence/cv-2r*.md` | uncommitted on `cv-phase-2r` (`scripts/checkpoint.sh` removed in `526c0ff`) |
| 2026-12-16 | CV-2R (amended) | Pivoted scanner to **100% on-device, zero server/cloud compute** (`CV-D30`..`CV-D34`, prompt `CV-D19`..`CV-D23`): deferred `CV-3` OCR, superseded `CV-D9` (for scanning) + `CV-D22`/`CV-D26`/`CV-D28` (for runtime). Built modular `src/features/capture/scanner/{types,normalize,gs1,nativeEngine,wasmEngine,pipeline,scanner.worker,useScanner,supabaseCapture}.ts` + `ScanOverlay.tsx` + `ScannerDebugPanel.tsx`; bilinear x2/x3/x4 upscale + cheap histogram stretch + photo-only deep passes (`±15°` deskew, 2×2 tiles); adaptive FPS, `requestVideoFrameCallback`, `visibilitychange` + 60s inactivity stop/resume; removed all `cv.service.ts` imports from `CvCapturePage.tsx`; wired direct Supabase RLS `products` lookup, prefilled `createProduct`, `createBatch` from GS1 dates, zero-image `cv_scans` (`storage_path: null`), `ingest-cv-event` (`pending_review`). Generated 13 tiny synthetic PNG fixtures (`215 KB`), added `normalize`/`gs1`/`pipeline` Vitest tests + `e2e/scanner.spec.ts` (real Chrome, simulated camera, offline blocked network, track lifecycle). Verified `verify.sh` GREEN with `cv_service/` stopped. | `src/features/capture/**`, `src/locales/{en,hi}.json`, `e2e/scanner.spec.ts`, `README.md`, `cv_service/README.md`, `docs/{CV_CONTEXT,DECISIONS,MOBILE_TEST_GUIDE}.md`, `docs/plans/cv-2r.md`, `docs/evidence/cv-2r*.md` | uncommitted on `cv-phase-2r` |

**Test and evaluation results:**
- 2026-12-16 (CV-0, Python 3.13.17): `ruff check .` = pass (0 errors); `ruff format --check .` = pass (7 files already formatted); `pytest -v` = 6 passed, 1 Starlette deprecation warning (`httpx` vs `httpx2`) in 0.31s; live `uvicorn app.main:app --host 127.0.0.1 --port 8019` `GET /health` = HTTP 200 with expected JSON. Secret scan recorded in `docs/evidence/cv-0.md`.
- 2026-12-16 (CV-1, Python 3.13.17 + Node): `bash scripts/verify.sh` = `RESULT: GREEN` (exit `0`) — `typecheck`, `lint`, `unit-tests` (14 files, 38 passed), `build` (615ms), `no-service-role-in-frontend`, `no-committed-env`, `cv-ruff-lint` (0 errors), `cv-ruff-format` (14 files formatted), `cv-pytest` (41 passed, 1 Starlette deprecation warning in 0.43s), `no-service-role-in-cv`. DB checks skipped (`docker/supabase CLI unavailable`).
- 2026-12-16 (CV-2, Python 3.13.17 + Node + live hosted dev Supabase): `bash scripts/verify.sh` = `RESULT: GREEN` (exit `0`) — Vitest 14 files/38 passed (`2.80s`), build `624ms`, `cv-ruff-lint` 0 errors, `cv-ruff-format` 20 files formatted, `cv-pytest` **58 passed, 1 warning in 2.74s**, `no-service-role-in-frontend`/`cv` + `no-committed-env` passed. Live `supply_sarthi` verified: 7/7 migrations, 24/24 tables RLS enabled (`audit-rls.sql` empty), `cv-scans` private bucket, `ingest-cv-event` HTTP `401` on empty `POST`.
- 2026-12-16 (CV-3..7 + Frontend + Mobile LAN): `scripts/verify.sh` = `RESULT: GREEN` (exit `0`) — `typecheck` pass, `lint` pass (0 errors), Vitest **15 files / 43 tests passed (`3.68s`)**, `build` pass (`597ms` pre-auth-update; green post-auth-update), `no-service-role-in-frontend`/`cv` + `no-committed-env` pass, `cv-ruff-lint` 0 errors, `cv-ruff-format` 32 files formatted, `cv-pytest` **78 passed, 1 warning in 3.35s**. Live proxy smoke test passed HTTP `200` on `http://127.0.0.1:5173/cv-api/health`, `http://<YOUR_LAPTOP_WIFI_IP>:5173/cv-api/health`, `http://<YOUR_LAPTOP_WIFI_IP>:5173/inventory/scan` (`567 bytes`), and `http://127.0.0.1:8000/health`. `scripts/secret-scan.sh` = `✔ secret scan clean` (exit `0`). DB checks in `verify.sh` skipped (`docker/supabase CLI unavailable`); Deno `index_test.ts` not run locally (no Deno).
- 2026-12-16 (CV-2R, `cv-phase-2r`):
  - Server benchmark (`cv_service/eval/barcode_bench.py`, 12 symbologies × 15 conditions = 180 cases): Clean `12/12` (`100.0%`, baseline `12/12`), Mild `83/84` (`98.8%`, baseline `83/84`; single miss `PDF417 / rot_15deg`), Harsh `83/84` (`98.8%`, baseline `82/84`; single miss `Aztec / scale_0.25x`), latency avg `69.7 ms` / p95 `315.6 ms`, `cv2.barcode` extra hits `0` (`pyzbar` absent).
  - Local gitignored `sample_4symbols.png` (`290×179 px`): baseline `3/4` (missed `Code128`); CV-2R full `4/4` (`63.7 ms`, `Code128` via `pass1_upscale_3x` `0.82`); all 4 single-symbol crops `4/4` (`20.4 ms`, `13.2 ms`, `10.6 ms`, `35.3 ms`).
  - `zxing-wasm@3.1.9` Node measurement (12-format explicit list): `12/12` clean symbologies decoded validly (`4.5 ms` warm avg); `sample_4symbols.png` `3/4` raw hits at `6.1 ms` warm avg (`1499.1 ms` cold WASM init).
  - `cv_service`: `ruff check .` = `0` errors, `ruff format --check .` = `33 files already formatted`, `pytest -q` = **`88 passed`** (1 Starlette deprecation warning).
  - Frontend: Vitest **`16 files / 50 tests passed`**, Vite 8 build bundled `barcodeWorker-*.js` (`46.43 kB`) + `zxing_reader-*.wasm` (`958.79 kB` / `418.90 kB` gzip). Final `scripts/verify.sh` + `secret-scan.sh` executed immediately after these doc updates.

- 2026-12-16 (CV-2R amended — on-device, `cv_service` stopped):
  - WASM 168-case synthetic matrix (`12 × 14`, bilinear upscale, `2000 px` cap): Clean **`12/12` (`100.0%`)**, Mild **`72/72` (`100.0%`)**, Harsh **`83/84` (`98.8%`)** (single miss: `Aztec / scale_0.25x`), Photo latency **`73.9 ms` median / `138.4 ms` p95**, Live clean **`4.3 ms` median / `32.8 ms` p95**.
  - Local gitignored `sample_4symbols.png` (`290×179 px`): Photo **`4/4` (`102.7 ms`)**, Live **`4/4` (`28.9 ms`)** (`Code128` via `pass1_stretch_3x`).
  - Playwright real Chrome E2E (`e2e/scanner.spec.ts`): **`2 passed` (`5.9s`)** — Upload offline `4/4` (`[]` non-lookup blocked requests), Live simulated camera **`878 ms`** to `4/4` (`[]` non-lookup blocked requests), tab hidden `{ stopped: 1, total: 1 }`, SPA page leave `{ stopped: 2, total: 2 }`.
  - Bundle budgets (`zlib.gzipSync`): lazy scanner total (UI `11,099 B` + Worker `17,991 B` + WASM `416,165 B`) = **`445,255 B` (`434.8 KiB` gz, ≤ `600 KB` budget)**; main bundle `1,422.50 kB` (`+0.71 kB` gz from EN/HI i18n only, zero scanner code).
  - Vitest: **`18 files / 57 tests passed`**; `tsc` 0 errors; `eslint` 0 errors.

**CV-2R (Amended — On-Device) Handoff note (2026-12-16, AWAITING_REVIEW):**
- **Exists:** Branch `cv-phase-2r` (uncommitted) with fully on-device modular `src/features/capture/scanner/*`, zero `cv_service` runtime calls, zero image uploads (`cv_scans.storage_path = null`), direct Supabase RLS `products` lookup / prefilled `createProduct` / GS1 `createBatch` / `ingest-cv-event` (`pending_review`), 13 tiny synthetic PNG fixtures, Vitest suite (`57` tests), real Chrome Playwright E2E (`e2e/scanner.spec.ts`), updated `README.md` / `cv_service/README.md` / `MOBILE_TEST_GUIDE.md` / `DECISIONS.md` / `cv-2r.md` / `cv-2r-device-test.md`.
- **Deviations / Missing repo files:** `SKILL.md` absent; `AGENTS.md`/`PROGRESS.md`/`UPDATES.md`/`scripts/checkpoint.sh`/`finish-phase.sh` removed on `origin/main` in `526c0ff`. Decision IDs numbered `CV-D30`..`CV-D34` (prompt labels `CV-D19`..`CV-D23`) to avoid colliding with historical entries. Main bundle grew `+0.71 kB` gz strictly from EN/HI i18n strings (zero scanner JS/WASM).
- **Known debt / gaps:** `Aztec / scale_0.25x` (`83/84` harsh) collapses below readable module width. No HTTPS tunnel/cert tool installed locally; real phone/handset testing must be completed by user in `docs/evidence/cv-2r-device-test.md`. `cv_service/app/web_lookup.py` and `src/services/cv.service.ts` are unused at runtime (proposed for removal with user OK).
- **Pitfalls:** Keep `cv_service/` stopped when running/demoing the web app. Never commit `.env` files, `cv_service/local_samples/`, real photos, or self-signed certs.

**CV-0 Handoff note (2026-12-16, DONE):**
- **Exists:** Local branch `cv-phase-0` (uncommitted — `checkpoint.sh` not run because its `git add -A` would commit pre-existing deleted `.agent/workflows/*.md` and `.gravitas/` and push to the public remote); `cv_service/` FastAPI skeleton with `GET /health`, `pydantic-settings` config, logging, pinned `requirements.txt`, `pyproject.toml`, `.env.example`, `.gitignore`, `README.md`, 6 passing tests; `docs/plans/cv-0.md`, `docs/evidence/cv-0.md`, `docs/evidence/cv-0-review.md`.
- **Deviations:** `cv_service/.venv` uses Python 3.13.17 instead of host default 3.15.2 (CV-D18). Changes remain uncommitted pending approval of checkpoint/branch handling.
- **Known debt / gaps:** `.agent/skills/supply-sarthi-cv/SKILL.md` is missing from the repo; `docker` and `supabase` CLI are not on `PATH` here; Starlette 1.10 emits a deprecation warning for `httpx` in `TestClient`; `DetectionsPage.tsx` does not yet pass `locationId`/`batchId`/`quantity` overrides when approving.
- **Pitfalls for CV-1:** Do not run `scripts/checkpoint.sh` as-is while unrelated files are dirty in the working tree. Use `C:\Program Files\Git\bin\bash.exe` on Windows PowerShell (not the WSL shim). Confirm `validateCvPayload` behavior and `cv_scans` schema against the missing `SKILL.md` before writing migrations.
- **Run commands:** `cd cv_service; .\.venv\Scripts\uvicorn.exe app.main:app --reload --host 127.0.0.1 --port 8000` · Checks: `.\.venv\Scripts\ruff.exe check .`, `.\.venv\Scripts\ruff.exe format --check .`, `.\.venv\Scripts\pytest.exe -v`.

**CV-1 Handoff note (2026-12-16, AWAITING_REVIEW):**
- **Exists:** Branch `cv-phase-1` with all approved CV-0 SHARED tooling updates + `cv_service/app/{errors,auth,contracts,supabase_client}.py`, `GET /v1/me`, 41 passing pytest tests, `docs/plans/cv-1.md` (with deferred `cv_scans` SQL proposal), `docs/evidence/cv-1.md`, `docs/evidence/cv-1-review.md`. Full `scripts/verify.sh` passes GREEN (web + Python + security hygiene; DB skipped).
- **Deviations:** Added `'cv_service/.venv'` to `eslint.config.js` ignores so `npm run lint` doesn't scan pip's vendored JS inside `.venv`. DB migration/pgTAP deferred per `CV-D20`.
- **Known debt / gaps:** No live Docker/Supabase CLI on this host (DB migration & pgTAP deferred); Starlette 1.10 `httpx` deprecation warning in `TestClient`; `DetectionsPage.tsx` approval UI lacks `locationId`/`batchId`/`quantity` selectors.
- **Pitfalls for CV-2:** Always use `scripts/checkpoint.sh cv-N "<type>" "<msg>" "<summary>" -- <files...>` while `.agent/workflows/*.md` deletions and `.gravitas/` remain in the workspace. When calling `lookup_products_by_barcode`, handle 0, 1, and multiple results (`products.barcode` is non-unique).
- **Run commands:** `cd C:\Users\shkal\ansel\supply-sarthi\cv_service; .\.venv\Scripts\uvicorn.exe app.main:app --reload --host 127.0.0.1 --port 8000` · Full check: `& 'C:\Program Files\Git\bin\bash.exe' scripts/verify.sh`.

**CV-2 Handoff note (2026-12-16, AWAITING_REVIEW):**
- **Exists:** Live hosted dev DB `supply_sarthi` (`<dev-project-ref>`) with all 7 migrations + private `cv-scans` bucket + `ingest-cv-event` Edge Function (`ACTIVE`, v1); gitignored local `.env` and `cv_service/.env` configured with public URL + publishable key; local branch `cv-phase-2` with `barcode.py`, `web_lookup.py`, `POST /v1/analyze`, `POST /v1/scans/{id}/confirm`, `cv_scans` + Storage helpers, synthetic EAN-13 generator, and **58 passing pytest tests**; `docs/plans/cv-2.md`, `docs/evidence/cv-2.md`, `docs/evidence/cv-2-review.md`.
- **Deviations:** `ingest-expiry-status` deploy hit a transient MCP TCP timeout (deferred to CV-5). `seed.sql` was skipped on hosted DB for security. Frontend capture page (`src/features/capture/`) is proposed in `docs/plans/cv-2.md`, not yet built. No commit/push performed per user request.
- **Known debt / gaps:** 3 existing trigger `SECURITY DEFINER` functions (`derive_batch_org`, `handle_new_user`, `validate_location_hierarchy`) flagged callable by `anon` by Supabase security advisor; `DetectionsPage.tsx` still lacks `locationId`/`batchId`/`quantity` pickers on approve; no real-photo barcode accuracy benchmark yet (synthetic EAN-13 only).
- **Pitfalls for CV-3:** Choose OCR engine (RapidOCR / EasyOCR / PaddleOCR) by measuring accuracy + install size on synthetic packaging images using your RTX 5050 GPU (`CUDA`) vs CPU fallback. Keep `CV_VLM_FALLBACK_ENABLED=false` (`CV-D16`).
**CV-3..7 + Frontend + Mobile LAN Handoff note (2026-12-16, AWAITING_REVIEW):**
- **Exists:** Full CV-0..CV-7 FastAPI backend (`78` passing pytest tests), both Supabase Edge Functions `ACTIVE` (`ingest-cv-event`, `ingest-expiry-status`), React mobile-first `CvCapturePage` at `/inventory/scan` (`4` modes, native camera `<input capture="environment">`, optional HTTPS live preview, correction logging, `Add batch from scan`, expiry recompute trigger, recent scans & metrics), enhanced `DetectionsPage` with `Edit & Approve` drawer (`batch`/`location`/`quantity`/`note`), hardened email/password auth UX (specific error mapping, `AuthProvider` race guard, `LoginPage` resend confirmation button), single-origin Vite `/cv-api` proxy listening on `0.0.0.0:5173`, and `docs/MOBILE_TEST_GUIDE.md`. Verified `RESULT: GREEN` via `scripts/verify.sh`, live `200 OK` on Wi-Fi LAN, and `secret-scan.sh` clean.
- **Deviations:** `rapidocr-onnxruntime` pulled `opencv-python` alongside `opencv-python-headless`.
- **Known debt / gaps:** No real-world photo accuracy benchmark yet (all CV-2..7 tests are synthetic fixtures); fruit ripeness uses `hsv_baseline_heuristic` (not a trained RTX 5050 GPU neural model yet); 4 Supabase security-advisor `anon_security_definer_function_executable` warnings on trigger/built-in functions (`derive_batch_org`, `handle_new_user`, `validate_location_hierarchy`, `rls_auto_enable`); Deno not installed locally so `ingest-expiry-status/index_test.ts` wasn't executed; `seed.sql` skipped so user must create an auto-confirmed dev user (Dashboard → Authentication → Users) & org/warehouse/product on `supply_sarthi`.
- **Pitfalls for CV-8/CV-9:** Always check current Wi-Fi IPv4 before phone testing. Never commit real customer/product photos or `.env` files to this public repo. Before training a fruit model in CV-9, keep datasets outside git and export ONNX for fast inference on CPU/RTX 5050 GPU.
- **Run commands:** See `docs/MOBILE_TEST_GUIDE.md`. Quick summary — Terminal 1: `cd cv_service; .\.venv\Scripts\uvicorn.exe app.main:app --reload --host 127.0.0.1 --port 8000` · Terminal 2: `npm run dev` · Laptop: `http://localhost:5173` · Phone: `http://<YOUR_LAPTOP_WIFI_IP>:5173`.

## 11. Open questions (ask the user at the start of the relevant phase, in one batch)

### CV-1 Blockers (resolved 2026-12-16)
- [x] **Missing skill file:** Confirmed unavailable; use `docs/CV_CONTEXT.md` + `docs/INTEGRATION_CONTRACTS.md` + `ingest-cv-event` (`CV-D19`).
- [x] **Parth approval for CV-0 SHARED proposals:** Confirmed approved (`AGENTS.md` §9, `.env.example`, `verify.sh`, `ci.yml`, `checkpoint.sh`, `finish-phase.sh`). Note: `eslint.config.js` also received a 1-line `'cv_service/.venv'` ignore so `verify.sh` lint passes.
- [x] **Checkpointing & dirty workspace:** Updated `scripts/checkpoint.sh` with scoped `-- <files>` mode and `scripts/finish-phase.sh` with `cv-N` support. Leave deleted `.agent/workflows/*.md` and `.gravitas/` untouched.
- [x] **Local Supabase environment:** Deferred `cv_scans` migration & pgTAP until Docker + Supabase CLI are installed (`CV-D20`); CV-1 HTTP layer verified with `httpx.MockTransport`.
- [x] **Proposed decisions `CV-D10`–`CV-D18`:** All `CONFIRMED`.

### Later-Phase Blockers
- [x] `public.cv_scans` + private `cv-scans` Storage bucket applied to hosted dev project `supply_sarthi` (`<dev-project-ref>`).
- [x] Capture UI (`src/features/capture/CvCapturePage.tsx`, `/inventory/scan` route, `en`/`hi` keys) and `location`/`batch`/`quantity` `Edit & Approve` drawer in `DetectionsPage.tsx` implemented and verified green (pending user review).
- [x] `ingest-expiry-status` Edge Function updated with `Number.isInteger` + timestamp check and deployed `ACTIVE` v1 on `supply_sarthi`.
- [x] `CV_EXPIRING_SOON_DAYS=7` chosen as default (`CV-D25`).
- [x] OCR engine baseline selected: `rapidocr-onnxruntime==1.2.3` (`CV-D23`).
- [x] Demo 5 fruits selected: `banana`, `apple`, `tomato`, `mango`, `orange` (`CV-D24`).
- [x] Phone-to-laptop connectivity configured via single-origin Vite `/cv-api` proxy (`docs/MOBILE_TEST_GUIDE.md`, `CV-D26`).
- [ ] **User action needed before live scan:** Create your own dev user account + org + warehouse + location + 1–2 products in the app (`/signup` → onboarding) on `supply_sarthi` (since `seed.sql`'s weak password was skipped).
- [ ] **Staff-confirmed scans — manager approval vs direct RPC:** Should staff-confirmed scans continue going through `cv_events` (`pending_review`) + manager approval on `/inventory/detections`, or post directly via existing `receive_stock` / `adjust_stock` RPCs? *(Do not change without Taha and Parth's approval; keeping `pending_review` unchanged for now.)*
- [ ] **CV-6 (Scale display) & CV-8 (Loose goods):** Currently `ON HOLD` (not packaged items). Confirm whether to drop them (and delete `scale_reader.py` / `test_scale_reader.py`) or keep on hold.
- [ ] **CV-2R real device test:** Install `cloudflared` (or `mkcert`) for phone HTTPS live camera testing, then fill `docs/evidence/cv-2r-device-test.md` (laptop Chrome + 2nd browser, Android Chrome, iOS Safari if available).
- [ ] **CV-2R commit workflow:** `scripts/checkpoint.sh` and `docs/UPDATES.md` were removed in teammate commit `526c0ff` on `origin/main` — confirm how you want `cv-phase-2r` committed/pushed.
- [ ] **CV-9 (Real photos & evaluation):** Who collects real packaged-item barcode & label photos (kept **outside** this public git repo) for real-world accuracy evaluation?
- [ ] Is GS1 India DataKart access available? Is a vision-language-model API key available and allowed (`CV_VLM_FALLBACK_ENABLED=false` stays off otherwise)?
- [ ] Security-advisor hardening migration: `REVOKE EXECUTE ON FUNCTION public.derive_batch_org(), public.handle_new_user(), public.validate_location_hierarchy(), public.rls_auto_enable() FROM PUBLIC, anon;`.

### Answered in CV-0 (kept for history)
- [x] Do `scripts/checkpoint.sh` and `finish-phase.sh` accept a non-numeric phase id like `cv-1`? → **Checked 2026-12-16:** `checkpoint.sh` accepts `cv-1` textually (writes `Phase cv-1`) but uses `git add -A` and skips Python checks. `finish-phase.sh` hard-codes `phase-$N` / `phase-$N-done` (does **not** match `cv-phase-N`).
- [x] What does the Phase 6 handoff in `docs/PROGRESS.md` say, and did anything change in `docs/INTEGRATION_CONTRACTS.md` since 2026-12-16? → **Checked 2026-12-16:** `PROGRESS.md` has no Phase 6 handoff note (stops at Phase 5). Minor contract/code drift recorded in section 5 (`id`/`auto_approve` omitted from doc example, `contract_version` not validated in `validateCvPayload`, `ingest-expiry-status` has no `index_test.ts` or integer check).

### SHARED Proposals (applied in CV-1 vs remaining)
- [x] `AGENTS.md` §9 addendum (applied 2026-12-16).
- [x] Root `.env.example` CV variables (applied 2026-12-16).
- [x] `scripts/verify.sh` Python checks + `no-service-role-in-cv` (applied 2026-12-16).
- [x] `.github/workflows/ci.yml` Python 3.13 `cv-service` job (applied 2026-12-16).
- [x] `scripts/checkpoint.sh` scoped `-- <files>` mode & `scripts/finish-phase.sh` `cv-N` support (applied 2026-12-16).
- [x] `eslint.config.js` ignore `'cv_service/.venv'` (minimal fix applied 2026-12-16 so `verify.sh` lint passes; notify Parth).
- [ ] Optional hardening (noted during CV-0 recon, not yet applied): validate `contract_version === '1.0'` in `ingest-cv-event`, check `Number.isInteger(days_remaining)` and add `index_test.ts` for `ingest-expiry-status`, and add `location`/`batch`/`quantity` selectors in `DetectionsPage.tsx`.

## 12. Known risks

- OCR accuracy drops on glossy, curved or dim packs; seven-segment reading suffers from glare and flicker.
- Free barcode databases have limited Indian coverage; `products.barcode` can have duplicates.
- Fruit ripeness needs real labelled photos; public datasets alone may not transfer.
- Printed net weight is pack size, not stock quantity.
- The repo is public: no real photos, keys or personal data may be committed.
- Several people edit the same repo: SHARED changes need approval and small, separate commits.
