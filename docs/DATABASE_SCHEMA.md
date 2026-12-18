# SUPPLY SARTHI — Database Schema

> Maintained via versioned migrations in `supabase/migrations/`. All `public` tables have RLS enabled (`scripts/audit-rls.sql`).

## Phase 1 — Auth & Organizations (`20261216000001_phase1_auth_rls.sql`)
- `organizations` (`id`, `name`, `organization_code UNIQUE`, `created_at`, `updated_at`)
- `profiles` (`id`, `auth_user_id UNIQUE -> auth.users`, `full_name`, `email`, `phone`, `created_at`, `updated_at`)
- `memberships` (`id`, `organization_id -> organizations`, `user_id -> profiles`, `role app_role`, `status membership_status`, `UNIQUE (organization_id, user_id)`) — indexes on `organization_id`, `user_id`
- `audit_logs` (`id`, `organization_id`, `user_id`, `action`, `entity_type`, `entity_id`, `details jsonb`, `created_at`) — index `(organization_id, created_at DESC)`

## Phase 2 — Inventory & Warehouses (`20261216000002_phase2_inventory.sql`)
- `warehouses` (`id`, `organization_id`, `name`, `warehouse_code`, `address`, `latitude`, `longitude`, `status`, `UNIQUE (organization_id, warehouse_code)`) — index `(organization_id)`
- `locations` (`id`, `organization_id`, `warehouse_id`, `parent_location_id`, `location_code`, `location_name`, `location_type`, `capacity >= 0`, `status`, `UNIQUE (warehouse_id, location_code)`) — trigger prevents cross-warehouse parents & cycles; indexes `(organization_id)`, `(warehouse_id, location_code)`, `(parent_location_id)`
- `products` (`id`, `organization_id`, `sku`, `name`, `category`, `description`, `unit_of_measurement`, `barcode`, `image_url`, `reorder_level >= 0`, `is_active`, `UNIQUE (organization_id, sku)`) — indexes `(organization_id, sku)` for SKU lookup, partial `(organization_id, barcode)` for barcode scan
- `batches` (`id`, `organization_id`, `product_id`, `batch_number`, `manufacturing_date`, `expiry_date`, `UNIQUE (product_id, batch_number)`, `CHECK expiry_date >= manufacturing_date`) — indexes `(organization_id, batch_number)`, `(product_id)`
- `stock_balances` (`id`, `organization_id`, `warehouse_id`, `location_id`, `product_id`, `batch_id`, `quantity_on_hand >= 0`, `quantity_reserved >= 0`, `CHECK reserved <= on_hand`, `UNIQUE (location_id, batch_id)`) — direct client writes revoked; indexes `(organization_id, product_id)`, `(warehouse_id, location_id)`
- `stock_movements` (`id`, `organization_id`, `operation_id`, `product_id`, `batch_id`, `quantity <> 0`, `movement_type`, `source_location_id`, `destination_location_id`, `reference_type`, `reference_id`, `reversed_movement_id`, `performed_by`, `reason`, `created_at`, `UNIQUE (organization_id, operation_id)`) — immutable via `BEFORE UPDATE OR DELETE` trigger; per-type location CHECKs; indexes `(organization_id, created_at DESC)`, `(product_id, created_at DESC)`, partial `(reversed_movement_id)`
- `expected_receipts` (`id`, `organization_id`, `warehouse_id`, `product_id`, `batch_id`, `quantity > 0`, `status`, `expected_at`) — index `(organization_id, status)`
- Views (`security_invoker = true`): `inventory_overview`, `location_occupancy`

## Phase 3 — Logistics & Dispatch (`20261216000003_phase3_logistics.sql`)
- `vehicles` (`id`, `organization_id`, `vehicle_number`, `vehicle_type`, `capacity > 0`, `operational_status`, `UNIQUE (organization_id, vehicle_number)`) — index `(organization_id)`
- `shipments` (`id`, `organization_id`, `warehouse_id`, `vehicle_id`, `shipment_number`, `destination_address`, `destination_latitude`, `destination_longitude`, `shipment_status`, `scheduled_dispatch`, `actual_dispatch`, `delivered_at`, `created_by`, `UNIQUE (organization_id, shipment_number)`) — indexes `(organization_id, shipment_status, created_at DESC)`, `(vehicle_id)`
- `shipment_items` (`id`, `organization_id`, `shipment_id`, `product_id`, `batch_id`, `quantity > 0`, `UNIQUE (shipment_id, batch_id, product_id)`) — indexes `(shipment_id)`, `(product_id)`
- `shipment_allocations` (`id`, `organization_id`, `shipment_id`, `shipment_item_id`, `location_id`, `batch_id`, `quantity > 0`, `released`) — index `(shipment_id)`
- `shipment_status_history` (`id`, `organization_id`, `shipment_id`, `from_status`, `to_status`, `changed_by`, `note`, `created_at`) — index `(shipment_id, created_at ASC)`
- `shipment_allowed_transitions` (`from_status`, `to_status`, `PRIMARY KEY (from_status, to_status)`)

