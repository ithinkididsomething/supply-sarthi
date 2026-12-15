-- Large benchmark seed for EXPLAIN (ANALYZE) performance verification
-- >= 5,000 products, >= 10,000 shipments, >= 50,000 stock_movements
DO $$
DECLARE
  v_org uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  v_wh uuid;
  v_loc uuid;
BEGIN
  INSERT INTO public.warehouses (organization_id, name, warehouse_code)
  VALUES (v_org, 'Perf WH', 'PERF-WH')
  ON CONFLICT (organization_id, warehouse_code) DO NOTHING;

  SELECT id INTO v_wh FROM public.warehouses WHERE organization_id = v_org AND warehouse_code = 'PERF-WH';

  INSERT INTO public.locations (organization_id, warehouse_id, location_code, location_name)
  VALUES (v_org, v_wh, 'PERF-BIN-1', 'Perf Bin 1')
  ON CONFLICT (warehouse_id, location_code) DO NOTHING;

  SELECT id INTO v_loc FROM public.locations WHERE warehouse_id = v_wh AND location_code = 'PERF-BIN-1';

  INSERT INTO public.products (organization_id, sku, name, reorder_level)
  SELECT v_org, 'PERF-SKU-' || g, 'Perf Product ' || g, 20
  FROM generate_series(1, 5000) AS g
  ON CONFLICT (organization_id, sku) DO NOTHING;

  INSERT INTO public.batches (organization_id, product_id, batch_number)
  SELECT v_org, p.id, 'PERF-B-' || p.sku
  FROM public.products p
  WHERE p.organization_id = v_org AND p.sku LIKE 'PERF-SKU-%'
  ON CONFLICT (product_id, batch_number) DO NOTHING;

  INSERT INTO public.shipments (organization_id, warehouse_id, shipment_number, destination_address, shipment_status)
  SELECT v_org, v_wh, 'PERF-SHP-' || g, 'Perf Destination ' || g, 'delivered'::public.shipment_status
  FROM generate_series(1, 10000) AS g
  ON CONFLICT (organization_id, shipment_number) DO NOTHING;

  INSERT INTO public.stock_movements (
    organization_id, operation_id, product_id, batch_id, quantity, movement_type, destination_location_id, reason
  )
  SELECT
    v_org,
    gen_random_uuid(),
    b.product_id,
    b.id,
    10,
    'receipt'::public.movement_type,
    v_loc,
    'Perf seed'
  FROM public.batches b
  CROSS JOIN generate_series(1, 10) AS rep
  WHERE b.organization_id = v_org AND b.batch_number LIKE 'PERF-B-%';
END $$;
