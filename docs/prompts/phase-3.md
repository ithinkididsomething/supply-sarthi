# PHASE 3 — Logistics & Dispatch   (HUMAN GATE by default)
Blueprint: §5 (shipment UI), §6.2 J–L, §7.3, §9, §10, §16.5. Run via `/next-phase`.

## Objective
Shipments with a strictly validated lifecycle, vehicle assignment, stock reservation, and an atomic dispatch that deducts stock and records movements.

## Database
- Tables: `vehicles` (unique (organization_id, vehicle_number); operational_status enum), `shipments` (status enum: draft|ready|assigned|dispatched|in_transit|delivery_failed|delivered|cancelled; unique shipment_number per org with a generated sequence), `shipment_items` (product, batch, quantity > 0; unique (shipment_id, batch_id, product_id)), `shipment_status_history` (from, to, by, at, note).
- Decision (log it): reservations are always enabled. Reserve increments `stock_balances.quantity_reserved` per location/batch chosen (store the allocation, e.g. `shipment_allocations`: shipment_item, location, batch, quantity).
- Transition engine: table or function `assert_shipment_transition(from, to)`; all status changes go through RPCs only (revoke direct UPDATE of status).
- RPCs (definer, role checks: logistics_staff/warehouse_manager/admin): `create_shipment`, `add_shipment_item`, `remove_shipment_item` (draft only), `mark_shipment_ready` (validates availability, reserves), `assign_vehicle` (vehicle operational; no conflicting active shipment; capacity check — log how capacity is interpreted), `dispatch_shipment` (ONE transaction: re-validate everything, deduct on_hand and reserved, insert `dispatch` movements, status→dispatched, actual_dispatch, history, audit), `mark_in_transit`, `mark_delivery_failed`, `retry_delivery`, `deliver_shipment`, `cancel_shipment` (releases reservations; only from eligible states).
- Audit log entries for assign/dispatch/cancel/deliver.
- Update DATABASE_SCHEMA.md and API_CONTRACTS.md.

## Frontend
Vehicles CRUD. Shipments list (filters: status, warehouse, date), create wizard (destination, items with batch selection showing available quantity), detail page with lifecycle stepper, items, history timeline, assigned vehicle. Assign-vehicle dialog showing only eligible vehicles. Dispatch confirmation dialog summarizing stock deduction. Cancel flow. Product detail "Related shipments" tab now populated. Buttons hidden/disabled by allowed transition AND role (server remains the authority; surface server errors clearly).

## Required tests
- pgTAP: FULL transition matrix (every from→to pair: allowed or rejected); cannot jump Draft→Delivered; cancel after dispatch rejected; dispatch failure rolls back everything (shipment status, balances, movements); reservations released on cancel; vehicle double-booking rejected; permission matrix per role; cross-org isolation.
- Concurrency: two shipments competing for the last N units → exactly one reserves/dispatches; parallel dispatch of the same shipment → exactly one succeeds.
- Invariant re-check from Phase 2 after dispatch scenarios.
- Vitest: transition UI logic, wizard validation.

## Acceptance criteria
- [ ] `VERIFY_REQUIRE_DB=1 bash scripts/verify.sh` GREEN.
- [ ] Concurrency scripts pass with output in evidence.
- [ ] End-to-end test: create shipment → add items → ready → assign vehicle → dispatch → in transit → deliver; balances and movement ledger verified by SQL at each step.
- [ ] Documented proof that no client role can UPDATE `shipments.status` or balances directly.
- [ ] RLS audit clean.

## Pitfalls
Releasing reservations twice; dispatch deducting reserved but not on_hand (or the reverse); allowing items edits after ready; status UPDATE policies left open.
