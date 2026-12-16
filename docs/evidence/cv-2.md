# CV-2 Evidence — Barcode Scan End to End

**Date:** 2026-12-16  
**Branch:** `cv-phase-2` (local, not pushed per user instruction)  
**Hosted Dev Supabase:** `supply_sarthi` (`<dev-project-ref>`, `eu-west-1`, Postgres `17.12.0.002`)

## 1. Database & Edge Function Setup Verification

| Check | Result | Real Output / Detail |
|---|---|---|
| Migrations applied (`list_migrations`) | **PASS (7/7)** | `phase1_auth_rls`, `phase2_inventory`, `phase3_logistics`, `phase4_tracking`, `phase5_analytics`, `phase6_integrations`, `cv1_scans` |
| RLS on all `public` tables (`list_tables` + `audit-rls.sql`) | **PASS (24/24)** | All 24 tables have `rls_enabled: true`; `audit-rls.sql` returned `[]` (zero `MISSING_RLS` rows) |
| Private Storage bucket `cv-scans` | **PASS** | `public: false`, `file_size_limit: 10485760` (10 MiB), `allowed_mime_types: ["image/jpeg","image/png","image/webp"]` |
| Edge Function `ingest-cv-event` | **PASS (LIVE)** | Deployed `ACTIVE` v1 (`verify_jwt: false`); live `POST` with `{}` returned `status=401 body={"error":"Authentication required"}` |
| Edge Function `ingest-expiry-status` | **PENDING (deferred to CV-5)** | First deploy attempt hit a transient TCP timeout against `mcp.supabase.com`; not yet active on `supply_sarthi` |
| Security advisors (`get_advisors`) | **0 errors, warnings noted** | 4 trigger/built-in functions flagged `anon_security_definer_function_executable` (`derive_batch_org`, `handle_new_user`, `validate_location_hierarchy`, `rls_auto_enable`); follow-up hardening noted in `CV_CONTEXT.md` §11 |
| Seed data (`seed.sql`) | **INTENTIONALLY SKIPPED** | Contains weak known password `DemoPass123!`; not inserted on a publicly reachable hosted DB |
| Local `.env` & `cv_service/.env` | **PASS (gitignored)** | Created with public URL + `sb_publishable_...` key only (no `service_role`); `git status -s .env cv_service/.env` returned empty |

## 2. CV-2 Barcode Pipeline Verification (`scripts/verify.sh`)

```text
▶ typecheck            ✔ typecheck
▶ lint                 ✔ lint
▶ unit-tests           ✔ unit-tests  (Test Files 14 passed (14), Tests 38 passed (38) in 2.80s)
▶ build                ✔ build       (✓ built in 624ms)
▶ no-service-role-in-frontend  ✔
▶ no-committed-env             ✔
▶ cv-ruff-lint         ✔ All checks passed!
▶ cv-ruff-format       ✔ 20 files already formatted
▶ cv-pytest            ✔ 58 passed, 1 warning in 2.74s
▶ no-service-role-in-cv        ✔
-----
Skipped: db (docker/supabase CLI unavailable)
RESULT: GREEN
verify.sh exit=0
```

### New CV-2 Test Coverage (17 new tests, 58 total)
- `tests/test_barcode.py` (6 tests): clean synthetic EAN-13 (`8901234567890`), rotated 90°/180°/270° EAN-13, blank white PNG (`[]`), invalid MIME/empty/oversize upload validation, corrupt bytes.
- `tests/test_web_lookup.py` (2 tests): OpenFoodFacts hit returns `suggestion_only: true` + `confidence: 0.70`; miss, timeout, and path traversal return `None` safely.
- `tests/test_analyze_and_confirm.py` (9 tests): auth 401 guard, unimplemented `scan_type` rejection, single org match skips web lookup and uploads to private `cv-scans` bucket, duplicate barcode (2 org matches) flags `low_confidence_flag: true`, 0 org matches triggers web suggestion + `low_confidence_flag: true`, blank image flags low confidence, `confirm` logs `user_corrections` and sends contract `1.0` `pending_review` event (`auto_approve: false`), cross-org `confirm` rejected with `403 permission`.

### Hardware Observed
- Laptop GPU: **NVIDIA GeForce RTX 5050 Laptop GPU, 8151 MiB, driver 616.56** (reserved for CV-3 OCR / CV-7 fruit-ripeness models; CV-2 barcode decoding runs fast on CPU).

### Limitations & Notes
- `zxing-cpp` does not emit calibrated probabilities; `barcode` confidence values (`0.96`, `0.90`, `0.88`, `0.80`) are documented pass-based heuristics.
- Frontend capture page (`src/features/capture/`) is NOT yet built (SHARED path — proposed in `docs/plans/cv-2.md` for approval).
- No Git commit or push performed per user instruction ("we will not push to github right now").
