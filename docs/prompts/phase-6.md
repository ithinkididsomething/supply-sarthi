# PHASE 6 — Integration & Final Hardening
Blueprint: §12, §13, §15, §16, §17 (Phase 6), §19, §20. Run via `/next-phase`.

## Objective
Connect the platform to the computer-vision and expiry subsystems (owned by Taha) through authenticated, validated, auditable contracts; harden everything; make it deployable and demoable.

## Computer-vision integration
- Tables: `integration_clients` (name, org, hashed key, scopes, revoked_at), `cv_events` (event_id unique per org, raw payload jsonb, normalized fields, confidence, status: received|pending_review|approved|rejected|invalid|duplicate, review fields, linked movement id).
- Edge Function `ingest-cv-event`: authenticate integration client; validate with zod against the contract in `docs/INTEGRATION_CONTRACTS.md` (event_id, event_type, product_id, batch_id?, quantity, direction, warehouse_id, location_id?, occurred_at, confidence); duplicate event_id → idempotent response with original outcome, never a second movement; unknown product/warehouse → `invalid` + flagged for attention; low confidence (threshold in config, default 0.85) → review queue with a visible flag. Config `CV_AUTO_APPROVE` exists but is hard-wired to false in this phase (blueprint §12.1 initial workflow: detection → pending → human approval → posted movement).
- RPCs: `approve_cv_event(event, overrides)` (reviewer may change quantity/location/batch; inbound → `receive_stock` with `operation_id = event_id`; outbound → requires the reviewer to attach a shipment item or record an adjustment with reason; never deduct stock without a human decision; log this in DECISIONS.md), `reject_cv_event(event, reason)`.
- UI: "Detections" review queue (filters, confidence badge, raw payload viewer, approve/edit/reject) under Inventory, with alerts and dashboard counters for pending reviews.

## Expiry integration
- Read-model table `batch_expiry_status` (batch_id, expiry_date, status enum ok|expiring_soon|expired, days_remaining, computed_at, source_version) populated ONLY via an authenticated endpoint/function `ingest-expiry-status` per the contract. The app never recalculates expiry logic.
- UI: product Expiry tab, batch badges, alerts feed entries ("expiring soon / expired" with product, location, affected quantity), dashboard widget. Stale `computed_at` is flagged.

## Mock clients (so everything is testable without Taha's systems)
`scripts/mock-cv-client.ts` and `scripts/mock-expiry-client.ts` post contract-valid and contract-invalid payloads, duplicates, bursts, low confidence. Contract examples + JSON Schema in `docs/INTEGRATION_CONTRACTS.md`, versioned (`contract_version`).

## Hardening
- Automated test (or documented manual test with evidence) for EVERY blueprint §16.5 failure scenario: concurrent dispatch of the same stock, duplicate CV events, unauthorized inventory modification, vehicle source disconnect, out-of-order GPS, shipment cancellation, failed stock transactions, wrong product/location identifiers, realtime interruption, network drop during a sensitive operation (client retry reuses `operation_id`, no double effect).
- Playwright E2E for the main journey: login → inventory → product → create shipment → assign vehicle → dispatch → tracking → deliver; plus the CV review journey. `npm run test:e2e`.
- `scripts/audit-rls.sql` final run; dependency audit (`npm audit`, review high/critical); secrets scan; CORS/headers review for Edge Functions; rate limits documented.
- Error handling taxonomy applied everywhere; offline/network-failure UX for mutations; realtime reconnect indicator.
- Frontend: route-level lazy loading, bundle analysis recorded; accessibility pass with axe on key pages (no critical violations); responsive check at tablet/mobile widths.
- Deployment prep: `vercel.json` (SPA rewrites), env var matrix, `docs/DEPLOYMENT.md` (manual steps a human must do: create hosted Supabase project, set secrets, run migrations, auth redirect URLs, Edge Function deploy, backups, monitoring), prod/dev credential separation checklist.
- Demo: realistic seed (`supabase/seed.sql` or `scripts/seed-demo.ts`), `docs/DEMO.md` script (what to click, what to say, simulated GPS clearly labeled).

## Acceptance criteria
- [ ] `VERIFY_REQUIRE_DB=1 VERIFY_E2E=1 bash scripts/verify.sh` GREEN.
- [ ] Evidence table mapping each §16.5 scenario → test/command → result.
- [ ] CV duplicate burst (e.g., 50 identical events) → exactly one event row outcome, zero duplicate movements.
- [ ] Mock expiry feed visible in product, alerts and dashboard.
- [ ] No critical npm audit findings unaddressed; axe: no critical violations.
- [ ] `docs/DEPLOYMENT.md`, `docs/DEMO.md`, `docs/INTEGRATION_CONTRACTS.md` complete.
- [ ] Then the orchestrator runs `/final-audit` and produces `docs/FINAL_REPORT.md`.

## Pitfalls
Letting CV events write stock directly; trusting `confidence` alone; client retries creating duplicate movements; expiry logic leaking into the app; E2E tests that pass because they mock the backend.
