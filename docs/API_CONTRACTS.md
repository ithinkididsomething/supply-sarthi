# SUPPLY SARTHI — API Contracts

## Phase 1 RPCs (`SECURITY DEFINER`, `authenticated` only)
- `create_organization(p_name, p_code?)` → creates org + active admin membership + audit log
- `update_organization(p_org_id, p_name)` → admin only
- `set_member_role(p_org_id, p_target_user_id, p_role)` → admin only; blocks demoting last active admin
- `set_member_status(p_org_id, p_target_user_id, p_status)` → admin only; blocks disabling last active admin
- `log_audit(p_org_id, p_action, p_entity_type, p_entity_id?, p_details?)`

## Phase 2 Inventory RPCs (`SECURITY DEFINER`, deterministic `FOR UPDATE`, `operation_id` idempotent)
- `receive_stock(p_product_id, p_batch_id, p_location_id, p_quantity, p_operation_id, p_reason?, p_reference_type?, p_reference_id?)` → `admin | warehouse_manager | inventory_staff`
- `transfer_stock(p_source_location_id, p_destination_location_id, p_batch_id, p_quantity, p_operation_id, p_reason?)` → `admin | warehouse_manager | inventory_staff`; locks `LEAST(src, dst)` then `GREATEST(src, dst)`
- `adjust_stock(p_location_id, p_batch_id, p_delta, p_operation_id, p_reason)` → `admin | warehouse_manager` only; mandatory reason
- `reverse_movement(p_movement_id, p_operation_id, p_reason)` → `admin | warehouse_manager` only; prevents double reversal
- `stock_movements_page(p_org_id, p_product_id?, p_movement_type?, p_limit, p_offset)` → server-paginated movements with `total_count`

## Phase 3 Logistics & Dispatch RPCs (`SECURITY DEFINER`, `admin | warehouse_manager | logistics_staff`)
- `assert_shipment_transition(p_from, p_to)` → table-driven transition validation
- `create_shipment(p_warehouse_id, p_destination_address, p_dest_lat?, p_dest_lng?, p_scheduled_dispatch?)`
- `add_shipment_item(p_shipment_id, p_product_id, p_batch_id, p_quantity)` (draft only)
- `remove_shipment_item(p_shipment_id, p_item_id)` (draft only)
- `mark_shipment_ready(p_shipment_id)` → reserves `stock_balances.quantity_reserved` & creates `shipment_allocations`
- `assign_vehicle(p_shipment_id, p_vehicle_id)` → checks availability, no active conflict, and capacity
- `dispatch_shipment(p_shipment_id, p_operation_id?)` → single transaction deducting `on_hand` & `reserved`, writing `dispatch` movements, updating status & `actual_dispatch`
- `mark_in_transit`, `mark_delivery_failed`, `retry_delivery`, `deliver_shipment`, `cancel_shipment` (releases reservations & frees vehicle)

## Phase 4 Tracking RPC & Edge Function
- `ingest_location_event(p_vehicle_id, p_latitude, p_longitude, p_recorded_at, p_source, p_event_identifier, p_shipment_id?, p_accuracy?, p_device_token_hash?)` → atomic history append + monotonic current-location update
- `purge_tracking_events(p_older_than_days)` → retention cleanup
- Edge Function `POST /functions/v1/ingest-location` → device token or JWT auth, payload validation, per-vehicle rate limit (30/min)

## Phase 5 Analytics & Search RPCs
- `dashboard_kpis(p_org_id, p_warehouse_id?)`
- `stock_by_warehouse(p_org_id)`
- `movement_trend(p_org_id, p_days)`
- `shipment_status_counts(p_org_id)`
- `low_stock(p_org_id, p_limit)`
- `alerts_feed(p_org_id, p_limit)`
- `global_search(p_org_id, p_query, p_limit)`

## Phase 6 Integration RPCs & Edge Functions
- `ingest_cv_event_record(p_event_id, p_org_id, p_sku, p_quantity, p_direction, p_warehouse_code, p_location_code, p_detected_at, ...)` → idempotent CV detection ingestion into `cv_events` (`pending_review` or `auto_rejected`)
- `approve_cv_event(p_cv_event_id, p_note?)` → approves pending CV detection and posts inventory movement (`receive_stock` or `adjust_stock`)
- `reject_cv_event(p_cv_event_id, p_note?)` → marks pending CV detection as `rejected`
- `upsert_batch_expiry_status(p_org_id, p_sku, p_batch_number, p_expiry_status, p_days_remaining, p_checked_at, ...)` → upserts external expiry status per `(organization_id, batch_id)`
- Edge Function `POST /functions/v1/ingest-cv-event` → integration client token auth, Zod payload validation, idempotent replay
- Edge Function `POST /functions/v1/ingest-expiry-status` → integration client token auth, Zod payload validation, upserts `batch_expiry_status`

## Auth Context & Scan Handoff RPCs (`SECURITY DEFINER`, `authenticated` only)
- `get_my_context()` → single-round-trip `{ profile, memberships, pending_invitations, disabled_memberships }`
- `create_organization(p_name, p_code?)` → idempotent for normalized org name where caller is already an active admin
- `create_scan_handoff(p_org_id, p_barcode, p_format, p_gs1, p_source_device, p_target_devices, p_matched_product_ids?)` → `admin | warehouse_manager | inventory_staff`; lazily runs `expire_stale_scan_handoffs()`
- `update_scan_handoff_draft(p_handoff_id, p_draft, p_expected_version)` → optimistic concurrency check (`40001` `version_conflict` on mismatch)
- `claim_scan_handoff(p_handoff_id, p_device_id)` → atomically decides winner before stock/scan write (`already_completed` on loss)
- `complete_scan_handoff(p_handoff_id, p_device_id, p_resulting_scan_id?)` → atomically flips `pending`/`claimed` → `completed` (`already_completed` if zero rows updated)
- `cancel_scan_handoff(p_handoff_id)` → cancels open handoff
- `expire_stale_scan_handoffs()` → internal helper (revoked from `PUBLIC`, `anon`, `authenticated`)

## AI Assistant Edge Function (`POST /functions/v1/ai-assistant`)
- **Auth:** Caller Supabase JWT (`Authorization: Bearer <jwt>`). Verified via `get_my_context()` for active membership in `organization_id` with role `admin | warehouse_manager | inventory_staff` (`logistics_staff` and `viewer` return `403`).
- **Behavior:** Read-only advisory assistant powered by Google Gemini (`@google/genai`, configurable via `GEMINI_MODEL`, default `gemini-3.5-flash-lite`). Executes allow-listed tools only (`get_low_stock`, `get_expiring_batches`, `get_location_utilization`, `get_shipment_status`, `get_recent_movements`) using the caller's JWT-scoped Supabase client so RLS applies (`service_role` is never used; raw SQL and stock mutations are prohibited).
- **Limits:** `16 KB` max request body, `800` max prompt characters, `15` requests/minute per user (best-effort in-memory isolate limiter), `25s` Gemini timeout.
- **Request:** `{ organization_id: string, mode: "qa" | "reorder_insights", prompt?: string }`
- **Response (`200`):** `{ mode, answer: string, tools_used: string[], advisory: true, suggested_actions: Array<{ label_key: string, route: string }> }`
- **Error codes:** `400` (`validation_error`, `disallowed_tool`, `invalid_request`), `401` (`unauthorized`), `403` (`forbidden`), `405` (`method_not_allowed`), `413` (`invalid_request`), `422` (`blocked_content`), `429` (`rate_limited` / `quota_exceeded`), `502` (`upstream_error`), `503` (`not_configured`), `504` (`timeout`).
