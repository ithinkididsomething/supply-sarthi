# Changelog

## [Phase 0] - Foundation
- Initialized GitHub repository (`ithinkididsomething/supply-sarthi`), branch workflow, and `scripts/checkpoint.sh` update log.
- Scaffolded Vite + React 19 + TypeScript (`strict`, `noUncheckedIndexedAccess`) + Tailwind CSS v4 + TanStack Query + React Router + i18next (`en` full, `hi` stub).
- Created Blueprint §4.4 `src/` structure, semantic design tokens (`src/styles/tokens.css`), `StatusBadge`, `ErrorBoundary`, `AppLayout`, and `AuthLayout`.
- Configured ESLint (`react/jsx-no-literals`), Prettier, Vitest + Testing Library, GitHub Actions CI, and local Supabase setup.

## [Phase 1] - Authentication, RLS & Application Shell
- Added `organizations`, `profiles`, `memberships`, `audit_logs`, `handle_new_user()` trigger, non-recursive `SECURITY DEFINER` RLS helpers, and admin/org RPCs (`create_organization`, `update_organization`, `set_member_role`, `set_member_status`, `log_audit`) with last-admin protection.
- Added `scripts/audit-rls.sql` and `supabase/tests/01_auth_rls.test.sql` (18 pgTAP assertions).
- Built `AuthProvider`, `ProtectedRoute`, `RoleGuard`, Login/Signup/ResetPassword/Onboarding/Unauthorized pages, role-aware `AppLayout`, `UserManagementPage`, `OrganizationSettingsPage`, `DataTable`, `ConfirmDialog`, `StateViews`, `PageHeader`, `FormField`, `permissions.ts`, and `errors.ts`.

## [Phase 2] - Database & Inventory Foundation
- Added `warehouses`, `locations` (cycle-free hierarchy), `products`, `batches`, `stock_balances`, immutable `stock_movements`, `expected_receipts`, `inventory_overview`, `location_occupancy`, and `stock_movements_page`.
- Implemented transactional, `FOR UPDATE`-locked, `operation_id`-idempotent RPCs: `receive_stock`, `transfer_stock`, `adjust_stock`, `reverse_movement`.
- Built `ProductsPage`, `ProductDetailPage`, `WarehousesPage`, `LocationsPage`, `LocationOccupancyPage`, `StockOverviewPage`, and `StockMovementsPage`.
- Added 23 pgTAP assertions (`02_inventory.test.sql`), `scripts/concurrency/transfer_race.sh`, `scripts/concurrency/invariant_check.sql`, and Vitest inventory tests.

## [Phase 3] - Logistics & Dispatch
- Added `vehicles`, `shipments`, `shipment_items`, `shipment_allocations`, `shipment_status_history`, `shipment_allowed_transitions`, `assert_shipment_transition()`, and 11 transactional logistics RPCs.
- Built `VehiclesPage`, `ShipmentsPage`, `ShipmentDetailPage` (lifecycle stepper, items, history, eligible-vehicle assignment, dispatch confirmation, cancel flow), and populated `ProductDetailPage` "Related shipments" tab.
- Added 22 pgTAP assertions (`03_logistics.test.sql`), `scripts/concurrency/dispatch_race.sh` (competing reservation + parallel dispatch + ledger invariant), and Vitest logistics validation tests.

## [Phase 4] - Maps & Live Tracking
- Added `device_tokens`, `vehicle_current_locations`, `tracking_events`, `ingest_location_event()`, `purge_tracking_events()`, and RLS-enforced Realtime publication for `vehicle_current_locations` and `shipments`.
- Built Edge Function `ingest-location` with Deno tests and `scripts/simulate-vehicle.ts`.
- Built Leaflet map wrappers (`BaseMap`, `WarehouseMarker`, `VehicleMarker`, `DestinationMarker`, `RoutePolyline`), `freshness.ts`, `geocoding.ts`, `routing.ts`, and `LiveTrackingPage` with `SIMULATED` badge, freshness timer, history playback, and Realtime + polling fallback.

## [Phase 5] - Dashboard, Reports, Search & Localization
- Added `pg_trgm` GIN indexes and SQL analytics/search RPCs (`dashboard_kpis`, `stock_by_warehouse`, `movement_trend`, `shipment_status_counts`, `low_stock`, `alerts_feed`, `global_search`).
- Built `DashboardPage` (KPI cards, Recharts charts, low stock, fleet mini-map), `AlertsPage`, `ReportsPage` (with capped CSV export), locale formatters, and full English/Hindi (`en`/`hi`) parity with persisted language preference.
- Added 8 pgTAP assertions (`05_analytics.test.sql`), `i18n.test.ts`, and `scripts/seed-large.sql` (`EXPLAIN ANALYZE` benchmarks in `docs/PERFORMANCE.md`).

