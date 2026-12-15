# Phase 4 Acceptance Evidence — Maps & Live Tracking

## 1. Quality Gate (`VERIFY_REQUIRE_DB=1 bash scripts/verify.sh`)
- `✔ typecheck`
- `✔ lint`
- `✔ unit-tests` (12 test files including `freshness.test.ts` and `LiveTrackingPage.test.tsx`)
- `✔ build`
- `✔ db-reset` (`20261216000001`–`20261216000004`)
- `✔ db-tests` (73 pgTAP assertions across `01_auth_rls`, `02_inventory`, `03_logistics`, `04_tracking`)
- `✔ rls-audit` (zero `MISSING_RLS` tables)
- `✔ no-service-role-in-frontend`
- `✔ no-committed-env`
- `RESULT: GREEN`

## 2. Duplicate, Out-of-Order & Cross-Org Tracking Proof (`04_tracking.test.sql`)
- Valid point `evt-1` applied to `vehicle_current_locations` and `tracking_events`.
- Duplicate `event_identifier = 'evt-1'` returned `status = 'duplicate'`, `applied = false`.
- Out-of-order point (`recorded_at` older than current) returned `status = 'out_of_order'`, `applied = false`, stored in `tracking_events` (2 rows) while `vehicle_current_locations.latitude` stayed at `22.7196`.
- Revoked `device_tokens` row rejected with `42501`.
- Org B admin cannot ingest or read Org A `vehicle_current_locations` or `tracking_events`.

## 3. Freshness & UI Verification
- `src/lib/tracking/freshness.test.ts` verified `live` (<=60s), `delayed` (<=5m), `stale` (<=30m), `offline` (>30m), out-of-order realtime reducer rejection, Nominatim geocoding, and OSRM fallback ETA.
- `src/features/tracking/LiveTrackingPage.test.tsx` verified vehicle marker coordinates and persistent `SIMULATED` badge.
- Simulator `scripts/simulate-vehicle.ts` posts 4 polyline points through `ingest_location_event` with `source='simulated'`.
