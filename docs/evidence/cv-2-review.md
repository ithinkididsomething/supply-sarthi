# CV-2 Hostile Review

**Date:** 2026-12-16  
**Scope:** `AGENTS.md` §2 amendment, `supabase/migrations/20261216000007_cv1_scans.sql`, `cv_service/**` CV-2 additions, `docs/plans/cv-2.md`, `docs/evidence/cv-2.md`.

| Check | Status | Notes |
|---|---|---|
| `AGENTS.md` §3.5 / zero `service_role` in `cv_service/` & `.env` | **PASS** | `no-service-role-in-cv` passed strictly; local `.env` and `cv_service/.env` use `sb_publishable_...` only and are gitignored. |
| `AGENTS.md` §3.7 / CV never touches stock directly | **PASS** | `POST /v1/analyze` only stores scan + image and returns suggestions; `POST /v1/scans/{id}/confirm` sends contract `1.0` event to `ingest-cv-event` (`pending_review`, `auto_approve: false`). |
| `CV-D4` / corrections logged with image | **PASS** | `user_corrections` stores `{suggested, confirmed}` diff on `public.cv_scans`, linked to private `storage_path` and `linked_cv_event_id`. |
| `CV-D5` / web lookup suggestion only | **PASS** | OpenFoodFacts client always sets `suggestion_only: true` and `confidence: 0.70` (`< 0.85`), never mutates `products`, and guards against path traversal. |
| `CV-D11` / single threshold `0.85` | **PASS** | `low_confidence_flag` triggers when barcode confidence `< 0.85` OR `product_match` != 1 (0 matches or duplicate barcodes). |
| `public.cv_scans` & `cv-scans` Storage RLS | **PASS** | Bucket is `public: false`, 10 MiB limit, JPEG/PNG/WebP only; folder-prefix UUID regex prevents cast errors; `SELECT`, `INSERT`, `UPDATE` policies scoped by org membership/role; `DELETE` revoked from `authenticated` on `cv_scans`. |
| Hosted DB safety | **PASS** | `seed.sql` (`DemoPass123!`) was NOT executed on the public hosted Supabase DB. `audit-rls.sql` returned 0 missing-RLS tables. |
| Trigger `SECURITY DEFINER` advisor warnings | **OPEN (minor hardening)** | Supabase advisor flagged `derive_batch_org`, `handle_new_user`, and `validate_location_hierarchy` (existing Phase 1–2 trigger functions) as callable by `anon` — logged in `CV_CONTEXT.md` §11 for a future hardening migration. |
| Public repo / synthetic fixtures | **PASS** | Only mathematically generated synthetic EAN-13 / blank PNGs exist in tests; zero real photos or personal data. |
| `src/**` untouched | **PASS** | Capture page UI (`src/features/capture/`) listed as `SHARED` proposal in `docs/plans/cv-2.md`. |

**VERDICT:** PASS (DB configured & verified, CV-2 barcode backend verified green with 58 pytest + 38 Vitest tests; `ingest-expiry-status` deploy deferred to CV-5, capture UI proposed for approval).
