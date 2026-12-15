# SUPPLY SARTHI — Integration Contracts (`contract_version: "1.0"`)

> Reference: `AGENTS.md` §3.7, §9, `docs/BLUEPRINT.md` §12

## 1. Computer Vision Event Ingestion (`POST /functions/v1/ingest-cv-event`)
- **Auth**: `x-integration-key: <client-api-key>` (SHA-256 matched against `integration_clients.key_hash` with `cv:ingest` scope) OR user `Authorization: Bearer <jwt>` (`admin | warehouse_manager | inventory_staff`).
- **Auto-approve**: `CV_AUTO_APPROVE` is hard-wired to `false`. Valid events enter `pending_review` and NEVER mutate `stock_balances` directly.
- **Deduplication**: `UNIQUE (organization_id, event_id)` ensures duplicate deliveries return `{ "deduplicated": true, "status": "<original_status>" }` with zero duplicate movements.
- **Confidence Flag**: `confidence < 0.85` sets `low_confidence_flag = true`.

### Request JSON Schema (`contract_version: "1.0"`)
```json
{
  "contract_version": "1.0",
  "organization_id": "uuid",
  "event_id": "uuid",
  "event_type": "pallet_count",
  "product_id": "uuid",
  "batch_id": "uuid | null",
  "quantity": 25,
  "direction": "inbound | outbound",
  "warehouse_id": "uuid",
  "location_id": "uuid | null",
  "occurred_at": "2026-12-16T00:00:00Z",
  "confidence": 0.92
}
```

## 2. Batch Expiry Status Ingestion (`POST /functions/v1/ingest-expiry-status`)
- **Auth**: `Authorization: Bearer <jwt>` (`admin | warehouse_manager | inventory_staff`).
- **Behavior**: Populates `batch_expiry_status` (`ok | expiring_soon | expired`, `days_remaining`, `computed_at`, `source_version`). SUPPLY SARTHI never recalculates expiry logic internally.

```json
{
  "batch_id": "uuid",
  "expiry_date": "2026-12-21",
  "status": "expiring_soon",
  "days_remaining": 5,
  "computed_at": "2026-12-16T00:00:00Z",
  "source_version": "1.0"
}
```
