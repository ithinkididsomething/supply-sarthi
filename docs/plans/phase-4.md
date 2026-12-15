# Phase 4 Plan — Maps & Live Tracking

Blueprint: §3.3, §8, §13, §16.5, §18.3
Rules: `AGENTS.md` §3–§4

## Slices (in build order)

1. **Database Migration (`20261216000004_phase4_tracking.sql`) & pgTAP**
   - Tables: `vehicle_current_locations` (PK `vehicle_id`), `tracking_events` (`UNIQUE (vehicle_id, event_identifier)`, index `(vehicle_id, recorded_at DESC)`), `device_tokens` (`token_hash`, revocable, `last_used_at`).
   - RPC `ingest_location_event(...)` (`SECURITY DEFINER`, `set search_path = ''`): validates vehicle/org, shipment association, lat `[-90, 90]`, lon `[-180, 180]`, accuracy `>= 0`, `recorded_at` window, idempotent duplicate `event_identifier`, out-of-order stored in history without overwriting `vehicle_current_locations`.
   - `purge_tracking_events(older_than_days)` retention function.
   - RLS on all 3 tables + Realtime publication (`supabase_realtime`) for `vehicle_current_locations` and `shipments`.
   - `supabase/tests/04_tracking.test.sql` pgTAP suite.

2. **Edge Function `ingest-location` & Simulator**
   - `supabase/functions/ingest-location/index.ts`: authenticates via constant-time device token hash or user JWT with logistics role, validates payload, per-vehicle rate limit, calls `ingest_location_event`.
   - `scripts/simulate-vehicle.ts`: posts simulated polyline telemetry (`source='simulated'`) + realtime cross-org isolation test.

3. **Frontend Maps, Providers & Live Tracking UI**
   - `src/components/maps/`: `BaseMap`, `WarehouseMarker`, `VehicleMarker`, `DestinationMarker`, `RoutePolyline`.
   - `src/lib/tracking/`: `freshness.ts` (`Live` ≤ 60s, `Delayed` ≤ 5m, `Stale` ≤ 30m, `Offline`), `geocoding.ts` (`GeocodingProvider` + manual + Nominatim adapter), `routing.ts` (`RoutingProvider` + configurable/OSRM demo adapter).
   - `src/features/tracking/LiveTrackingPage.tsx` (scoped Realtime + polling fallback + SIMULATED badge + ETA labeled "estimate" + history playback) + Shipment destination picker.
   - Vitest tests for freshness boundaries, realtime reducer, geocoding/routing adapters, and UI marker/SIMULATED badge.
   - Update `docs/TRACKING_ARCHITECTURE.md`, `docs/DATABASE_SCHEMA.md`, `docs/API_CONTRACTS.md`, `docs/CHANGELOG.md`.
