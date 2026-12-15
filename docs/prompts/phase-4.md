# PHASE 4 — Maps & Live Tracking
Blueprint: §3.3, §8, §13, §16.5, §18.3. Run via `/next-phase`.

## Objective
Geographical visibility: warehouses, shipment destinations, vehicle positions, routes, with secure location ingestion and scoped realtime updates. Real or clearly labeled simulated data only.

## Database
- Tables: `vehicle_current_locations` (PK vehicle_id), `tracking_events` (unique (vehicle_id, event_identifier); index (vehicle_id, recorded_at desc)), `tracking_sources`/`device_tokens` (per-vehicle token stored as hash, revocable, with last_used_at). Add `organization_id` where needed for RLS/realtime filtering.
- RPC `ingest_location_event(...)` (definer, atomic): validates vehicle belongs to org, shipment association, lat in [-90,90], lon in [-180,180], accuracy >= 0, recorded_at not too far in future / not absurdly old (configurable), duplicate `event_identifier` → idempotent no-op result, out-of-order (`recorded_at` <= current) → store in history but do NOT overwrite current. Updates current + inserts history in one transaction.
- Retention: function `purge_tracking_events(older_than_days)`; document the schedule (pg_cron on hosted Supabase) in TRACKING_ARCHITECTURE.md.
- RLS + Realtime publication configured only for the tables/columns needed; verify RLS applies to realtime.

## Edge Function `ingest-location`
Authenticates via device token (hash compare, constant-time) or a user JWT with logistics permissions; zod validation; rate limit per vehicle (document mechanism and limits); never returns internal errors; logs without secrets. Deno tests for validation and auth failures.

## Simulator
`scripts/simulate-vehicle.ts`: moves a vehicle along a polyline and posts through the real ingestion path with `source='simulated'`. UI shows a persistent, non-dismissable SIMULATED badge on every vehicle/marker/panel fed by simulated data.

## Frontend
- `react-leaflet` wrapper components in `src/components/maps/`: `BaseMap` (tile provider from config incl. attribution; no reliance on the public OSM tile server for production, document the provider choice), `WarehouseMarker`, `VehicleMarker`, `DestinationMarker`, `RoutePolyline`. Handle Leaflet default icon + CSS import issues under Vite.
- Provider adapters behind interfaces: `GeocodingProvider` (manual lat/lng entry always available; optional Nominatim adapter respecting its usage policy: no autocomplete, ≤1 req/s, proper identification) and `RoutingProvider` (OSRM adapter marked demo-only/configurable). Keep map rendering, routing, geocoding and location source strictly separate (§8.1).
- Warehouse detail shows marker + address. Shipment form has a destination picker (click map or enter coordinates).
- Live Tracking page: vehicle list + map, per-vehicle panel (registration, shipment, current location, destination, last update timestamp, status, route + distance, ETA labelled "estimate"), history playback for a shipment.
- Freshness indicator (Live/Delayed/Stale/Offline) with configurable thresholds (defaults: live ≤ 60s, delayed ≤ 5min, stale ≤ 30min, then offline), computed from `recorded_at` and re-evaluated on a timer.
- Realtime: subscribe to `vehicle_current_locations` and `shipments`, scoped by organization (and shipment where applicable); throttle UI updates; handle disconnect/reconnect with a visible connection state and a polling fallback; update/invalidate only affected TanStack Query keys. Unsubscribe on unmount.

## Required tests
- pgTAP: duplicate event ignored; out-of-order stored but not applied; invalid coordinates rejected; vehicle from another org rejected; revoked token rejected; cross-org read isolation for current + history.
- Deno: Edge Function validation/auth/rate-limit.
- Vitest: freshness classification (boundaries), reducer for realtime payloads, geocoding/routing adapters with mocked HTTP.
- Script-driven realtime test: simulator posts events, a test client subscribed with a user JWT of another org receives NOTHING.

## Acceptance criteria
- [ ] `VERIFY_REQUIRE_DB=1 bash scripts/verify.sh` GREEN.
- [ ] Run simulator for a dispatched shipment: current location table updates, history grows, UI test shows marker position change and SIMULATED badge.
- [ ] Out-of-order and duplicate events demonstrated in evidence.
- [ ] Freshness states demonstrated by manipulating timestamps.
- [ ] `docs/TRACKING_ARCHITECTURE.md` complete (sources, ingestion flow, thresholds, retention, provider choices, licensing notes).

## Pitfalls
Trusting client-sent org ids; broadcasting all vehicles to all users; marker memory leaks on unmount; treating a route line as actual movement; using public OSM tiles/Nominatim beyond policy.
