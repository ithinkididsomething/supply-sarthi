# SUPPLY SARTHI — Integration Contracts

> Reference: `AGENTS.md` §9, `docs/BLUEPRINT.md` §11–§12

## Scope Boundary
Computer-vision model inference and expiry-calculation logic belong to teammate Taha. SUPPLY SARTHI provides:
1. Authenticated Edge Function / RPC ingestion endpoints.
2. Schema & payload contracts with strict validation and `event_id` deduplication.
3. Pending review queue (CV events never mutate `stock_balances` directly — they require human approval to post a `stock_movements` row).
4. Mock integration clients for local testing.
