# SUPPLY SARTHI — Dev/Eval CV Tooling (`cv_service/`)

> **Important:** **The web app scanner does NOT need this service.** Per decisions `CV-D30`..`CV-D34` (prompt `CV-D19`..`CV-D23`), all barcode/2D scanning, decoding, check-digit validation, and GS1 parsing run **fully on the user's device** inside the browser Web Worker (`src/features/capture/scanner/`). Keep `cv_service/` stopped when running or demoing the app.

This folder is retained strictly as **dev and evaluation tooling** (fixture generation via `zxing-cpp`, reference-decoder benchmarking in `eval/barcode_bench.py`, and offline checks).

> **Safety rule:** Events always enter the existing `cv_events` queue as `pending_review`. Nothing here changes stock directly or uses a `service_role` key.

## Current status (CV-2R Amended — Dev Tooling Only)

- `eval/barcode_bench.py` — 12-symbology × 15-condition synthetic reference benchmark (`zxing-cpp 3.2.2`).
- `tests/fixtures_barcode.py` — pure synthetic 1D/2D barcode generator (`zxing-cpp` writer).
- `app/barcode.py` & `app/barcode_utils.py` — Python reference decoder/GS1 utils (not called at runtime).
- `app/packaging_ocr.py` — **DEFERRED** (`CV-3` / `CV-D34`).
- `app/scale_reader.py` — **ON HOLD** (`CV-6`).
- `app/fruit_ripeness.py` — **DELETED** (`CV-D27`).
- `app/web_lookup.py` — unused at runtime (proposed for removal).
- `scripts/evaluate_cv.py` — offline JSONL evaluation CLI.

## Permissions & RLS
- Interactive calls require `Authorization: Bearer <supabase-user-jwt>`.
- Only the public anon/publishable key is configured (`SUPABASE_ANON_KEY`); `service_role` is forbidden and verified absent by `scripts/verify.sh`.
- Stock never changes until a `admin` or `warehouse_manager` approves the event on `/inventory/detections`.

## Setup (local)

Python **3.13** is recommended for prebuilt wheels on upcoming CV packages (Python 3.11+ supported).

### Windows PowerShell

```powershell
cd cv_service
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env
```

### macOS / Linux / Git Bash

```bash
cd cv_service
python3.13 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
cp .env.example .env
```

## Run the service

```powershell
# From inside cv_service/ with .venv active
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Check health:

- `http://127.0.0.1:8000/health`
- Interactive API docs: `http://127.0.0.1:8000/docs`

## Run tests and linter

```powershell
# From inside cv_service/ with .venv active
ruff check .
pytest
```

## Environment variables

Copy `cv_service/.env.example` to `cv_service/.env` and root `.env.example` to `.env` (both `.env` files are gitignored — never commit real keys). Set `SUPABASE_URL` and `SUPABASE_ANON_KEY` to your local Docker Supabase or dedicated dev/test Supabase project.

For mobile testing (HTTP Wi-Fi fallback and HTTPS live-camera setup), see [`../docs/MOBILE_TEST_GUIDE.md`](../docs/MOBILE_TEST_GUIDE.md).

## Key CV-2R environment variables
- `CV_BARCODE_TIME_BUDGET_MS=1500` — server multi-pass decoder budget per image (100–10000 ms).
- `VITE_CV_SCANNER_DEBUG=false` (root `.env`) — set `true` or append `?cv_debug=1` to display live scanner resolution, FPS, engine, format, decode time, and stage.
