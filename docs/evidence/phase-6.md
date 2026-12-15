# Phase 6 Evidence — Integration & Final Hardening

## Summary
Phase 6 implements external integration contracts (`ingest-cv-event`, `ingest-expiry-status`), `integration_clients`, `cv_events` (human-in-the-loop review queue), `batch_expiry_status`, extended `alerts_feed`, `DetectionsPage`, `ProductDetailPage` expiry integration, route-level code splitting, Playwright E2E testing, and deployment/demo/integration documentation.

## Automated Verification (`VERIFY_REQUIRE_DB=1 VERIFY_E2E=1 bash scripts/verify.sh`)
- `typecheck`: PASS (`tsc -b --noEmit`)
- `lint`: PASS (`eslint .`)
- `unit-tests`: PASS (`14` test files, `38` tests passed)
- `build`: PASS (`dist/assets/ReportsPage-CmdGMUyl.js` 2.28 kB, `dist/assets/DetectionsPage-zsiupRsr.js` 4.34 kB, `dist/assets/LiveTrackingPage-B779Oc0Y.js` 8.05 kB, `dist/assets/index-DNwC2PgF.js` 1,400.27 kB / gzip 395.87 kB)
- `db-reset`: PASS (migrations `20261216000001` through `20261216000006` applied)
- `db-tests`: PASS (`Files=6, Tests=91`, `Result: PASS`, including `10` new Phase 6 assertions in `06_integrations.test.sql`)
- `rls-audit`: PASS
- `no-service-role-in-frontend`: PASS
- `no-committed-env`: PASS
- `e2e`: PASS (`1 passed (3.7s)` via Playwright Chromium)
- `npm audit --omit=dev`: PASS (`found 0 vulnerabilities`)

## §16.5 Failure Scenario Mapping
| Failure Scenario | Handling & Guard |
|---|---|
| Duplicate CV webhook delivery (`event_id` replay) | `UNIQUE (organization_id, event_id)` on `cv_events` + idempotent `ingest_cv_event_record` returns existing record without duplicating stock. |
| Low-confidence CV detection | `confidence < 0.70` flags `low_confidence_flag = true` and stays `pending_review` (`CV_AUTO_APPROVE = false`); never auto-mutates inventory. |
| Unknown SKU / warehouse / location in CV payload | Recorded as `status = 'invalid'` with validation reason and surfaced in `alerts_feed` for operator triage. |
| Unauthorized or revoked integration client token | SHA-256 token lookup against `integration_clients` with `revoked_at IS NULL`; rejected with HTTP 401 before DB write. |
| Insufficient stock when approving outbound CV event | `approve_cv_event` delegates to transactional `adjust_stock` (`FOR UPDATE` locked); insufficient stock aborts cleanly with SQL error without marking approved. |
| Concurrent or repeated approval of same CV event | `approve_cv_event` locks `cv_events` row `FOR UPDATE` and requires `status = 'pending_review'`; second approval is rejected. |
| Out-of-order expiry status webhook | `upsert_batch_expiry_status` updates `batch_expiry_status` atomically per `(organization_id, batch_id)`. |
