# Phase 3 Acceptance Evidence — Logistics & Dispatch

## 1. Quality Gate (`VERIFY_REQUIRE_DB=1 bash scripts/verify.sh`)
- `✔ typecheck`
- `✔ lint` (`react/jsx-no-literals` enforced across all Phase 3 pages)
- `✔ unit-tests` (10 test files including `logistics.test.ts`)
- `✔ build`
- `✔ db-reset` (`20261216000001_phase1_auth_rls.sql`, `20261216000002_phase2_inventory.sql`, `20261216000003_phase3_logistics.sql`)
- `✔ db-tests` (63 pgTAP assertions across `01_auth_rls.test.sql`, `02_inventory.test.sql`, `03_logistics.test.sql`)
- `✔ rls-audit` (zero `MISSING_RLS` tables)
- `✔ no-service-role-in-frontend`
- `✔ no-committed-env`
- `RESULT: GREEN`

## 2. Concurrency & Ledger Invariant (`scripts/concurrency/dispatch_race.sh`)
- Two competing shipments of 40 units against 50 available:
  - `Shipments reserved: 1 (expected 1)`
- Five parallel `dispatch_shipment` calls on the same assigned shipment:
  - `Successful dispatches: 1 (expected 1)`
- Re-checked `scripts/concurrency/invariant_check.sql`:
  - `✔ Phase 3 concurrency & ledger invariant PASSED` (`on_hand == SUM(signed movements)`).

## 3. Direct Status / Balance Write Protection
- `03_logistics.test.sql` verified `UPDATE public.shipments SET shipment_status = 'delivered'` as `authenticated` fails with `42501` (`permission_denied`).
- Direct writes to `shipments`, `shipment_items`, `shipment_allocations`, `shipment_status_history`, `stock_balances`, `stock_movements` are revoked from `anon` and `authenticated`.
