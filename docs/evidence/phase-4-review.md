# Phase 4 Hostile Code Review

Reviewed Phase 4 against `AGENTS.md` §3–§4 and `docs/prompts/phase-4.md`.

## Checklist
1. **Separated current & history tables**: `vehicle_current_locations` (PK `vehicle_id`) and `tracking_events` (`UNIQUE (vehicle_id, event_identifier)`) are separate; direct client writes revoked.
2. **Monotonic current location**: `ingest_location_event` locks `vehicle_current_locations` `FOR UPDATE` and updates only when `recorded_at > current.recorded_at`.
3. **Simulated GPS labeling**: `source = 'simulated'` is enforced in schema/simulator and rendered with a non-dismissable `SIMULATED` badge in `LiveTrackingPage`.
4. **Edge Function `ingest-location`**: Constant-time comparison helper, SHA-256 device token hashing, payload validation, and per-vehicle rate limiting (30 req/min).
5. **Scoped Realtime**: `supabase_realtime` publication includes `vehicle_current_locations` & `shipments` with RLS enforced; frontend subscribes with `organization_id=eq.${orgId}`, cleans up on unmount, and falls back to 15s polling on disconnect.

## Verdict
PASS — no blocking findings.
