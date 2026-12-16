# CV-5 Evidence — Expiry Status Engine & Edge Function Deployment

## Status: AWAITING_REVIEW

## Implemented
- `cv_service/app/expiry.py` (`compute_expiry_status`, `resolve_effective_expiry`, `to_contract_payload`).
- `cv_service/app/config.py`: added `cv_expiring_soon_days: int = 7`.
- `POST /v1/expiry/recompute` calls `list_org_batches`, computes status in Python, and posts to deployed `ingest-expiry-status` Edge Function.
- `supabase/functions/ingest-expiry-status/index.ts` updated with `!Number.isInteger(body.days_remaining)` and `Number.isNaN(Date.parse(body.computed_at))`; created `supabase/functions/ingest-expiry-status/index_test.ts`.
- Deployed `ingest-expiry-status` v1 (`ACTIVE`, `verify_jwt: true`) to dedicated dev Supabase project `supply_sarthi` (`<dev-project-ref>`).

## Verification Output (`scripts/verify.sh`, 2026-12-16)
- `cv-pytest`: `tests\test_expiry.py ......` (6/6 passed); total `78 passed, 1 warning in 3.35s`.
- `cv-ruff-lint`, `cv-ruff-format`, `typecheck`, `lint`, `vitest`, `build`: all GREEN.

## Honest Limitations / Notes
- `supabase/functions/ingest-expiry-status/index_test.ts` was not executed locally because Deno is not installed on this Windows host.
- Live authenticated recompute awaits creating a dev user + org + batch with expiry date on `supply_sarthi`.
