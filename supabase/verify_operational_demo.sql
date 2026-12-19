-- SUPPLY SARTHI — Read-Only Operational Demo Verification Script
-- Run after supabase/seed_operational_demo.sql to verify counts,
-- ledger reconciliation, integrity constraints, and isolation.

\set org_id 'dddddddd-0000-0000-0000-000000000001'

-- 1. Table row counts inside org-demo-ops ONLY
SELECT 'warehouses' AS entity, count(*) AS rows FROM public.warehouses WHERE organization_id = :'org_id'
UNION ALL SELECT 'locations', count(*) FROM public.locations WHERE organization_id = :'org_id'
UNION ALL SELECT 'products', count(*) FROM public.products WHERE organization_id = :'org_id'
UNION ALL SELECT 'product_storage_requirements', count(*) FROM public.product_storage_requirements WHERE organization_id = :'org_id'
UNION ALL SELECT 'batches', count(*) FROM public.batches WHERE organization_id = :'org_id'
UNION ALL SELECT 'batch_expiry_status', count(*) FROM public.batch_expiry_status WHERE organization_id = :'org_id'
UNION ALL SELECT 'stock_movements', count(*) FROM public.stock_movements WHERE organization_id = :'org_id'
UNION ALL SELECT 'stock_balances', count(*) FROM public.stock_balances WHERE organization_id = :'org_id'
UNION ALL SELECT 'product_conditions', count(*) FROM public.product_conditions WHERE organization_id = :'org_id'
UNION ALL SELECT 'location_inspections', count(*) FROM public.location_inspections WHERE organization_id = :'org_id'
UNION ALL SELECT 'vehicles', count(*) FROM public.vehicles WHERE organization_id = :'org_id'
UNION ALL SELECT 'shipments', count(*) FROM public.shipments WHERE organization_id = :'org_id'
UNION ALL SELECT 'shipment_items', count(*) FROM public.shipment_items WHERE organization_id = :'org_id'
UNION ALL SELECT 'shipment_allocations', count(*) FROM public.shipment_allocations WHERE organization_id = :'org_id'
UNION ALL SELECT 'vehicle_current_locations', count(*) FROM public.vehicle_current_locations WHERE organization_id = :'org_id'
UNION ALL SELECT 'tracking_events', count(*) FROM public.tracking_events WHERE organization_id = :'org_id'
UNION ALL SELECT 'expected_receipts', count(*) FROM public.expected_receipts WHERE organization_id = :'org_id'
UNION ALL SELECT 'operational_requests', count(*) FROM public.operational_requests WHERE organization_id = :'org_id'
UNION ALL SELECT 'audit_logs', count(*) FROM public.audit_logs WHERE organization_id = :'org_id'
ORDER BY entity;

-- 2. Stock Balance vs. Stock Movement Ledger Reconciliation (MUST return 0 rows)
WITH ledger AS (
  SELECT destination_location_id AS location_id, batch_id, quantity AS delta
  FROM public.stock_movements
  WHERE organization_id = :'org_id' AND destination_location_id IS NOT NULL
  UNION ALL
  SELECT source_location_id AS location_id, batch_id,
    CASE WHEN movement_type IN ('adjustment', 'correction') THEN quantity ELSE -quantity END AS delta
  FROM public.stock_movements
  WHERE organization_id = :'org_id' AND source_location_id IS NOT NULL
),
expected AS (
  SELECT location_id, batch_id, SUM(delta) AS ledger_qty
  FROM ledger
  GROUP BY location_id, batch_id
  HAVING SUM(delta) > 0
)
SELECT
  COALESCE(sb.location_id, e.location_id) AS location_id,
  COALESCE(sb.batch_id, e.batch_id) AS batch_id,
  COALESCE(sb.quantity_on_hand, 0) AS balance_qty,
  COALESCE(e.ledger_qty, 0) AS ledger_qty,
  COALESCE(sb.quantity_on_hand, 0) - COALESCE(e.ledger_qty, 0) AS discrepancy
FROM public.stock_balances sb
FULL OUTER JOIN expected e
  ON e.location_id = sb.location_id AND e.batch_id = sb.batch_id
WHERE (sb.organization_id = :'org_id' OR sb.organization_id IS NULL)
  AND COALESCE(sb.quantity_on_hand, 0) <> COALESCE(e.ledger_qty, 0);

-- 3. Warehouse Bin Occupancy Summary (including empty bins)
SELECT
  w.warehouse_code,
  count(l.id) AS total_bins,
  count(l.id) FILTER (WHERE COALESCE(occ.qty, 0) = 0) AS empty_bins,
  ROUND(SUM(COALESCE(occ.qty, 0))::numeric, 1) AS total_units_stored,
  ROUND(SUM(COALESCE(l.capacity, 0))::numeric, 1) AS total_bin_capacity
FROM public.warehouses w
JOIN public.locations l
  ON l.warehouse_id = w.id AND l.location_type = 'bin'
LEFT JOIN (
  SELECT location_id, SUM(quantity_on_hand) AS qty
  FROM public.stock_balances
  WHERE organization_id = :'org_id'
  GROUP BY location_id
) occ ON occ.location_id = l.id
WHERE w.organization_id = :'org_id'
GROUP BY w.warehouse_code
ORDER BY w.warehouse_code;

-- 4. Duplicate SKU or Batch Check (MUST return 0 rows)
SELECT 'duplicate_sku' AS issue, sku AS identifier, count(*)
FROM public.products WHERE organization_id = :'org_id' GROUP BY sku HAVING count(*) > 1
UNION ALL
SELECT 'duplicate_batch', batch_number, count(*)
FROM public.batches WHERE organization_id = :'org_id' GROUP BY product_id, batch_number HAVING count(*) > 1;

-- 5. Negative or Over-Reserved Balance Check (MUST return 0 rows)
SELECT id, location_id, batch_id, quantity_on_hand, quantity_reserved
FROM public.stock_balances
WHERE organization_id = :'org_id'
  AND (quantity_on_hand < 0 OR quantity_reserved < 0 OR quantity_reserved > quantity_on_hand);

-- 6. Low-Stock Products Summary
SELECT
  p.sku,
  p.name,
  COALESCE(SUM(sb.quantity_on_hand), 0) AS on_hand,
  p.reorder_level
FROM public.products p
LEFT JOIN public.stock_balances sb ON sb.product_id = p.id
WHERE p.organization_id = :'org_id'
  AND p.reorder_level IS NOT NULL
GROUP BY p.id, p.sku, p.name, p.reorder_level
HAVING COALESCE(SUM(sb.quantity_on_hand), 0) < p.reorder_level
ORDER BY p.sku;

-- 7. Operational Requests & Tokens Summary
SELECT category, status, count(*) AS token_count
FROM public.operational_requests
WHERE organization_id = :'org_id'
GROUP BY category, status
ORDER BY category, status;
