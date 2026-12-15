# SUPPLY SARTHI — Tracking Architecture

> Reference: `AGENTS.md` §3.8–3.9, `docs/BLUEPRINT.md` §8, §13, §18.3

## Location Sources
- `gps_device`: Hardware GPS tracker authenticated via revocable `device_tokens` (SHA-256 hash stored, constant-time verified).
- `driver_mobile`: Authenticated user JWT with logistics role.
- `simulated`: `scripts/simulate-vehicle.ts` or dev simulator; always tagged `source = 'simulated'` and rendered with a non-dismissable **SIMULATED** UI badge.
- `manual`: Admin/logistics manual coordinate entry.

## Ingestion Flow
1. Edge Function `supabase/functions/ingest-location/index.ts` validates payload, enforces per-vehicle rate limit (30 req/min per isolate), and authenticates device token or user JWT.
2. `ingest_location_event()` (`SECURITY DEFINER`, `set search_path = ''`) validates lat `[-90, 90]`, lon `[-180, 180]`, accuracy `>= 0`, `recorded_at` window (`[now() - 30d, now() + 5m]`), and shipment/vehicle org match.
3. Duplicate `event_identifier` returns `status = 'duplicate'` (idempotent no-op).
4. All valid events append to `tracking_events`; `vehicle_current_locations` is updated ONLY when `recorded_at > current.recorded_at` (out-of-order events are archived without overwriting current position).

## Freshness Thresholds (configurable in `src/lib/tracking/freshness.ts`)
- `Live`: `<= 60s`
- `Delayed`: `<= 5 minutes` (300s)
- `Stale`: `<= 30 minutes` (1800s)
- `Offline`: `> 30 minutes` or missing timestamp

## Retention
- `purge_tracking_events(older_than_days DEFAULT 90)` removes aged history rows while preserving `vehicle_current_locations`.
- On hosted Supabase, schedule via `pg_cron` (e.g. `0 3 * * *` calling `SELECT public.purge_tracking_events(90);`).

## Map, Geocoding & Routing Providers
- **Map Tiles**: Configurable via `VITE_MAP_TILE_URL` / `VITE_MAP_ATTRIBUTION` (OpenStreetMap tile URL used only as local dev fallback; production must use a licensed tile provider).
- **Geocoding**: `GeocodingProvider` interface; manual coordinate entry always available, optional `NominatimGeocodingProvider` throttled to `<= 1 req/s` with no autocomplete.
- **Routing**: `RoutingProvider` interface; `OsrmDemoRoutingProvider` marked demo-only with haversine fallback. All ETAs are labeled `"estimate"`.
