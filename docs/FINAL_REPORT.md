# SUPPLY SARTHI — Final Audit & Delivery Report

**Repository:** https://github.com/ithinkididsomething/supply-sarthi (`PUBLIC`)  
**Releases:** `phase-0-done`, `phase-1-done`, `phase-2-done`, `phase-3-done`, `phase-4-done`, `phase-5-done`, `phase-6-done`  
**Audit Date:** 2026-12-16

---

## 1. Whole-System Verification Summary

| Check | Command / Scope | Result |
|---|---|---|
| TypeScript | `npm run typecheck` (`tsc -b --noEmit`) | PASS |
| ESLint (incl. `react/jsx-no-literals`) | `npm run lint` | PASS |
| Unit & Component Tests | `npm test` (Vitest: 14 files, 38 tests) | PASS |
| Production Build | `npm run build` (lazy chunks for `ReportsPage`, `DetectionsPage`, `LiveTrackingPage`) | PASS |
| Database Reset & Migrations | `supabase db reset` (migrations `20261216000001`–`000006`) | PASS |
| pgTAP Database & RLS Suite | `supabase test db` (6 files, 91 assertions) | PASS |
| RLS Audit | `scripts/audit-rls.sql` (every `public` table has RLS enabled + policies) | PASS |
| Frontend Secret Leak Check | `no-service-role-in-frontend`, `no-committed-env`, `secret-scan.sh` | PASS |
| E2E Browser Smoke | `npm run test:e2e` (Playwright Chromium: 1 passed) | PASS |
| Dependency Security Audit | `npm audit --omit=dev` | PASS (0 vulnerabilities) |
| Git History & Test Hygiene | `git log -p` secret scan, `src/` grep (`service_role`, `@ts-ignore`, `console.log`), `.skip`/`.only` scan | PASS (0 hits) |

---

## 2. MVP Feature Status (Phases 0–6)

| Area | Status | Key Deliverables & Evidence |
|---|---|---|
| **Foundation & Tooling (Phase 0)** | **DONE** | Vite + React 19 + TS 5.9 (`strict`, `noUncheckedIndexedAccess`), Tailwind CSS v4, TanStack Query, React Router, i18next (`en`/`hi`), CI workflow. [phase-0.md](evidence/phase-0.md) |
| **Auth, Multi-Tenant RLS & App Shell (Phase 1)** | **DONE** | `organizations`, `profiles`, `memberships`, `audit_logs`, non-recursive RLS helpers, last-admin protection, Auth flows, `UserManagementPage`, `OrganizationSettingsPage`, `DataTable`, `ConfirmDialog`. [phase-1.md](evidence/phase-1.md) |
| **Inventory, Warehouses & Stock Ledger (Phase 2)** | **DONE** | `warehouses`, cycle-free `locations`, `products`, `batches`, `stock_balances`, immutable `stock_movements`, `FOR UPDATE` + `operation_id`-idempotent RPCs (`receive_stock`, `transfer_stock`, `adjust_stock`, `reverse_movement`), concurrency race verification (`transfer_race.sh`). [phase-2.md](evidence/phase-2.md) |
| **Logistics & Dispatch (Phase 3)** | **DONE** | `vehicles`, `shipments`, `shipment_items`, `shipment_allocations`, `shipment_status_history`, transition state machine, 11 transactional RPCs, `VehiclesPage`, `ShipmentsPage`, `ShipmentDetailPage`, concurrency verification (`dispatch_race.sh`). [phase-3.md](evidence/phase-3.md) |
| **Maps & Live Tracking (Phase 4)** | **DONE** | `device_tokens`, `vehicle_current_locations`, `tracking_events`, `ingest_location_event()`, Edge Function `ingest-location`, `scripts/simulate-vehicle.ts`, Leaflet `BaseMap` / `MapLayers`, `LiveTrackingPage` with `SIMULATED` badge, freshness timer, history playback, Realtime + polling fallback. [phase-4.md](evidence/phase-4.md) |
| **Dashboard, Reports, Search & i18n (Phase 5)** | **DONE** | `pg_trgm` GIN indexes, SQL analytics/search RPCs (`dashboard_kpis`, `stock_by_warehouse`, `movement_trend`, `shipment_status_counts`, `low_stock`, `alerts_feed`, `global_search`), `DashboardPage`, `AlertsPage`, `ReportsPage` (CSV export), full `en`/`hi` parity, `EXPLAIN ANALYZE` benchmarks (`stock_movements_page` 5205.6 ms -> 41.6 ms on 50k rows). [phase-5.md](evidence/phase-5.md), [PERFORMANCE.md](PERFORMANCE.md) |
| **External Integrations & Hardening (Phase 6)** | **DONE** | `integration_clients`, `cv_events`, `batch_expiry_status`, `ingest_cv_event_record`, `approve_cv_event`, `reject_cv_event`, `upsert_batch_expiry_status`, Edge Functions `ingest-cv-event` & `ingest-expiry-status`, `DetectionsPage`, `ProductDetailPage` Expiry tab, `vercel.json`, Playwright E2E, deployment/demo/integration docs. [phase-6.md](evidence/phase-6.md) |

