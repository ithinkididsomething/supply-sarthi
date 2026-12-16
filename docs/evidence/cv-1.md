# CV-1 Evidence — Data Layer, Auth & Event Client

**Date:** 2026-12-16  
**Branch:** `cv-phase-1`  
**Status:** `AWAITING_REVIEW` (DB migration + pgTAP deferred per user answer A5 until Docker & Supabase CLI are available)

## 1. CV-1 Deliverables & Verification Matrix

| # | Item | Result | Evidence |
|---|---|---|---|
| 1 | Apply approved CV-0 `SHARED` changes (`AGENTS.md` §9 addendum, `.env.example`, `scripts/verify.sh`, `.github/workflows/ci.yml`, `scripts/checkpoint.sh`, `scripts/finish-phase.sh`, `docs/DECISIONS.md`, plus `eslint.config.js` ignoring `cv_service/.venv`) | **PASS** | `bash -n` exit `0`; `scripts/verify.sh` `RESULT: GREEN` (exit `0`). |
| 2 | Bearer JWT extraction + `/v1/me` route (`app/auth.py`, `app/main.py`) | **PASS** | `test_auth.py`: 11 tests passed (valid/case-insensitive Bearer, 8 invalid headers -> 401, `/v1/me` returns identity/memberships without leaking token). |
| 3 | Error taxonomy (`app/errors.py`) + safe JSON handler | **PASS** | `test_supabase_client.py` confirms 400/401/403/500 map to `validation`/`auth`/`permission`/`external` without leaking upstream SQL text; transport error -> `network`. |
| 4 | Contract `1.0` Pydantic models (`app/contracts.py`) | **PASS** | `test_contracts.py`: 12 tests passed (version `"1.0"`, metadata nested under `cv_metadata`, rejects bad quantity/NaN/inf/confidence/direction, strict int `days_remaining`, `needs_review` at `0.85`). |
| 5 | RLS-respecting `SupabaseClient` (`app/supabase_client.py`) | **PASS (unit/mocked HTTP)** | `test_supabase_client.py`: 12 tests passed (`httpx.MockTransport` verifies JWT forwarding, duplicate-barcode multi-match list, `ingest-cv-event` dedupe, `x-integration-key` mutual exclusion, defensive `auto_approve=true` rejection, idempotent 503 retry preserving `event_id`, `ingest-expiry-status`). |
| 6 | Scoped `checkpoint.sh` safety check | **PASS** | Empty `--` rejected with exit `1`; `checkpoint.sh` used with explicit `-- <file...>` list so unrelated deleted `.agent/workflows/*.md` and `.gravitas/` stay untouched. |
| 7 | `cv_scans` + private Storage migration & pgTAP tests | **DEFERRED (approved A5)** | Docker and Supabase CLI are unavailable on this host. Proposed SQL schema is documented in `docs/plans/cv-1.md` (marked `SHARED`). No fake DB test was added. |

## 2. Real Command Outputs

### `bash -n` Syntax Checks & Scoped `checkpoint.sh` Validation
```text
$ bash -n scripts/verify.sh scripts/checkpoint.sh scripts/finish-phase.sh
bash -n exit=0

$ bash scripts/checkpoint.sh cv-1 "test: noop" "msg" "sum" --
✘ No files specified after '--'
empty -- exit=1 (expect 1)
```

### Full `scripts/verify.sh` Run (after adding `'cv_service/.venv'` to `eslint.config.js`)
First run failed solely on `lint` because ESLint scanned `cv_service/.venv/Lib/site-packages/pip/_vendor/urllib3/contrib/emscripten/emscripten_fetch_worker.js` (6 `no-undef` errors). After adding `'cv_service/.venv'` to `eslint.config.js`, `verify.sh` exited `0`:

```text
▶ typecheck
  ✔ typecheck
▶ lint
  ✔ lint
▶ unit-tests
  ✔ unit-tests
▶ build
  ✔ build
▶ no-service-role-in-frontend
  ✔ no-service-role-in-frontend
▶ no-committed-env
  ✔ no-committed-env
▶ cv-ruff-lint
  ✔ cv-ruff-lint
▶ cv-ruff-format
  ✔ cv-ruff-format
▶ cv-pytest
  ✔ cv-pytest
▶ no-service-role-in-cv
  ✔ no-service-role-in-cv
-----
Skipped: db (docker/supabase CLI unavailable)
RESULT: GREEN
verify.sh exit=0
```

Details from `docs/.verify.log`:
- Vitest: `Test Files  14 passed (14)`, `Tests  38 passed (38)` in `2.63s`
- Vite build: `✓ built in 615ms`
- Ruff lint: `All checks passed!`
- Ruff format: `14 files already formatted`
- Pytest: `41 passed, 1 warning in 0.43s` (Starlette 1.10 deprecation warning: `httpx` vs `httpx2` in `TestClient`)
- `no-service-role-in-cv`: passed with zero hits in `cv_service/app` and `cv_service/tests`

## 3. Environment Limitations (Honest Report)
- `docker` and `supabase` CLI are not available on this host, so `supabase db reset` and `supabase test db` (pgTAP) were skipped by `verify.sh`.
- Live end-to-end calls against a running local Supabase instance are NOT yet executed; all CV-1 HTTP tests use `httpx.MockTransport` as approved in user answer A5.
