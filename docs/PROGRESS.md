# PROGRESS — machine-read state. Keep this format exactly.

## Config
- HUMAN_GATES: [2, 3]        # agent must stop for human review after these phases
- MAX_FIX_ATTEMPTS: 5        # per distinct failure before BLOCKED
- DB_MODE: local-supabase-docker
- REPO_NAME: supply-sarthi
- REPO_VISIBILITY: public
- VERIFY_REQUIRE_DB_FROM_PHASE: 1

## Phases
| Phase | Name                              | Status | Completed |
|-------|-----------------------------------|--------|-----------|
| 0     | Foundation                        | DONE   | 2026-12-16 |
| 1     | Auth, RLS & App Shell             | DONE   | 2026-12-16 |
| 2     | Database & Inventory              | DONE   | 2026-12-16 |
| 3     | Logistics & Dispatch              | DONE   | 2026-12-16 |
| 4     | Maps & Live Tracking              | DONE   | 2026-12-16 |
| 5     | Dashboard, Reports & Localization | DONE   | 2026-12-16 |
| 6     | Integration & Hardening           | IN_PROGRESS |           |

Status values: TODO | IN_PROGRESS | DONE | BLOCKED | AWAITING_REVIEW
(A human sets AWAITING_REVIEW → DONE to release a gate.)

## Handoff notes (append newest at bottom)

### Phase 0 — Foundation (2026-12-16)
- **Exists**: Public GitHub repo `ithinkididsomething/supply-sarthi` (`main` + `phase-0-done` release), Vite + React 19 + TS 5.9 (`strict`, `noUncheckedIndexedAccess`), Tailwind v4 + CSS design tokens, TanStack Query, React Router, i18next (`en`/`hi`), `AppLayout` (Blueprint §4.1 sidebar + responsive mobile drawer + top bar) & `AuthLayout`, `StatusBadge`, `ErrorBoundary`, ESLint (`react/jsx-no-literals`) + Prettier, Vitest + Testing Library (4/4 passing), local Supabase (`supabase/config.jsonc`, empty `migrations/`, `seed.sql`, `tests/`), `.github/workflows/ci.yml`, and all Blueprint §21 docs.
- **Deviations**: Pinned TS 5.9.3 and ESLint 9.39.5 (for `typescript-eslint` and `eslint-plugin-react` peer compatibility); Supabase CLI 3.6.0 uses `supabase/config.jsonc`.
- **Known debt**: None.
- **Pitfalls for Phase 1**: Always put `C:\Program Files\Docker\Docker\resources\bin` and `%LOCALAPPDATA%\Programs\supabase` on `PATH` when running `verify.sh` or `supabase` commands in subshells. Never put `service_role` in frontend code.
- **Run commands**: `npm run db:start` -> copy `.env.example` to `.env` with local anon key -> `npm run dev`. Verify: `bash scripts/verify.sh`.

### Phase 1 — Auth, RLS & App Shell (2026-12-16)
- **Exists**: `20261216000001_phase1_auth_rls.sql` (`organizations`, `profiles`, `memberships`, `audit_logs`, `handle_new_user()` trigger, non-recursive `SECURITY DEFINER` helpers, `create_organization`, `update_organization`, `set_member_role`, `set_member_status`, `log_audit` with last-admin protection), `scripts/audit-rls.sql`, `supabase/tests/01_auth_rls.test.sql` (18 pgTAP assertions), `supabase/seed.sql` (2 orgs, 6 local demo users), `AuthProvider`, `ProtectedRoute`, `RoleGuard`, Login/Signup/ResetPassword/Onboarding/Unauthorized pages, role-aware `AppLayout`, `UserManagementPage`, `OrganizationSettingsPage`, `DataTable`, `ConfirmDialog`, `StateViews`, `PageHeader`, `FormField`, `permissions.ts`, `errors.ts`.
- **Deviations**: `src/lib/supabase/client.ts` uses a placeholder fallback anon key when `VITE_SUPABASE_ANON_KEY` is unset so unit tests can import modules without a `.env` file.
- **Known debt**: None.
- **Pitfalls for Phase 2**: Docker Desktop on this host may exit between sessions; ensure Docker Desktop + `supabase start` are running before `VERIFY_REQUIRE_DB=1 bash scripts/verify.sh`. Keep all stock mutations inside single transactions + `stock_movements` rows with deterministic `FOR UPDATE` locking and `operation_id` idempotency.
- **Run commands**: `npm run db:start` -> `npm run dev`. Verify: `VERIFY_REQUIRE_DB=1 bash scripts/verify.sh`.

