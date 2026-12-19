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

## 3. Read-Only AI Assistant (`POST /functions/v1/ai-assistant`)
- **Auth**: `Authorization: Bearer <jwt>` (`admin | warehouse_manager | inventory_staff`). Uses the caller's JWT-scoped Supabase client for all Postgres reads (RLS enforced; `service_role` is never used).
- **Behavior**: Read-only inventory Q&A and reorder insights via `@google/genai` function calling restricted to five allow-listed query tools (`get_low_stock`, `get_expiring_batches`, `get_location_utilization`, `get_shipment_status`, `get_recent_movements`). Never writes to inventory or executes raw SQL; UI always displays an advisory verification disclaimer.

### Request
```json
{
  "organization_id": "uuid",
  "mode": "qa | reorder_insights",
  "prompt": "Which products are currently below reorder level? (required for mode=qa, max 800 chars)"
}
```

### Response (`200 OK`)
```json
{
  "mode": "qa",
  "answer": "Markdown/plain-text summary generated strictly from allow-listed tool results.",
  "tools_used": ["get_low_stock"],
  "advisory": true,
  "suggested_actions": [{ "label_key": "ai.actions.openStock", "route": "/stock" }]
}
```

### Error Codes (`4xx` / `5xx`)
- `400 validation_error` / `disallowed_tool` / `invalid_request`: invalid JSON, missing/invalid UUID `organization_id`, invalid `mode`, disallowed function call, or missing/over-800-char `prompt`.
- `401 unauthorized`: missing or invalid user JWT.
- `403 forbidden`: caller is not an active `admin`, `warehouse_manager`, or `inventory_staff` member of `organization_id`.
- `413 invalid_request`: request body exceeds `16384` bytes.
- `422 blocked_content`: Gemini blocked response due to safety filters.
- `429 rate_limited` / `quota_exceeded`: per-user rate limit (`15/min`) or upstream Gemini quota reached.
- `502 upstream_error`: upstream Gemini API error.
- `503 not_configured`: `GEMINI_API_KEY` secret is missing in Supabase Edge Function secrets.
- `504 timeout`: Gemini request exceeded the `25s` timeout.
