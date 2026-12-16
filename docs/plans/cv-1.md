# CV-1 Plan — Data Layer, Auth & Event Client

## Policy Record (Gravitas)
```json
{
  "planning": "compact",
  "context_depth": "dependency",
  "verification_depth": "impact",
  "delegation": "none",
  "reason_codes": ["shared-scripts-ci", "new-auth-http-client", "contract-1.0-integration", "no-local-docker"]
}
```

## Goal
Apply the Parth-approved CV-0 `SHARED` changes (`AGENTS.md` §9 addendum, `.env.example`, `scripts/verify.sh`, `.github/workflows/ci.yml`, `scripts/checkpoint.sh`, `scripts/finish-phase.sh`) and implement CV-1's Python service layer: Bearer JWT auth extraction, Blueprint §15.4 error taxonomy, strict contract `1.0` Pydantic models, RLS-respecting `SupabaseClient` (barcode lookup + `ingest-cv-event` + `ingest-expiry-status` + `GET /v1/me`), and `httpx.MockTransport` unit tests.

## Slices
1. **Approved `SHARED` tooling & docs:**
   - `AGENTS.md` (§9 addendum verbatim) — `SHARED` (approved)
   - `.env.example` (public CV vars) — `SHARED` (approved)
   - `scripts/verify.sh` (`cv_service/` `ruff check`, `ruff format --check`, `pytest`, `no-service-role-in-cv`) — `SHARED` (approved)
   - `.github/workflows/ci.yml` (`cv-service` Python 3.13 job) — `SHARED` (approved)
   - `scripts/checkpoint.sh` (optional `-- <file...>` scoped staging mode; backwards compatible) — `SHARED` (approved)
   - `scripts/finish-phase.sh` (`cv-N` → `cv-phase-N` / `cv-phase-N-done`; backwards compatible) — `SHARED` (approved)
   - `docs/DECISIONS.md` (append shared-impact decisions row) — `SHARED` (approved)
2. **CV-1 Service Layer (`cv_service/app/`, CV-owned):**
   - `config.py` (add `cv_request_timeout_seconds`, reword docstring so `no-service-role-in-cv` passes strictly)
   - `errors.py` (Blueprint §15.4 error taxonomy + safe FastAPI error response)
   - `auth.py` (`extract_bearer_token`, FastAPI dependency, zero token logging)
   - `contracts.py` (contract `1.0` `CvEventPayload`, `CvEventIngestResult`, `ExpiryStatusPayload`, `ProductMatch`, `needs_review()`)
   - `supabase_client.py` (`httpx.AsyncClient`, caller JWT forwarding, barcode lookup handling 0/1/many, idempotent `event_id` retry on transient network/502/503/504, defensive `auto_approve=False` check, optional `x-integration-key` for unattended devices)
   - `main.py` (register `CvServiceError` handler, add authenticated `GET /v1/me` endpoint, keep `GET /health` public)
3. **CV-1 Tests (`cv_service/tests/`, CV-owned):**
   - `test_auth.py`, `test_contracts.py`, `test_supabase_client.py`, plus existing `test_health.py`
4. **Verify:** `bash -n` on modified shell scripts, `bash scripts/verify.sh` (runs web app + CV checks + security hygiene; skips DB honestly because Docker/Supabase CLI are absent), `bash scripts/secret-scan.sh`.
5. **Document & Hand off:** Update `docs/CV_CONTEXT.md`, write `docs/evidence/cv-1.md` and `docs/evidence/cv-1-review.md`, set CV-1 to `AWAITING_REVIEW`, checkpoint CV-owned + approved SHARED files cleanly using scoped `scripts/checkpoint.sh`.

## Deferred `SHARED` Migration Proposal (NOT applied yet — awaiting Docker/Supabase CLI + explicit SQL sign-off)
Per user answer A5, DB/pgTAP work is deferred until Docker + Supabase CLI are available. Proposed schema for the next migration (`supabase/migrations/<timestamp>_cv1_scans.sql` + `supabase/tests/07_cv_scans.test.sql`):
- Table `public.cv_scans`: `id uuid PK`, `organization_id uuid NOT NULL FK organizations`, `uploaded_by uuid FK profiles`, `scan_type text CHECK (IN ('barcode','packaging','scale','fruit','loose_assisted'))`, `storage_path text`, `raw_fields jsonb`, `field_confidences jsonb`, `user_corrections jsonb`, `low_confidence_flag boolean`, `linked_cv_event_id uuid FK cv_events`, `created_at timestamptz`.
- Private Storage bucket `cv-scans` (no public read; path scoped `<organization_id>/<scan_id>/...`).
- RLS enabled on `cv_scans` (`is_org_member` SELECT; `admin | warehouse_manager | inventory_staff` INSERT/UPDATE own org) and Storage object policies scoped by org folder prefix.
- `public.products` remains unchanged initially per `CV-D14` (brand and net weight stay in `cv_scans`).

## Risks & Mitigations
- **Pre-existing dirty workspace:** 4 deleted `.agent/workflows/*.md` files and untracked `.gravitas/` must NOT be committed. Mitigated by scoped `-- <file...>` mode in `scripts/checkpoint.sh`.
- **No Docker/Supabase CLI on host:** Real pgTAP/migration checks cannot run here; `supabase/` is untouched and DB verification is explicitly deferred (never faked with mocks).
- **Duplicate `products.barcode`:** `lookup_products_by_barcode` always returns `list[ProductMatch]` (never assumes 0 or 1).
- **Secret leakage:** `CvServiceError` sanitizes upstream error bodies; auth header tokens are never logged or returned.
- **No `SKILL.md`:** Using `docs/CV_CONTEXT.md` + `docs/INTEGRATION_CONTRACTS.md` + `ingest-cv-event` as source of truth (logged as `CV-D19`).
