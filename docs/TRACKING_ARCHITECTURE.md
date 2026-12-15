# SUPPLY SARTHI — Tracking Architecture

> Reference: `AGENTS.md` §3.8–3.9, `docs/BLUEPRINT.md` §10

## Design Principles
- **Separated tables**: `vehicle_current_locations` (latest state) and `vehicle_location_history` (append-only trail) are distinct tables.
- **Monotonic updates**: Duplicate and out-of-order GPS timestamps are rejected from overwriting current location.
- **Simulated GPS**: Any simulated telemetry is tagged `source = 'simulated'` and visibly badged in the UI.
- **Freshness states**: `Live`, `Delayed`, `Stale`, `Offline`. ETAs are always labeled as estimates.
