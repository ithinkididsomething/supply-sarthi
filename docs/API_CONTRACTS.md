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