---

## 3. §16.5 Failure Scenario Coverage

| Failure Scenario | Verification |
|---|---|
| Cross-organization tenant data access | Automated (`01_auth_rls.test.sql`–`06_integrations.test.sql` pgTAP RLS tests) |
| Unauthorized viewer write / admin escalation | Automated (pgTAP + Phase 1 viewer JWT 403 proof) |
| Concurrent stock transfer / dispatch oversell race | Automated (`scripts/concurrency/transfer_race.sh`, `dispatch_race.sh`, `invariant_check.sql`) |
| Duplicate CV webhook delivery (`event_id` replay) | Automated (`06_integrations.test.sql` + `ingest-cv-event/index_test.ts`) |
| Low-confidence or invalid CV detection | Automated (`06_integrations.test.sql`; `CV_AUTO_APPROVE = false` enforced) |
| Insufficient stock on outbound CV approval | Automated (`approve_cv_event` -> `adjust_stock` transactional rollback) |
| Stale / out-of-order vehicle GPS updates | Automated (`04_tracking.test.sql` monotonic update + `freshness.test.ts`) |

**Identified Gap:** E2E Playwright coverage (`e2e/main.spec.ts`) currently verifies unauthenticated/app-shell boot and routing in headless Chromium against the preview server; full live-authenticated multi-page E2E journeys against a seeded Supabase instance are covered by Vitest + Testing Library + pgTAP + concurrency scripts rather than Playwright.

---

## 4. Security Posture

- **Row-Level Security:** Enabled on all `public` tables, verified via `scripts/audit-rls.sql`.
- **No Privileged Keys in Frontend:** Verified zero occurrences of `service_role` in `src/` and zero committed `.env` files.
- **SQL Injection & Search Path Hardening:** All `SECURITY DEFINER` and SQL/PLpgSQL functions pin `SET search_path = ''` and use explicit schema qualification.
- **Machine-to-Machine Auth:** Device telemetry (`device_tokens`) and external CV/expiry clients (`integration_clients`) authenticate with SHA-256 hashed bearer tokens that support revocation (`revoked_at`) and rate limiting (`ingest-location`: 30/min/vehicle).
- **Human-in-the-Loop Inventory Safety:** `CV_AUTO_APPROVE = false` ensures CV detections never mutate `stock_balances` without explicit operator/admin approval.

---

## 5. Known Issues & Non-Blocking Observations

1. **Main JS Bundle Size:** Vite reports `dist/assets/index-*.js` at `1,400.27 kB` (`395.87 kB` gzip) because Leaflet and Recharts remain in the shared/dashboard chunk, though `ReportsPage`, `DetectionsPage`, and `LiveTrackingPage` are route-split into lazy chunks.
2. **Prettier Formatting:** `npm run format:check` reports style differences across legacy markdown/source files; ESLint + TypeScript checks are clean.

---

## 6. Manual Steps Remaining

1. **Production Hosting & Supabase Linking:** Create/link production Supabase project, push migrations (`supabase db push`), and deploy Edge Functions (`ingest-location`, `ingest-cv-event`, `ingest-expiry-status`) per [DEPLOYMENT.md](DEPLOYMENT.md).
2. **Frontend Deployment (Vercel):** Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel and deploy with `vercel.json`.
3. **Integration Credentials (Taha's CV & Expiry Services):** Provision `integration_clients` tokens for production CV and expiry services and configure webhook endpoints per [INTEGRATION_CONTRACTS.md](INTEGRATION_CONTRACTS.md).

---

## 7. Demo Script Pointer

See [DEMO.md](DEMO.md) for the step-by-step live walkthrough (seeded orgs, inventory ledger, shipment dispatch, simulated vehicle tracking, CV detection approval, and Hindi/English switching).
