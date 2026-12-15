-- Phase 5: Dashboard KPIs, Reports, Alerts, Global Search & Trigram Indexes
-- Blueprint §5.1, §13, §14, §18 & AGENTS.md §3.12

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

-- Trigram indexes for global_search(q)
CREATE INDEX idx_products_name_trgm ON public.products USING gin (name extensions.gin_trgm_ops);
CREATE INDEX idx_products_sku_trgm ON public.products USING gin (sku extensions.gin_trgm_ops);
CREATE INDEX idx_shipments_number_trgm ON public.shipments USING gin (shipment_number extensions.gin_trgm_ops);
CREATE INDEX idx_locations_code_trgm ON public.locations USING gin (location_code extensions.gin_trgm_ops);

-- 1. Dashboard KPIs RPC (aggregated in SQL, never downloads raw tables)
CREATE OR REPLACE FUNCTION public.dashboard_kpis(
  p_org_id uuid,
  p_warehouse_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_total_products bigint;
  v_total_units numeric;
  v_available_units numeric;
  v_incoming_units numeric;
  v_outgoing_units numeric;
  v_active_shipments bigint;
  v_active_vehicles bigint;
  v_recent_movements bigint;
BEGIN
  IF NOT public.is_org_member(p_org_id) THEN
    RAISE EXCEPTION 'permission_denied: not an active member of organization' USING ERRCODE = '42501';
  END IF;

  SELECT count(*) INTO v_total_products
  FROM public.products
  WHERE organization_id = p_org_id AND is_active = true;

  SELECT
    COALESCE(SUM(quantity_on_hand), 0),
    COALESCE(SUM(quantity_on_hand - quantity_reserved), 0),
    COALESCE(SUM(quantity_reserved), 0)
  INTO v_total_units, v_available_units, v_outgoing_units
  FROM public.stock_balances
  WHERE organization_id = p_org_id
    AND (p_warehouse_id IS NULL OR warehouse_id = p_warehouse_id);

  SELECT COALESCE(SUM(quantity), 0) INTO v_incoming_units
  FROM public.expected_receipts
  WHERE organization_id = p_org_id
    AND status = 'expected'
    AND (p_warehouse_id IS NULL OR warehouse_id = p_warehouse_id);

  SELECT count(*) INTO v_active_shipments
  FROM public.shipments
  WHERE organization_id = p_org_id
    AND shipment_status IN ('ready', 'assigned', 'dispatched', 'in_transit', 'delivery_failed')
    AND (p_warehouse_id IS NULL OR warehouse_id = p_warehouse_id);

  SELECT count(*) INTO v_active_vehicles
  FROM public.vehicles
  WHERE organization_id = p_org_id
    AND operational_status IN ('available', 'assigned', 'in_transit');

  SELECT count(*) INTO v_recent_movements
  FROM public.stock_movements
  WHERE organization_id = p_org_id
    AND created_at >= now() - interval '24 hours';

  RETURN jsonb_build_object(
    'total_products', v_total_products,
    'total_units', v_total_units,
    'available_units', v_available_units,
    'incoming_units', v_incoming_units,
    'outgoing_units', v_outgoing_units,
    'active_shipments', v_active_shipments,
    'active_vehicles', v_active_vehicles,
    'recent_movements', v_recent_movements
  );
END;
$$;

-- 2. Stock by warehouse chart RPC
CREATE OR REPLACE FUNCTION public.stock_by_warehouse(p_org_id uuid)
RETURNS TABLE (
  warehouse_id uuid,
  warehouse_name text,
  total_on_hand numeric,
  total_available numeric
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT
    w.id AS warehouse_id,
    w.name AS warehouse_name,
    COALESCE(SUM(sb.quantity_on_hand), 0) AS total_on_hand,
    COALESCE(SUM(sb.quantity_on_hand - sb.quantity_reserved), 0) AS total_available
  FROM public.warehouses w
  LEFT JOIN public.stock_balances sb ON sb.warehouse_id = w.id
  WHERE w.organization_id = p_org_id
  GROUP BY w.id, w.name
  ORDER BY w.name ASC;
$$;

-- 3. Movement trend RPC
CREATE OR REPLACE FUNCTION public.movement_trend(
  p_org_id uuid,
  p_days integer DEFAULT 14
)
RETURNS TABLE (
  bucket_date date,
  receipts numeric,
  dispatches numeric,
  transfers numeric
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT
    date_trunc('day', sm.created_at)::date AS bucket_date,
    COALESCE(SUM(CASE WHEN sm.movement_type IN ('receipt', 'return') THEN abs(sm.quantity) ELSE 0 END), 0) AS receipts,
    COALESCE(SUM(CASE WHEN sm.movement_type = 'dispatch' THEN abs(sm.quantity) ELSE 0 END), 0) AS dispatches,
    COALESCE(SUM(CASE WHEN sm.movement_type = 'transfer' THEN abs(sm.quantity) ELSE 0 END), 0) AS transfers
  FROM public.stock_movements sm
  WHERE sm.organization_id = p_org_id
    AND sm.created_at >= now() - make_interval(days => GREATEST(1, LEAST(p_days, 90)))
  GROUP BY date_trunc('day', sm.created_at)::date
  ORDER BY bucket_date ASC;
$$;

-- 4. Shipment status counts RPC
CREATE OR REPLACE FUNCTION public.shipment_status_counts(p_org_id uuid)
RETURNS TABLE (
  status public.shipment_status,
  count bigint
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT shipment_status AS status, count(*) AS count
  FROM public.shipments
  WHERE organization_id = p_org_id
  GROUP BY shipment_status
  ORDER BY shipment_status;
$$;

-- 5. Low stock RPC (uses products.reorder_level)
CREATE OR REPLACE FUNCTION public.low_stock(
  p_org_id uuid,
  p_limit integer DEFAULT 20
)
RETURNS TABLE (
  product_id uuid,
  sku text,
  product_name text,
  reorder_level numeric,
  total_available numeric
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT
    p.id AS product_id,
    p.sku,
    p.name AS product_name,
    p.reorder_level,
    COALESCE(SUM(sb.quantity_on_hand - sb.quantity_reserved), 0) AS total_available
  FROM public.products p
  LEFT JOIN public.stock_balances sb ON sb.product_id = p.id
  WHERE p.organization_id = p_org_id
    AND p.is_active = true
    AND p.reorder_level IS NOT NULL
  GROUP BY p.id, p.sku, p.name, p.reorder_level
  HAVING COALESCE(SUM(sb.quantity_on_hand - sb.quantity_reserved), 0) <= p.reorder_level
  ORDER BY total_available ASC
  LIMIT GREATEST(1, LEAST(p_limit, 100));
$$;

-- 6. Alerts feed RPC (low stock + stale/offline active vehicles + failed deliveries)
CREATE OR REPLACE FUNCTION public.alerts_feed(
  p_org_id uuid,
  p_limit integer DEFAULT 50
)
RETURNS TABLE (
  alert_id text,
  alert_type text,
  severity text,
  title text,
  entity_type text,
  entity_id uuid,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  (
    SELECT
      'low_stock:' || ls.product_id::text AS alert_id,
      'low_stock' AS alert_type,
      'warning' AS severity,
      ls.sku || ' - ' || ls.product_name AS title,
      'product' AS entity_type,
      ls.product_id AS entity_id,
      now() AS created_at
    FROM public.low_stock(p_org_id, 20) ls
  )
  UNION ALL
  (
    SELECT
      'delivery_failed:' || s.id::text AS alert_id,
      'delivery_failed' AS alert_type,
      'critical' AS severity,
      s.shipment_number || ' - ' || s.destination_address AS title,
      'shipment' AS entity_type,
      s.id AS entity_id,
      s.updated_at AS created_at
    FROM public.shipments s
    WHERE s.organization_id = p_org_id
      AND s.shipment_status = 'delivery_failed'
  )
  UNION ALL
  (
    SELECT
      'stale_vehicle:' || v.id::text AS alert_id,
      'stale_vehicle' AS alert_type,
      'warning' AS severity,
      v.vehicle_number AS title,
      'vehicle' AS entity_type,
      v.id AS entity_id,
      COALESCE(vcl.recorded_at, v.updated_at) AS created_at
    FROM public.vehicles v
    JOIN public.shipments s ON s.vehicle_id = v.id AND s.shipment_status IN ('dispatched', 'in_transit')
    LEFT JOIN public.vehicle_current_locations vcl ON vcl.vehicle_id = v.id
    WHERE v.organization_id = p_org_id
      AND (vcl.recorded_at IS NULL OR vcl.recorded_at < now() - interval '5 minutes')
  )
  ORDER BY created_at DESC
  LIMIT GREATEST(1, LEAST(p_limit, 100));
$$;

-- 7. Global search RPC
CREATE OR REPLACE FUNCTION public.global_search(
  p_org_id uuid,
  p_query text,
  p_limit integer DEFAULT 15
)
RETURNS TABLE (
  entity_type text,
  entity_id uuid,
  title text,
  subtitle text,
  route text
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  WITH q AS (SELECT trim(COALESCE(p_query, '')) AS term)
  (
    SELECT
      'product' AS entity_type,
      p.id AS entity_id,
      p.name AS title,
      p.sku AS subtitle,
      '/inventory/products/' || p.id::text AS route
    FROM public.products p, q
    WHERE p.organization_id = p_org_id
      AND q.term <> ''
      AND (p.name ILIKE '%' || q.term || '%' OR p.sku ILIKE '%' || q.term || '%' OR p.barcode ILIKE '%' || q.term || '%')
    LIMIT 5
  )
  UNION ALL
  (
    SELECT
      'shipment' AS entity_type,
      s.id AS entity_id,
      s.shipment_number AS title,
      s.destination_address AS subtitle,
      '/logistics/shipments/' || s.id::text AS route
    FROM public.shipments s, q
    WHERE s.organization_id = p_org_id
      AND q.term <> ''
      AND (s.shipment_number ILIKE '%' || q.term || '%' OR s.destination_address ILIKE '%' || q.term || '%')
    LIMIT 5
  )
  UNION ALL
  (
    SELECT
      'location' AS entity_type,
      l.id AS entity_id,
      l.location_code AS title,
      l.location_name AS subtitle,
      '/warehouse/locations' AS route
    FROM public.locations l, q
    WHERE l.organization_id = p_org_id
      AND q.term <> ''
      AND (l.location_code ILIKE '%' || q.term || '%' OR l.location_name ILIKE '%' || q.term || '%')
    LIMIT 5
  )
  LIMIT GREATEST(1, LEAST(p_limit, 30));
$$;

REVOKE ALL ON FUNCTION public.dashboard_kpis(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.stock_by_warehouse(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.movement_trend(uuid, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.shipment_status_counts(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.low_stock(uuid, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.alerts_feed(uuid, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.global_search(uuid, text, integer) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.dashboard_kpis(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.stock_by_warehouse(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.movement_trend(uuid, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.shipment_status_counts(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.low_stock(uuid, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.alerts_feed(uuid, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.global_search(uuid, text, integer) TO authenticated;

-- 8. Optimize stock_movements_page (single upfront org check + separate count to avoid 50k RLS/window scan)
CREATE OR REPLACE FUNCTION public.stock_movements_page(
  p_org_id uuid,
  p_product_id uuid DEFAULT NULL,
  p_movement_type public.movement_type DEFAULT NULL,
  p_limit integer DEFAULT 20,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  operation_id uuid,
  product_id uuid,
  sku text,
  product_name text,
  batch_id uuid,
  batch_number text,
  quantity numeric,
  movement_type public.movement_type,
  source_location_id uuid,
  source_location_code text,
  destination_location_id uuid,
  destination_location_code text,
  reversed_movement_id uuid,
  reason text,
  created_at timestamptz,
  total_count bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_total bigint;
BEGIN
  IF NOT public.is_org_member(p_org_id) THEN
    RAISE EXCEPTION 'permission_denied: not an active member of organization' USING ERRCODE = '42501';
  END IF;

  SELECT count(*) INTO v_total
  FROM public.stock_movements sm
  WHERE sm.organization_id = p_org_id
    AND (p_product_id IS NULL OR sm.product_id = p_product_id)
    AND (p_movement_type IS NULL OR sm.movement_type = p_movement_type);

  RETURN QUERY
  SELECT
    sm.id,
    sm.operation_id,
    sm.product_id,
    p.sku,
    p.name AS product_name,
    sm.batch_id,
    b.batch_number,
    sm.quantity,
    sm.movement_type,
    sm.source_location_id,
    sl.location_code AS source_location_code,
    sm.destination_location_id,
    dl.location_code AS destination_location_code,
    sm.reversed_movement_id,
    sm.reason,
    sm.created_at,
    v_total AS total_count
  FROM public.stock_movements sm
  JOIN public.products p ON p.id = sm.product_id
  JOIN public.batches b ON b.id = sm.batch_id
  LEFT JOIN public.locations sl ON sl.id = sm.source_location_id
  LEFT JOIN public.locations dl ON dl.id = sm.destination_location_id
  WHERE sm.organization_id = p_org_id
    AND (p_product_id IS NULL OR sm.product_id = p_product_id)
    AND (p_movement_type IS NULL OR sm.movement_type = p_movement_type)
  ORDER BY sm.created_at DESC
  LIMIT GREATEST(1, LEAST(p_limit, 100))
  OFFSET GREATEST(0, p_offset);
END;
$$;
