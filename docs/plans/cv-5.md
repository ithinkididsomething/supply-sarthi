# CV-5 Plan — Expiry Status Engine & Edge Function Deployment

## Scope
- Compute `ok | expiring_soon | expired` and integer `days_remaining` per batch inside `cv_service/app/expiry.py` (app never recomputes expiry).
- Enforce `CV-D15`: real `batches.expiry_date` always wins over any fruit ripeness estimated expiry.
- Fix `ingest-expiry-status` drift noted in CV-0 (`Number.isInteger(body.days_remaining)` + valid `Date.parse(body.computed_at)`), add `index_test.ts`, and deploy `ingest-expiry-status` to hosted dev Supabase `supply_sarthi`.
- Expose `POST /v1/expiry/recompute` to recompute and push all org batches that have an `expiry_date`.

## Design Decisions
- Default `CV_EXPIRING_SOON_DAYS = 7` (configurable via env or request body).
- Batches without `expiry_date` are skipped honestly and counted in `skipped_no_expiry`.

## Acceptance Criteria
- `ingest-expiry-status` is `ACTIVE` on dedicated dev Supabase project `supply_sarthi` (`<dev-project-ref>`).
- Unit tests cover boundary days (`< 0`, `0`, `7`, `> 7`), `resolve_effective_expiry()` precedence, and contract payload formatting.
