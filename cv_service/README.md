# SUPPLY SARTHI — CV Service (`cv_service/`)

This folder holds the Python + FastAPI computer-vision and expiry-status service for **SUPPLY SARTHI**.
It runs separately from the React web app so Python vision libraries stay isolated from Node/Vite.

> **Safety rule:** This service only produces confidence-scored suggestions. A human always confirms them, and events enter the existing `cv_events` queue as `pending_review`. It never changes stock directly and never uses a `service_role` key.

## Current status (CV-0 through CV-7)

FastAPI service connected to the React frontend (`/inventory/scan`) and Supabase Edge Functions:
- `GET /health` — service status, version, `confidence_threshold` (`0.85`), `expiring_soon_days` (`7`), `supported_scan_types`, `auto_approve: false`, `vlm_fallback_enabled: false`.
- `GET /v1/me` — verifies caller Supabase JWT and returns active org memberships under RLS.
- `POST /v1/analyze` — supports `barcode` (`zxing-cpp` + OpenFoodFacts suggestion only), `packaging` (`RapidOCR` + `RapidFuzz` cross-check), `scale` (multi-frame 7-segment LCD/LED consensus), and `fruit` (HSV baseline heuristic, always `is_estimate: true`).
- `POST /v1/scans/{scan_id}/confirm` — logs human corrections with the scan image and submits contract `1.0` `pending_review` events to `ingest-cv-event`.
- `GET /v1/scans` & `GET /v1/metrics/corrections` — org-scoped recent scans and honest correction stats.
- `POST /v1/expiry/recompute` — computes `ok | expiring_soon | expired` per batch and posts to `ingest-expiry-status`.
- Offline JSONL evaluation CLI: `python scripts/evaluate_cv.py`.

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

For mobile testing over the same Wi-Fi network, see [`../docs/MOBILE_TEST_GUIDE.md`](../docs/MOBILE_TEST_GUIDE.md).
