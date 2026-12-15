# Phase 6 Plan — Integration & Final Hardening

Blueprint: §12, §13, §15, §16, §17 (Phase 6), §19, §20
Rules: `AGENTS.md` §3–§4

## Slices (in build order)

1. **Integration Schema & pgTAP (`20261216000006_phase6_integrations.sql`)**
   - Tables: `integration_clients` (`key_hash`, `scopes`, `revoked_at`), `cv_events` (`UNIQUE (organization_id, event_id)`, status `received | pending_review | approved | rejected | invalid | duplicate`, `confidence`, `raw_payload`, `linked_movement_id`), `batch_expiry_status` (`batch_id PK`, `expiry_date`, `status ok | expiring_soon | expired`, `days_remaining`, `computed_at`, `source_version`).
   - RPCs: `ingest_cv_event_record` (dedupes by `event_id`, validates product/warehouse, flags low confidence < 0.85, never touches stock directly), `approve_cv_event` (inbound -> `receive_stock` with `operation_id = event_id`; outbound -> `adjust_stock` with mandatory reason), `reject_cv_event`, `upsert_batch_expiry_status`, and extend `alerts_feed` with pending CV & expiry alerts.
   - `supabase/tests/06_integrations.test.sql` pgTAP suite.

2. **Edge Functions & Mock Clients**
   - `supabase/functions/ingest-cv-event/index.ts` + Deno tests (`CV_AUTO_APPROVE = false`, auth via `integration_clients` key hash or user JWT).
   - `supabase/functions/ingest-expiry-status/index.ts` + Deno tests.
   - `scripts/mock-cv-client.ts` (including 50-event duplicate burst test) and `scripts/mock-expiry-client.ts`.

3. **Frontend Detections Queue, Expiry UI, Hardening & E2E**
   - `src/features/inventory/DetectionsPage.tsx` (review queue, confidence badge, raw payload viewer, approve/edit/reject) + route-level lazy loading (`React.lazy` + `Suspense`) in `src/app/router.tsx`.
   - Populate `ProductDetailPage` Expiry tab with `batch_expiry_status` + stale `computed_at` flag.
   - `vercel.json`, `docs/INTEGRATION_CONTRACTS.md`, `docs/DEPLOYMENT.md`, `docs/DEMO.md`, Playwright E2E (`playwright.config.ts` + `e2e/main.spec.ts`), and final audit (`docs/FINAL_REPORT.md`).