## [Phase 6] - Integration & Final Hardening
- Added `integration_clients`, `cv_events`, `batch_expiry_status`, transactional review RPCs (`ingest_cv_event_record`, `approve_cv_event`, `reject_cv_event`, `upsert_batch_expiry_status`), and extended `alerts_feed` with critical expiry and pending CV alerts.
- Added Edge Functions `ingest-cv-event` (with Deno tests) and `ingest-expiry-status`, plus simulator scripts (`scripts/mock-cv-client.ts`, `scripts/mock-expiry-client.ts`).
- Built `DetectionsPage` (`/inventory/detections`), integrated `batch_expiry_status` into `ProductDetailPage`, lazy-loaded heavy routes (`DetectionsPage`, `ReportsPage`, `LiveTrackingPage`), and added `vercel.json`, `docs/INTEGRATION_CONTRACTS.md`, `docs/DEPLOYMENT.md`, and `docs/DEMO.md`.
- Added 10 pgTAP assertions (`06_integrations.test.sql`), Vitest detection tests (`DetectionsPage.test.tsx`), and Playwright E2E suite (`e2e/main.spec.ts`).

## [Reliability & Cross-Device Sync] - Auth Context, Realtime & Scan Handoff
- **Phase 1 (Auth Context & Onboarding Guard):** Added `get_my_context()` RPC and idempotent `create_organization()` guard (`20261216000009_phase1_auth_context_and_org_guard.sql`), explicit `contextStatus` (`'loading' | 'ready' | 'error'`), per-user `localStorage` SWR cache, retry/backoff (including ~5s missing-profile retry), silent background refreshes on `TOKEN_REFRESHED`/`USER_UPDATED`/`INITIAL_SESSION`, `FullPageErrorState`, and `MembershipNoticeState` for pending/disabled memberships.
- **Phase 2 (Multi-Device Realtime Sync):** Added 10 operational tables to `supabase_realtime` with `REPLICA IDENTITY FULL` (`20261216000010_phase2_realtime_sync.sql`), centralized `useOrgRealtimeSync(orgId)` with 300ms debounced invalidations and reconnect recovery, header connection status pill (`Live` / `Reconnecting` / `Offline`), updated TanStack Query defaults (`staleTime: 15s`, `refetchOnWindowFocus: true`, `refetchOnReconnect: true`, skip 4xx retries), and fixed `operation_id` reuse on retries in `EntityDrawers` and `StockMovementsPage`.
- **Phase 3 (Cross-Device Scan Handoff):** Added `public.scan_handoffs` and atomic RPCs (`20261216000011_phase3_scan_handoffs.sql`), Realtime Presence device discovery (`devices:<orgId>:<profileId>`), accessible focus-trapped `HandoffChooserSheet` and `IncomingHandoffPrompt`, `"Desktop"` 15s fallback, `"Both"` debounced draft mirroring with optimistic version checks, claim → idempotent write → complete winner-first submission (`handoff.id` as deterministic `scanId`/`eventId`), 3s scan deduplication, full `en`/`hi` strings, unit tests, pgTAP tests, and two-context Playwright E2E (`e2e/handoff.spec.ts`).

## [AI Assistant] - Google Gemini Inventory Q&A & Reorder Insights
- Added read-only Deno Edge Function `supabase/functions/ai-assistant` (`npm:@google/genai@3.11.1`, `GEMINI_MODEL` env var defaulting to `gemini-3.5-flash-lite`, `GEMINI_API_KEY` server secret only) authenticating callers via JWT + `get_my_context()` (`admin | warehouse_manager | inventory_staff`), enforcing caller RLS, allow-listed read-only tools (`get_low_stock`, `get_expiring_batches`, `get_location_utilization`, `get_shipment_status`, `get_recent_movements`), 800-char prompt validation, per-user rate limit (`15/min`), and `25s` timeout, plus `index_test.ts` Deno tests.
- Added `src/services/ai.service.ts` (including demo fallback), `src/features/ai/useAiAssistant.ts` (TanStack Query), `src/features/ai/AiAssistantPage.tsx` (`/assistant` route gated by `ai:read`, theme tokens across Light/Dark/Horizon, and explicit advisory banner), `'ai:read'` permission in `permissions.ts`, English/Hindi i18n keys, and Vitest suite (`AiAssistantPage.test.tsx`).
