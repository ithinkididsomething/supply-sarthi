# Phase 3 Plan — Logistics & Dispatch (HUMAN GATE)

Blueprint: §5, §6.2 (J–L), §7.3, §9, §10, §16.5
Rules: `AGENTS.md` §3–§4

## Slices (in build order)

1. **Database Migration (`20261216000003_phase3_logistics.sql`)**
   - Enums: `vehicle_operational_status`, `shipment_status`.
   - Tables: `vehicles`, `shipments`, `shipment_items`, `shipment_allocations`, `shipment_status_history`, `shipment_allowed_transitions`.
   - Transition engine `assert_shipment_transition(from, to)` backed by `shipment_allowed_transitions`.
   - Transactional `SECURITY DEFINER` RPCs: `create_shipment`, `add_shipment_item`, `remove_shipment_item`, `mark_shipment_ready`, `assign_vehicle`, `dispatch_shipment`, `mark_in_transit`, `mark_delivery_failed`, `retry_delivery`, `deliver_shipment`, `cancel_shipment`.
   - RLS on all 6 tables; `REVOKE INSERT, UPDATE, DELETE` on `shipments`, `shipment_items`, `shipment_allocations`, `shipment_status_history` from `authenticated` and `anon`.

2. **pgTAP & Concurrency Verification**
   - `supabase/tests/03_logistics.test.sql`: full transition matrix, Draft→Delivered rejected, cancel after dispatch rejected, dispatch failure rollback, reservations released on cancel, vehicle double-booking & capacity check, role/org denials, direct status UPDATE denied.
   - `scripts/concurrency/dispatch_race.sh`: two shipments competing for last N units + parallel dispatch of same shipment + `invariant_check.sql` ledger invariant re-check.

3. **Frontend Services, Validators & UI**
   - Update `database.types.ts`, `src/lib/validation/logistics.ts`, `src/services/vehicle.service.ts`, `src/services/shipment.service.ts`.
   - `VehiclesPage`, `ShipmentsPage`, `ShipmentCreatePage` (wizard with batch available qty), `ShipmentDetailPage` (lifecycle stepper, items, history, assign-vehicle dialog, dispatch confirmation dialog, cancel flow), and populate `ProductDetailPage` "Related shipments" tab.
   - Vitest tests for transition UI logic & wizard validation, plus docs & evidence.
