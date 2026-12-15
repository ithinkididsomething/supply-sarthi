# SUPPLY SARTHI — API Contracts

> Status: Phase 0 (Baseline — endpoints and RPCs will be documented as implemented in Phases 1–6).

## Conventions
- All mutations affecting stock or shipment state execute inside PostgreSQL transactional RPCs or authenticated Edge Functions.
- Idempotency keys (`operation_id` / `event_id`) are required for stock movements and external ingestion.
- Errors follow the §15.4 taxonomy: `validation`, `auth`, `permission`, `database`, `network`, `external`. User-facing errors never expose SQL internals or secrets.