## Phase 4 — Maps & Live Tracking (`20261216000004_phase4_tracking.sql`)
- `device_tokens` (`id`, `organization_id`, `vehicle_id`, `token_hash UNIQUE`, `label`, `revoked_at`, `last_used_at`) — admin-only RLS; index `(vehicle_id)`
- `vehicle_current_locations` (`vehicle_id PK`, `organization_id`, `shipment_id`, `latitude`, `longitude`, `accuracy`, `source`, `recorded_at`, `received_at`) — index `(organization_id)`
- `tracking_events` (`id`, `organization_id`, `vehicle_id`, `shipment_id`, `latitude`, `longitude`, `accuracy`, `source`, `event_identifier`, `recorded_at`, `received_at`, `UNIQUE (vehicle_id, event_identifier)`) — indexes `(vehicle_id, recorded_at DESC)`, `(organization_id)`

## Phase 6 — Integration & Final Hardening (`20261216000006_phase6_integrations.sql`)
- `integration_clients` (`id`, `organization_id`, `name`, `client_type`, `token_hash UNIQUE`, `revoked_at`, `last_used_at`, `created_at`) — admin-only RLS; index `(organization_id)`
- `cv_events` (`id`, `organization_id`, `event_id`, `source_client_id`, `product_id`, `batch_id`, `warehouse_id`, `location_id`, `direction`, `quantity > 0`, `confidence`, `status`, `detected_at`, `received_at`, `reviewed_by`, `reviewed_at`, `review_note`, `movement_id`, `payload`, `UNIQUE (organization_id, event_id)`) — indexes `(organization_id, status, received_at DESC)`, `(product_id)`
- `batch_expiry_status` (`id`, `organization_id`, `batch_id`, `product_id`, `expiry_status`, `days_remaining`, `checked_at`, `source_client_id`, `UNIQUE (organization_id, batch_id)`) — index `(organization_id, expiry_status, checked_at DESC)`

## Cross-Device Sync & Scan Handoffs (`20261216000009`–`20261216000011`)
- `20261216000008_fix_ingest_location_race.sql`: atomic `ON CONFLICT` idempotency and monotonic upsert in `public.ingest_location_event`.
- `20261216000009_phase1_auth_context_and_org_guard.sql`: `public.get_my_context()` RPC (`profile`, active `memberships`, `pending_invitations`, `disabled_memberships`) and idempotent `public.create_organization()` guard using per-profile advisory lock + normalized name check.
- `20261216000010_phase2_realtime_sync.sql`: idempotently added `products`, `batches`, `stock_balances`, `stock_movements`, `warehouses`, `locations`, `vehicles`, `expected_receipts`, `cv_scans`, `cv_events` to `supabase_realtime` with `REPLICA IDENTITY FULL`. Sensitive tables (`device_tokens`, `audit_logs`, `memberships`) are excluded.
- `20261216000011_phase3_scan_handoffs.sql`:
  - `scan_handoffs` (`id`, `organization_id`, `created_by`, `source_device_id`, `target_device_ids`, `barcode`, `format`, `gs1 jsonb`, `matched_product_ids uuid[]`, `draft jsonb`, `draft_version`, `status`, `claimed_by_device`, `completed_by_device`, `resulting_scan_id`, `expires_at`, `created_at`, `updated_at`) — indexes `(created_by, status)`, `(organization_id, status)`; `set_updated_at` trigger; RLS strictly owner + active org member + `admin | warehouse_manager | inventory_staff`; client `DELETE` revoked; published in `supabase_realtime` with `REPLICA IDENTITY FULL`.
