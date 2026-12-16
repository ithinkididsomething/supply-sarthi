# CV-1 Hostile Review

**Date:** 2026-12-16  
**Scope:** Approved `SHARED` files (`AGENTS.md`, `.env.example`, `.github/workflows/ci.yml`, `eslint.config.js`, `scripts/verify.sh`, `scripts/checkpoint.sh`, `scripts/finish-phase.sh`, `docs/DECISIONS.md`) and CV-owned files (`cv_service/**`, `docs/CV_CONTEXT.md`, `docs/plans/cv-1.md`, `docs/evidence/cv-1.md`).

| Check | Status | Notes |
|---|---|---|
| `AGENTS.md` §3.5 / no `service_role` in `cv_service/` | **PASS** | `no-service-role-in-cv` passes strictly on `cv_service/app` and `cv_service/tests` (zero hits, zero regex exemptions). `config.py` docstring reworded cleanly. |
| `AGENTS.md` §3.7 / CV never touches stock directly | **PASS** | `SupabaseClient.submit_cv_event` only calls `POST /functions/v1/ingest-cv-event`, checks `result.auto_approve` is `False`, and raises `external` error if ever unexpectedly `True`. |
| `AGENTS.md` §3.14 / safe error taxonomy | **PASS** | `CvServiceError` implements `validation`, `auth`, `permission`, `database`, `network`, `external`; upstream SQL text and raw Bearer tokens are never logged or returned. |
| `CV-D11` / single threshold `0.85` | **PASS** | `needs_review()` defaults to `0.85`, matching `Settings.cv_confidence_threshold` and `ingest-cv-event`. |
| `CV-D12` / least-privilege JWT forwarding | **PASS** | Interactive routes forward the caller's Bearer JWT + public anon key only; `x-integration-key` is mutually exclusive with `user_jwt`. |
| `products.barcode` non-unique handling | **PASS** | `lookup_products_by_barcode` always returns `list[ProductMatch]` and is tested with 2 duplicate-barcode products. |
| `ingest-expiry-status` strict int check | **PASS** | `ExpiryStatusPayload.days_remaining` uses `StrictInt` (rejects `bool`, `float`, `str`). |
| `eslint.config.js` surgical fix | **PASS (note for Parth)** | Added `'cv_service/.venv'` only (not `cv_service/`), fixing ESLint failing on pip's vendored JS inside `.venv`. Mentioned explicitly in handoff summary. |
| `checkpoint.sh` / `finish-phase.sh` backwards compatibility | **PASS** | Old 4-arg `checkpoint.sh` and numeric `finish-phase.sh <N>` behavior preserved verbatim. New scoped `-- <files>` mode rejects empty file list (exit `1`). |
| Public repo / secret hygiene | **PASS** | Only 2 `# secretscan:allow` markers on clearly fake unit-test tokens; `scripts/secret-scan.sh` verified clean before checkpoint. |
| DB migration / pgTAP honesty | **PASS** | No fake DB tests, no untested migration written while Docker/Supabase CLI are absent. Proposed `cv_scans` SQL remains in `docs/plans/cv-1.md`. |
| `supabase/**` and `src/**` untouched | **PASS** | Zero modifications to web app code or existing migrations. |

**VERDICT:** PASS (CV-1 service layer & approved SHARED tooling verified green; DB migration/pgTAP deferred per A5).
