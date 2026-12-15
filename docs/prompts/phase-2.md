# PHASE 2 — Database & Inventory Foundation   (HUMAN GATE by default)
Blueprint: §5.2, §5.3, §6, §7.1, §7.2, §7.4, §15. Run via `/next-phase`.

## Objective
The core warehouse data model and trustworthy stock operations: products, batches, warehouses, locations, balances, movements, with receive/transfer/adjust done transactionally.

## Database
- Tables per blueprint §6.2 E–I: `warehouses`, `locations` (hierarchy via `parent_location_id`; type enum zone|aisle|rack|shelf|bin; trigger: parent must be in same warehouse and no cycles; unique (warehouse_id, location_code)), `products` (unique (organization_id, sku); add nullable `reorder_level`), `batches` (unique (product_id, batch_number); CHECK expiry >= manufacturing), `stock_balances` (CHECK on_hand>=0, reserved>=0, reserved<=on_hand; unique (location_id, batch_id)), `stock_movements` (types: receipt|putaway|transfer|dispatch|return|adjustment|damage|correction; per-type CHECKs, e.g. transfer needs source+destination; `operation_id` unique per organization for idempotency; immutable via trigger blocking UPDATE/DELETE).
- Add `organization_id` to tables lacking it where that keeps RLS simple and fast; log in DECISIONS.md.
- Minimal `expected_receipts` (id, org, warehouse, product, batch?, quantity, status expected|received|cancelled) so "incoming" is distinguishable from on-hand (§6.4). Log as a decision.
- RLS on all; REVOKE INSERT/UPDATE/DELETE on `stock_balances` and `stock_movements` from `authenticated`; only the functions below write them.
- Functions (`SECURITY DEFINER`, `search_path=''`, explicit role + org checks, single transaction, deterministic lock order, idempotent by `operation_id` returning the original result on replay): `receive_stock`, `transfer_stock`, `adjust_stock` (reason mandatory, manager/admin only), `reverse_movement` (creates an opposite movement referencing the original).
- Views/RPC: `inventory_overview` (on hand, reserved, available, incoming by product/warehouse/location), `location_occupancy`, `stock_movements_page` (filterable, paginated).
- Indexes by access pattern (SKU, barcode, location_code, batch_number, movements by product/created_at); justify each in DATABASE_SCHEMA.md.
- Update `docs/DATABASE_SCHEMA.md` completely (columns, relations, constraints, indexes, RLS).

## Frontend
Product list + create/edit/deactivate + detail page with tabs (General, Batches, Stock by warehouse/location, Movement history, Related shipments [empty state until Phase 3], Expiry [empty state until Phase 6]). Warehouse list/detail/edit (with latitude/longitude fields). Location tree + management + occupancy. Receive stock flow (product → batch → warehouse → location → quantity). Transfer flow. Adjustment flow with reason. Inventory overview. Stock Movements page with filters. All lists via `DataTable` with server pagination. Services in `src/services/*.service.ts`, query keys centralized. After a successful mutation, invalidate only affected keys.

## Required tests
- pgTAP: every CHECK/unique/FK; negative quantity impossible; transfer rollback on failure leaves balances AND movements unchanged; idempotent replay; immutability trigger; permission denial per role; cross-org denial; direct table writes by `authenticated` are denied.
- Concurrency: `scripts/concurrency/transfer_race.sh` runs N parallel `psql` transfers against the same stock; assert no negative balance, sum of quantities conserved, movement count = successful operations.
- Vitest: availability math, form validators, location code formatting.

## Acceptance criteria
- [ ] `VERIFY_REQUIRE_DB=1 bash scripts/verify.sh` GREEN.
- [ ] Concurrency script passes (evidence with output).
- [ ] Invariant query in evidence: for every (location, batch), `on_hand == SUM(signed movements)` after a randomized scripted run of 200 operations (`scripts/concurrency/invariant_check.sql`).
- [ ] Walk the UI journey with a test: create warehouse → locations → product → batch → receive → transfer → view movements and overview numbers match.
- [ ] RLS audit clean.

## Pitfalls
Updating balances without a movement; deadlocks from inconsistent lock order; trusting client-supplied organization_id (derive from the warehouse/product row); forgetting `operation_id` generation on the client (generate a UUID per submit, reuse on retry).
