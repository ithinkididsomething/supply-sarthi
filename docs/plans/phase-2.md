# Phase 2 Plan — Database & Inventory Foundation (HUMAN GATE)

Blueprint: §5.2, §5.3, §6.2 (D–I), §6.4, §7.1, §7.2, §7.4, §15
Rules: `AGENTS.md` §3–§4

## Slices (in build order)

1. **Database Migrations (`20261216000002_phase2_inventory.sql`)**
   - Enums: `warehouse_status` (`active`, `inactive`), `location_type` (`zone`, `aisle`, `rack`, `shelf`, `bin`), `location_status` (`active`, `inactive`, `full`), `movement_type` (`receipt`, `putaway`, `transfer`, `dispatch`, `return`, `adjustment`, `damage`, `correction`), `expected_receipt_status` (`expected`, `received`, `cancelled`).
   - Tables: `warehouses`, `locations` (hierarchy with same-warehouse & cycle-prevention trigger, unique `(warehouse_id, location_code)`), `products` (unique `(organization_id, sku)`, nullable `reorder_level`), `batches` (unique `(product_id, batch_number)`, `CHECK (expiry_date IS NULL OR manufacturing_date IS NULL OR expiry_date >= manufacturing_date)`), `stock_balances` (`CHECK (quantity_on_hand >= 0 AND quantity_reserved >= 0 AND quantity_reserved <= quantity_on_hand)`, unique `(location_id, batch_id)`), `stock_movements` (per-type location CHECKs, unique `(organization_id, operation_id)` for idempotency, immutable via `BEFORE UPDATE OR DELETE` trigger), `expected_receipts`.
   - RLS on every table; `REVOKE INSERT, UPDATE, DELETE` on `stock_balances` and `stock_movements` from `authenticated` and `anon`.
   - Transactional `SECURITY DEFINER` RPCs (`set search_path = ''`, explicit org + role checks, deterministic `FOR UPDATE` lock ordering by `(location_id, batch_id)`, idempotent by `operation_id`): `receive_stock`, `transfer_stock`, `adjust_stock` (mandatory reason, manager/admin only), `reverse_movement`.
   - Views/RPCs: `inventory_overview`, `location_occupancy`, `stock_movements_page` (paginated + filterable).
   - Indexes for SKU, barcode, location_code, batch_number, movements by product/created_at.
   - Local seed data in `supabase/seed.sql` (warehouses, locations, products, batches, initial receipts).

2. **pgTAP & Concurrency Verification**
   - `supabase/tests/02_inventory.test.sql`: CHECK/unique/FK constraints, negative balance impossible, transfer failure rollback leaves balances and movements unchanged, idempotent replay by `operation_id`, immutability trigger on `stock_movements`, role/org denials, direct write denials.
   - `scripts/concurrency/transfer_race.sh` + `scripts/concurrency/invariant_check.sql`: parallel `psql` transfers + 200-op randomized run verifying `on_hand == SUM(signed movements)` for every `(location_id, batch_id)`.

3. **Frontend Services, Validators & Types**
   - Update `src/lib/supabase/database.types.ts` with Phase 2 tables, views, functions, enums.
   - `src/lib/validation/inventory.ts` (product, warehouse, location, batch, receive, transfer, adjust validators + location code formatter + availability math).
   - `src/services/inventory.service.ts` & `src/services/warehouse.service.ts` with centralized query keys (`inventoryKeys`, `warehouseKeys`) and scoped invalidation.

4. **Frontend Pages & UI Journey**
   - `ProductsPage` + `ProductDetailPage` (tabs: General, Batches, Stock by warehouse/location, Movement history, Related shipments [empty], Expiry [empty]).
   - `WarehousesPage` (list/create/edit with latitude/longitude) + `LocationsPage` (location tree + create/edit) + `LocationOccupancyPage`.
   - `InventoryOverviewPage` (server-paginated `DataTable` + Receive, Transfer, Adjust modals with client-generated UUID `operation_id` reused on retry).
   - `StockMovementsPage` (filtered, server-paginated `DataTable` + Reverse movement action for manager/admin).
   - All strings in `en.json` and `hi.json`.

5. **Vitest Unit/Integration Tests, Docs & Evidence**
   - Vitest: availability math, validators, location code formatting, full UI journey test (warehouse → locations → product → batch → receive → transfer → movements & overview).
   - Update `docs/DATABASE_SCHEMA.md`, `docs/API_CONTRACTS.md`, `docs/CHANGELOG.md`, `docs/evidence/phase-2.md`, `docs/evidence/phase-2-review.md`.

## Compliance Check (`AGENTS.md` §3–§4)
- Frontend never computes authoritative stock; all stock changes run in single Postgres transactions with `stock_movements` rows and `FOR UPDATE` locking.
- `stock_movements` immutable via trigger; `operation_id` guarantees idempotency.
- `adjust_stock` and `reverse_movement` restricted to `admin` and `warehouse_manager`.
- All UI text via i18n keys; `DataTable` reused across products, movements, inventory overview.
