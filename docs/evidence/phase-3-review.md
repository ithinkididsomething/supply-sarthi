# Phase 3 Hostile Code Review

Reviewed Phase 3 against `AGENTS.md` §3–§4 and `docs/prompts/phase-3.md`.

## Checklist
1. **Table-driven transition engine**: `shipment_allowed_transitions` + `assert_shipment_transition(from, to)` enforces `Draft→Ready→Assigned→Dispatched→In Transit→(Delivery Failed→In Transit)→Delivered`, with `cancelled` only from `draft | ready | assigned`.
2. **No direct status or balance writes**: `INSERT`/`UPDATE`/`DELETE` revoked on `shipments`, `shipment_items`, `shipment_allocations`, `shipment_status_history` for `anon` and `authenticated`.
3. **Atomic dispatch & reservation**: `mark_shipment_ready` reserves `quantity_reserved` and records `shipment_allocations`; `cancel_shipment` releases unreleased allocations; `dispatch_shipment` deducts both `quantity_on_hand` and `quantity_reserved` in deterministic order and inserts `'dispatch'` `stock_movements`.
4. **Vehicle capacity & double-booking**: `assign_vehicle` locks vehicle `FOR UPDATE`, verifies `operational_status = 'available'`, checks no conflicting active shipment, and enforces `capacity` when non-null.
5. **UI & i18n**: `VehiclesPage`, `ShipmentsPage`, `ShipmentDetailPage`, and `ProductDetailPage` Related Shipments tab all use `DataTable`, i18n keys (`en.json` / `hi.json`), and role/transition-gated buttons.

## Verdict
PASS — ready for Human Gate review.
