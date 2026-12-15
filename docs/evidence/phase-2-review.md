# Phase 2 Hostile Code Review

Reviewed Phase 2 against `AGENTS.md` §3–§4 and `docs/prompts/phase-2.md`.

## Checklist
1. **Stock authority & immutability**: Direct `INSERT`/`UPDATE`/`DELETE` on `stock_balances` and `stock_movements` revoked from `anon` and `authenticated`. `trg_stock_movements_immutable` blocks `UPDATE`/`DELETE` on `stock_movements` even for superuser.
2. **Constraints & concurrency**: `quantity_on_hand >= 0`, `quantity_reserved >= 0`, `quantity_reserved <= quantity_on_hand`, `expiry_date >= manufacturing_date`. `transfer_stock` and `reverse_movement` lock `(location_id, batch_id)` in deterministic `LEAST`/`GREATEST` order `FOR UPDATE`.
3. **Idempotency**: `UNIQUE (organization_id, operation_id)` on `stock_movements`; all 4 stock RPCs return the existing movement on replay without mutating balances. Client generates a UUID `operationId` per modal open.
4. **Role & org checks**: `receive_stock` / `transfer_stock` require `admin | warehouse_manager | inventory_staff`; `adjust_stock` / `reverse_movement` require `admin | warehouse_manager` + mandatory reason. `organization_id` is derived from location/product rows, never trusted from client input.
5. **RLS & indexes**: All 7 tables have RLS enabled (`rls-audit` clean) and indexes matching SKU, barcode, location_code, batch_number, and movement history queries.
6. **UI & i18n**: All Phase 2 pages use `DataTable`, centralized query keys, typed error mapping, and `en.json` / `hi.json` keys.

## Verdict
PASS — ready for Human Gate review.