### Phase 2 — Database & Inventory Foundation (2026-12-16, AWAITING_REVIEW)
- **Exists**: `20261216000002_phase2_inventory.sql` (`warehouses`, cycle-free `locations`, `products`, `batches`, `stock_balances`, immutable `stock_movements`, `expected_receipts`, `inventory_overview`, `location_occupancy`, `stock_movements_page`, and transactional `FOR UPDATE` + `operation_id`-idempotent RPCs `receive_stock`, `transfer_stock`, `adjust_stock`, `reverse_movement`), 23 pgTAP assertions (`02_inventory.test.sql`), concurrency & 200-op ledger invariant (`scripts/concurrency/transfer_race.sh`, `invariant_check.sql`), `ProductsPage`, `ProductDetailPage`, `WarehousesPage`, `LocationsPage`, `LocationOccupancyPage`, `StockOverviewPage`, `StockMovementsPage`, and Vitest journey/validation tests.
- **Deviations**: Denormalized `organization_id` onto `locations`, `batches`, and `stock_balances` (enforced by triggers/FKs) for single-table RLS; added `expected_receipts` per §6.4.
- **Known debt**: None.
- **Pitfalls for Phase 3**: Shipment dispatch (`Phase 3`) must reserve/deduct `stock_balances` using `FOR UPDATE` in the same deterministic lock order (`LEAST`/`GREATEST` or ordered `(location_id, batch_id)`) and write `stock_movements` (`movement_type = 'dispatch'`).
- **Run commands**: `npm run db:start` -> `npm run dev`. Verify: `VERIFY_REQUIRE_DB=1 bash scripts/verify.sh` and `bash scripts/concurrency/transfer_race.sh`.

### Phase 3 — Logistics & Dispatch (2026-12-16, AWAITING_REVIEW)
- **Exists**: `20261216000003_phase3_logistics.sql` (`vehicles`, `shipments`, `shipment_items`, `shipment_allocations`, `shipment_status_history`, `shipment_allowed_transitions`, `assert_shipment_transition()`, and 11 transactional RPCs), 22 pgTAP assertions (`03_logistics.test.sql`), `scripts/concurrency/dispatch_race.sh` (competing reservation + parallel dispatch + ledger invariant), `VehiclesPage`, `ShipmentsPage`, `ShipmentDetailPage`, `ProductDetailPage` Related Shipments tab, and `logistics.test.ts`.
- **Deviations**: `shipment_allocations` reserves exact `(location_id, batch_id, quantity)` slices on `mark_shipment_ready`; `vehicles.capacity` is checked against `SUM(shipment_items.quantity)`.
- **Known debt**: None.
- **Pitfalls for Phase 4**: Keep `vehicle_current_locations` and `tracking_events` (history) as separate tables; reject duplicate (`event_identifier`) and out-of-order (`recorded_at < latest`) events from overwriting current location; always label simulated GPS with `source = 'simulated'` and a visible UI badge.
- **Run commands**: `npm run db:start` -> `npm run dev`. Verify: `VERIFY_REQUIRE_DB=1 bash scripts/verify.sh` and `bash scripts/concurrency/dispatch_race.sh`.

### Phase 4 — Maps & Live Tracking (2026-12-16)
- **Exists**: `20261216000004_phase4_tracking.sql` (`device_tokens`, `vehicle_current_locations`, `tracking_events`, `ingest_location_event()`, `purge_tracking_events()`, `supabase_realtime` publication), 10 pgTAP assertions (`04_tracking.test.sql`), Edge Function `ingest-location` + Deno tests, `scripts/simulate-vehicle.ts`, Leaflet wrappers (`BaseMap`, `MapLayers`), `freshness.ts`, `geocoding.ts`, `routing.ts`, `LiveTrackingPage`, and Vitest suites.
- **Deviations**: None.
- **Known debt**: None.
- **Pitfalls for Phase 5**: All dashboard KPIs and report aggregates must come from SQL views/RPCs (`AGENTS.md` §3.12), never from downloading raw tables to the browser.
- **Run commands**: `npm run db:start` -> `npm run dev`. Verify: `VERIFY_REQUIRE_DB=1 bash scripts/verify.sh`.

### Phase 5 — Dashboard, Reports, Search & Localization (2026-12-16)
- **Exists**: `20261216000005_phase5_analytics.sql` (`pg_trgm` GIN indexes, `dashboard_kpis`, `stock_by_warehouse`, `movement_trend`, `shipment_status_counts`, `low_stock`, `alerts_feed`, `global_search`, optimized `stock_movements_page`), 8 pgTAP assertions (`05_analytics.test.sql`), `scripts/seed-large.sql` + `docs/PERFORMANCE.md` (all benchmarked queries < 240 ms on 50k movements), `DashboardPage`, `AlertsPage`, `ReportsPage`, `formatters.ts`, persisted `en`/`hi` i18n with 100% key parity (`i18n.test.ts`).
- **Deviations**: None.
- **Known debt**: None.
- **Pitfalls for Phase 6**: CV events NEVER touch `stock_balances` directly (`AGENTS.md` §3.7): validate → dedupe by `event_id` → `pending_review` → human approval via `approve_cv_event` RPC → `receive_stock`/`adjust_stock` movement.
- **Run commands**: `npm run db:start` -> `npm run dev`. Verify: `VERIFY_REQUIRE_DB=1 bash scripts/verify.sh`.
