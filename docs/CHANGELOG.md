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
