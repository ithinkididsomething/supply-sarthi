-- SUPPLY SARTHI — Realistic, Idempotent Operational Demo Dataset
-- =====================================================================
-- ISOLATION GUARANTEE:
--   * All records live strictly inside a dedicated demo organization:
--       id:                dddddddd-0000-0000-0000-000000000001
--       organization_code: org-demo-ops
--       name:              Supply Sarthi Operational Demo
--   * Does NOT modify, delete, or mix into any existing production org.
--   * Does NOT create, overwrite, or expose any auth.users accounts,
--     passwords, API keys, or secrets.
--   * Fully idempotent: safe to run repeatedly without duplicate rows.
--   * Ledger-reconciled: stock_balances are derived directly from the
--     immutable stock_movements ledger + unreleased shipment_allocations.
--
-- HOW TO RUN:
--   1. Supabase SQL Editor: paste and run this entire file.
--   2. Local CLI / psql:    psql "$DATABASE_URL" -f supabase/seed_operational_demo.sql
--   3. Verify afterwards:   psql "$DATABASE_URL" -f supabase/verify_operational_demo.sql
-- =====================================================================

BEGIN;

DO $$
DECLARE
  v_org uuid := 'dddddddd-0000-0000-0000-000000000001';
  v_actor uuid := NULL;

  -- Warehouses (3 distinct layouts)
  v_wh_mum uuid := 'd1000000-0000-0000-0000-000000000001';
  v_wh_blr uuid := 'd1000000-0000-0000-0000-000000000002';
  v_wh_del uuid := 'd1000000-0000-0000-0000-000000000003';
BEGIN
  -- -----------------------------------------------------------------
  -- 0. Isolated Demo Organization (never touches existing orgs)
  -- -----------------------------------------------------------------
  INSERT INTO public.organizations (id, name, organization_code)
  VALUES (v_org, 'Supply Sarthi Operational Demo', 'org-demo-ops')
  ON CONFLICT (id) DO NOTHING;

  -- Optionally attribute history to an existing active member of THIS demo org only
  SELECT m.user_id INTO v_actor
  FROM public.memberships m
  WHERE m.organization_id = v_org AND m.status = 'active'
  ORDER BY m.created_at ASC
  LIMIT 1;

  -- -----------------------------------------------------------------
  -- 1. Warehouses (distinct cities, coordinates, layouts)
  -- -----------------------------------------------------------------
  INSERT INTO public.warehouses (id, organization_id, name, warehouse_code, address, latitude, longitude, status, created_at)
  VALUES
    (v_wh_mum, v_org, 'Mumbai West Fulfillment Hub', 'WH-MUM', 'Plot 14, Bhiwandi Logistics Park, Thane, MH 421302', 19.2966, 73.0631, 'active', now() - interval '95 days'),
    (v_wh_blr, v_org, 'Bengaluru South Distribution Center', 'WH-BLR', '42 Bommasandra Industrial Area, Hosur Rd, Bengaluru, KA 560099', 12.8456, 77.6603, 'active', now() - interval '92 days'),
    (v_wh_del, v_org, 'Delhi NCR Regional Depot', 'WH-DEL', 'Sector 8, IMT Manesar, Gurugram, HR 122051', 28.3547, 76.9399, 'active', now() - interval '90 days')
  ON CONFLICT (id) DO NOTHING;

  -- -----------------------------------------------------------------
  -- 2. Hierarchical Locations (Warehouse -> Zone -> Aisle -> Rack -> Shelf -> Bin)
  --    Inserted top-down so trg_locations_validate_hierarchy passes.
  -- -----------------------------------------------------------------
  -- 2a. Zones
  INSERT INTO public.locations (id, organization_id, warehouse_id, parent_location_id, location_code, location_name, location_type, capacity, status)
  VALUES
    -- Mumbai zones
    ('d2000001-0000-0000-0000-000000000001', v_org, v_wh_mum, NULL, 'MUM-Z-GEN',  'General Storage Zone',         'zone', 1200, 'active'),
    ('d2000001-0000-0000-0000-000000000002', v_org, v_wh_mum, NULL, 'MUM-Z-COLD', 'Cold Storage Zone (2-8C)',     'zone',  450, 'active'),
    ('d2000001-0000-0000-0000-000000000003', v_org, v_wh_mum, NULL, 'MUM-Z-ELEC', 'Electronics ESD Vault',        'zone',  300, 'active'),
    ('d2000001-0000-0000-0000-000000000004', v_org, v_wh_mum, NULL, 'MUM-Z-QUAR', 'Quarantine & Inspection Bay',  'zone',  120, 'active'),
    ('d2000001-0000-0000-0000-000000000005', v_org, v_wh_mum, NULL, 'MUM-Z-RD',   'Receiving & Dispatch Dock',    'zone',  350, 'active'),
    -- Bengaluru zones (distinct structure)
    ('d2000002-0000-0000-0000-000000000001', v_org, v_wh_blr, NULL, 'BLR-Z-RAW',  'Raw Materials Yard',           'zone', 1600, 'active'),
    ('d2000002-0000-0000-0000-000000000002', v_org, v_wh_blr, NULL, 'BLR-Z-FIN',  'Finished Goods Hall',          'zone',  900, 'active'),
    ('d2000002-0000-0000-0000-000000000003', v_org, v_wh_blr, NULL, 'BLR-Z-PKG',  'Packaging Materials Mezzanine','zone', 1100, 'active'),
    ('d2000002-0000-0000-0000-000000000004', v_org, v_wh_blr, NULL, 'BLR-Z-IND',  'Industrial Supplies Cage',     'zone',  500, 'active'),
    -- Delhi zones (compact regional depot)
    ('d2000003-0000-0000-0000-000000000001', v_org, v_wh_del, NULL, 'DEL-Z-FAST', 'Fast-Moving Pick Zone',        'zone',  700, 'active'),
    ('d2000003-0000-0000-0000-000000000002', v_org, v_wh_del, NULL, 'DEL-Z-BULK', 'Bulk Pallet Reserve',          'zone', 1400, 'active'),
    ('d2000003-0000-0000-0000-000000000003', v_org, v_wh_del, NULL, 'DEL-Z-CONS', 'Consumables & Safety',         'zone',  400, 'active')
  ON CONFLICT (id) DO NOTHING;

  -- 2b. Aisles
  INSERT INTO public.locations (id, organization_id, warehouse_id, parent_location_id, location_code, location_name, location_type, capacity, status)
  VALUES
    ('d2100001-0000-0000-0000-000000000001', v_org, v_wh_mum, 'd2000001-0000-0000-0000-000000000001', 'MUM-GEN-A1',  'Aisle A1', 'aisle', 600, 'active'),
    ('d2100001-0000-0000-0000-000000000002', v_org, v_wh_mum, 'd2000001-0000-0000-0000-000000000002', 'MUM-COLD-A1', 'Cold Aisle C1', 'aisle', 450, 'active'),
    ('d2100001-0000-0000-0000-000000000003', v_org, v_wh_mum, 'd2000001-0000-0000-0000-000000000003', 'MUM-ELEC-A1', 'ESD Aisle E1', 'aisle', 300, 'active'),
    ('d2100001-0000-0000-0000-000000000004', v_org, v_wh_mum, 'd2000001-0000-0000-0000-000000000004', 'MUM-QUAR-A1', 'Quarantine Bay Q1', 'aisle', 120, 'active'),
    ('d2100002-0000-0000-0000-000000000001', v_org, v_wh_blr, 'd2000002-0000-0000-0000-000000000001', 'BLR-RAW-A1',  'Heavy Rack Aisle R1', 'aisle', 900, 'active'),
    ('d2100002-0000-0000-0000-000000000002', v_org, v_wh_blr, 'd2000002-0000-0000-0000-000000000002', 'BLR-FIN-A1',  'Finished Goods Aisle F1', 'aisle', 500, 'active'),
    ('d2100002-0000-0000-0000-000000000003', v_org, v_wh_blr, 'd2000002-0000-0000-0000-000000000003', 'BLR-PKG-A1',  'Packaging Aisle P1', 'aisle', 700, 'active'),
    ('d2100002-0000-0000-0000-000000000004', v_org, v_wh_blr, 'd2000002-0000-0000-0000-000000000004', 'BLR-IND-A1',  'Industrial Aisle I1', 'aisle', 500, 'active'),
    ('d2100003-0000-0000-0000-000000000001', v_org, v_wh_del, 'd2000003-0000-0000-0000-000000000001', 'DEL-FAST-A1', 'Express Aisle X1', 'aisle', 450, 'active'),
    ('d2100003-0000-0000-0000-000000000002', v_org, v_wh_del, 'd2000003-0000-0000-0000-000000000002', 'DEL-BULK-A1', 'Bulk Aisle B1', 'aisle', 900, 'active'),
    ('d2100003-0000-0000-0000-000000000003', v_org, v_wh_del, 'd2000003-0000-0000-0000-000000000003', 'DEL-CONS-A1', 'Consumables Aisle S1', 'aisle', 400, 'active')
  ON CONFLICT (id) DO NOTHING;

  -- 2c. Racks
  INSERT INTO public.locations (id, organization_id, warehouse_id, parent_location_id, location_code, location_name, location_type, capacity, status)
  VALUES
    ('d2200001-0000-0000-0000-000000000001', v_org, v_wh_mum, 'd2100001-0000-0000-0000-000000000001', 'MUM-GEN-A1-R1',  'Rack R1', 'rack', 300, 'active'),
    ('d2200001-0000-0000-0000-000000000002', v_org, v_wh_mum, 'd2100001-0000-0000-0000-000000000002', 'MUM-COLD-A1-R1', 'Cold Rack C1-R1', 'rack', 250, 'active'),
    ('d2200001-0000-0000-0000-000000000003', v_org, v_wh_mum, 'd2100001-0000-0000-0000-000000000003', 'MUM-ELEC-A1-R1', 'ESD Rack E1-R1', 'rack', 200, 'active'),
    ('d2200001-0000-0000-0000-000000000004', v_org, v_wh_mum, 'd2100001-0000-0000-0000-000000000004', 'MUM-QUAR-A1-R1', 'Quarantine Rack Q1-R1', 'rack', 120, 'active'),
    ('d2200002-0000-0000-0000-000000000001', v_org, v_wh_blr, 'd2100002-0000-0000-0000-000000000001', 'BLR-RAW-A1-R1',  'Pallet Rack R1', 'rack', 600, 'active'),
    ('d2200002-0000-0000-0000-000000000002', v_org, v_wh_blr, 'd2100002-0000-0000-0000-000000000002', 'BLR-FIN-A1-R1',  'Rack F1-R1', 'rack', 350, 'active'),
    ('d2200002-0000-0000-0000-000000000003', v_org, v_wh_blr, 'd2100002-0000-0000-0000-000000000003', 'BLR-PKG-A1-R1',  'Mezzanine Rack P1-R1', 'rack', 500, 'active'),
    ('d2200002-0000-0000-0000-000000000004', v_org, v_wh_blr, 'd2100002-0000-0000-0000-000000000004', 'BLR-IND-A1-R1',  'Industrial Rack I1-R1', 'rack', 350, 'active'),
    ('d2200003-0000-0000-0000-000000000001', v_org, v_wh_del, 'd2100003-0000-0000-0000-000000000001', 'DEL-FAST-A1-R1', 'Pick Rack X1-R1', 'rack', 350, 'active'),
    ('d2200003-0000-0000-0000-000000000002', v_org, v_wh_del, 'd2100003-0000-0000-0000-000000000002', 'DEL-BULK-A1-R1', 'Bulk Rack B1-R1', 'rack', 700, 'active'),
    ('d2200003-0000-0000-0000-000000000003', v_org, v_wh_del, 'd2100003-0000-0000-0000-000000000003', 'DEL-CONS-A1-R1', 'Consumables Rack S1-R1', 'rack', 300, 'active')
  ON CONFLICT (id) DO NOTHING;

  -- 2d. Shelves
  INSERT INTO public.locations (id, organization_id, warehouse_id, parent_location_id, location_code, location_name, location_type, capacity, status)
  VALUES
    ('d2300001-0000-0000-0000-000000000001', v_org, v_wh_mum, 'd2200001-0000-0000-0000-000000000001', 'MUM-GEN-A1-R1-S1',  'Shelf S1', 'shelf', 150, 'active'),
    ('d2300001-0000-0000-0000-000000000002', v_org, v_wh_mum, 'd2200001-0000-0000-0000-000000000002', 'MUM-COLD-A1-R1-S1', 'Cold Shelf S1', 'shelf', 150, 'active'),
    ('d2300001-0000-0000-0000-000000000003', v_org, v_wh_mum, 'd2200001-0000-0000-0000-000000000003', 'MUM-ELEC-A1-R1-S1', 'ESD Shelf S1', 'shelf', 120, 'active'),
    ('d2300001-0000-0000-0000-000000000004', v_org, v_wh_mum, 'd2200001-0000-0000-0000-000000000004', 'MUM-QUAR-A1-R1-S1', 'Quarantine Shelf S1', 'shelf', 120, 'active'),
    ('d2300002-0000-0000-0000-000000000001', v_org, v_wh_blr, 'd2200002-0000-0000-0000-000000000001', 'BLR-RAW-A1-R1-S1',  'Raw Shelf S1', 'shelf', 400, 'active'),
    ('d2300002-0000-0000-0000-000000000002', v_org, v_wh_blr, 'd2200002-0000-0000-0000-000000000002', 'BLR-FIN-A1-R1-S1',  'Finished Shelf S1', 'shelf', 200, 'active'),
    ('d2300002-0000-0000-0000-000000000003', v_org, v_wh_blr, 'd2200002-0000-0000-0000-000000000003', 'BLR-PKG-A1-R1-S1',  'Packaging Shelf S1', 'shelf', 400, 'active'),
    ('d2300002-0000-0000-0000-000000000004', v_org, v_wh_blr, 'd2200002-0000-0000-0000-000000000004', 'BLR-IND-A1-R1-S1',  'Industrial Shelf S1', 'shelf', 250, 'active'),
    ('d2300003-0000-0000-0000-000000000001', v_org, v_wh_del, 'd2200003-0000-0000-0000-000000000001', 'DEL-FAST-A1-R1-S1', 'Pick Shelf S1', 'shelf', 200, 'active'),
    ('d2300003-0000-0000-0000-000000000002', v_org, v_wh_del, 'd2200003-0000-0000-0000-000000000002', 'DEL-BULK-A1-R1-S1', 'Bulk Shelf S1', 'shelf', 500, 'active'),
    ('d2300003-0000-0000-0000-000000000003', v_org, v_wh_del, 'd2200003-0000-0000-0000-000000000003', 'DEL-CONS-A1-R1-S1', 'Consumables Shelf S1', 'shelf', 200, 'active')
  ON CONFLICT (id) DO NOTHING;

  -- 2e. Bins (mix of occupied, nearly full, low-stock, quarantine, and intentionally EMPTY bins)
  INSERT INTO public.locations (id, organization_id, warehouse_id, parent_location_id, location_code, location_name, location_type, capacity, status)
  VALUES
    -- Mumbai bins
    ('d2400001-0000-0000-0000-000000000001', v_org, v_wh_mum, 'd2300001-0000-0000-0000-000000000001', 'MUM-GEN-B01',  'Bin B01 (General)',        'bin', 120, 'active'),
    ('d2400001-0000-0000-0000-000000000002', v_org, v_wh_mum, 'd2300001-0000-0000-0000-000000000001', 'MUM-GEN-B02',  'Bin B02 (General)',        'bin', 100, 'active'),
    ('d2400001-0000-0000-0000-000000000003', v_org, v_wh_mum, 'd2300001-0000-0000-0000-000000000001', 'MUM-GEN-B03',  'Bin B03 (Empty Reserve)',  'bin', 100, 'active'),
    ('d2400001-0000-0000-0000-000000000004', v_org, v_wh_mum, 'd2300001-0000-0000-0000-000000000002', 'MUM-COLD-B01', 'Cold Bin B01',             'bin', 150, 'active'),
    ('d2400001-0000-0000-0000-000000000005', v_org, v_wh_mum, 'd2300001-0000-0000-0000-000000000002', 'MUM-COLD-B02', 'Cold Bin B02 (Nearly Full)','bin', 120, 'active'),
    ('d2400001-0000-0000-0000-000000000006', v_org, v_wh_mum, 'd2300001-0000-0000-0000-000000000003', 'MUM-ELEC-B01', 'ESD Bin B01',              'bin', 100, 'active'),
    ('d2400001-0000-0000-0000-000000000007', v_org, v_wh_mum, 'd2300001-0000-0000-0000-000000000003', 'MUM-ELEC-B02', 'ESD Bin B02',              'bin', 80,  'active'),
    ('d2400001-0000-0000-0000-000000000008', v_org, v_wh_mum, 'd2300001-0000-0000-0000-000000000004', 'MUM-QUAR-B01', 'Quarantine Bin Q01',       'bin', 100, 'active'),
    -- Bengaluru bins
    ('d2400002-0000-0000-0000-000000000001', v_org, v_wh_blr, 'd2300002-0000-0000-0000-000000000001', 'BLR-RAW-B01',  'Steel Pallet Bay R01',     'bin', 300, 'active'),
    ('d2400002-0000-0000-0000-000000000002', v_org, v_wh_blr, 'd2300002-0000-0000-0000-000000000001', 'BLR-RAW-B02',  'Resin Hopper Bay R02',     'bin', 250, 'active'),
    ('d2400002-0000-0000-0000-000000000003', v_org, v_wh_blr, 'd2300002-0000-0000-0000-000000000002', 'BLR-FIN-B01',  'Finished Goods Bay F01',   'bin', 120, 'active'),
    ('d2400002-0000-0000-0000-000000000004', v_org, v_wh_blr, 'd2300002-0000-0000-0000-000000000002', 'BLR-FIN-B02',  'Finished Bay F02 (Empty)', 'bin', 120, 'active'),
    ('d2400002-0000-0000-0000-000000000005', v_org, v_wh_blr, 'd2300002-0000-0000-0000-000000000003', 'BLR-PKG-B01',  'Carton Stack P01 (Over)',  'bin', 400, 'full'),
    ('d2400002-0000-0000-0000-000000000006', v_org, v_wh_blr, 'd2300002-0000-0000-0000-000000000004', 'BLR-IND-B01',  'Lubricant Cage I01',       'bin', 180, 'active'),
    ('d2400002-0000-0000-0000-000000000007', v_org, v_wh_blr, 'd2300002-0000-0000-0000-000000000004', 'BLR-IND-B02',  'Bearings & PPE Bin I02',   'bin', 150, 'active'),
    -- Delhi bins
    ('d2400003-0000-0000-0000-000000000001', v_org, v_wh_del, 'd2300003-0000-0000-0000-000000000001', 'DEL-FAST-B01', 'Express Bin X01',          'bin', 160, 'active'),
    ('d2400003-0000-0000-0000-000000000002', v_org, v_wh_del, 'd2300003-0000-0000-0000-000000000002', 'DEL-BULK-B01', 'Bulk Bay B01',             'bin', 350, 'active'),
    ('d2400003-0000-0000-0000-000000000003', v_org, v_wh_del, 'd2300003-0000-0000-0000-000000000003', 'DEL-CONS-B01', 'Consumables Bin S01',      'bin', 120, 'active'),
    ('d2400003-0000-0000-0000-000000000004', v_org, v_wh_del, 'd2300003-0000-0000-0000-000000000003', 'DEL-CONS-B02', 'Consumables Bin S02 (Empty)', 'bin', 120, 'active')
  ON CONFLICT (id) DO NOTHING;

  -- -----------------------------------------------------------------
  -- 3. Diverse Product Catalogue (21 SKUs across 7 categories)
  -- -----------------------------------------------------------------
  INSERT INTO public.products (id, organization_id, sku, name, category, description, unit_of_measurement, barcode, reorder_level, is_active, created_at)
  VALUES
    -- Raw Materials
    ('d3000000-0000-0000-0000-000000000001', v_org, 'RAW-SS304-01', 'Industrial Steel Sheet 304 (2mm)',   'Raw Materials',       'Tata Steel grade 304 brushed stainless sheet 1220x2440mm', 'sheet', '8901001000011', 60,  true, now() - interval '88 days'),
    ('d3000000-0000-0000-0000-000000000002', v_org, 'RAW-PPR-02',   'Polypropylene Resin Pellets (25kg)', 'Raw Materials',       'Reliance Polymers virgin PP copolymer pellets',            'bag',   '8901001000028', 40,  true, now() - interval '87 days'),
    ('d3000000-0000-0000-0000-000000000003', v_org, 'RAW-CUW-03',   'Enamelled Copper Winding Wire 18AWG','Raw Materials',       'Hindalco EC grade copper spool 10kg',                      'spool', '8901001000035', 25,  true, now() - interval '86 days'),
    -- Finished Goods
    ('d3000000-0000-0000-0000-000000000004', v_org, 'FIN-CHR-01',   'Ergonomic Mesh Office Chair',        'Finished Goods',      'Godrej Interio lumbar-support swivel chair',               'unit',  '8901002000018', 25,  true, now() - interval '85 days'),
    ('d3000000-0000-0000-0000-000000000005', v_org, 'FIN-RCK-02',   'Modular Steel Storage Rack 5-Tier',  'Finished Goods',      'Heavy-duty powder-coated boltless warehouse shelving',     'unit',  '8901002000025', 15,  true, now() - interval '84 days'),
    ('d3000000-0000-0000-0000-000000000006', v_org, 'FIN-PLT-03',   'Hydraulic Hand Pallet Truck 2.5T',   'Finished Goods',      'Nilkamal PU-wheel pallet jack 1150mm fork',                'unit',  '8901002000032', 8,   true, now() - interval '83 days'),
    -- Packaging Materials
    ('d3000000-0000-0000-0000-000000000007', v_org, 'PKG-BOX-01',   '5-Ply Corrugated Shipping Box',      'Packaging Materials', 'ITC Paperboards kraft carton 45x35x30cm',                  'box',   '8901003000015', 120, true, now() - interval '82 days'),
    ('d3000000-0000-0000-0000-000000000008', v_org, 'PKG-WRP-02',   'Stretch Wrap Film 500mm x 300m',     'Packaging Materials', '23-micron clear LLDPE pallet stretch film',                'roll',  '8901003000022', 40,  true, now() - interval '81 days'),
    ('d3000000-0000-0000-0000-000000000009', v_org, 'PKG-BBL-03',   'Kraft Bubble Mailer Pack (50 pcs)',  'Packaging Materials', 'Self-seal padded courier envelopes A4 size',               'pack',  '8901003000039', 30,  true, now() - interval '80 days'),
    -- Electronics
    ('d3000000-0000-0000-0000-000000000010', v_org, 'ELC-SCN-01',   'Industrial Barcode Scanner Pro',     'Electronics',         'Honeywell rugged 2D QR/barcode handheld scanner',          'unit',  '8901004000012', 45,  true, now() - interval '80 days'),
    ('d3000000-0000-0000-0000-000000000011', v_org, 'ELC-IOT-02',   'Smart IoT Temp-Humidity Sensor',     'Electronics',         'IP65 cold-chain BLE/LoRa data logger',                     'unit',  '8901004000029', 20,  true, now() - interval '78 days'),
    ('d3000000-0000-0000-0000-000000000012', v_org, 'ELC-UPS-03',   'Lithium-Ion UPS Battery Module',     'Electronics',         '48V 20Ah rackmount backup module',                         'unit',  '8901004000036', 12,  true, now() - interval '76 days'),
    -- Food & Perishable
    ('d3000000-0000-0000-0000-000000000013', v_org, 'FOD-ALM-01',   'Organic Almond Butter 500g',         'Food & Perishable',   'Cold-stored glass jar preservative-free spread',           'jar',   '8901005000019', 35,  true, now() - interval '75 days'),
    ('d3000000-0000-0000-0000-000000000014', v_org, 'FOD-OLV-02',   'Cold-Pressed Olive Oil 1L',          'Food & Perishable',   'Extra-virgin dark bottle ambient-cool oil',                'bottle','8901005000026', 30,  true, now() - interval '74 days'),
    ('d3000000-0000-0000-0000-000000000015', v_org, 'FOD-FRT-03',   'Freeze-Dried Fruit Mix Pouch 200g',  'Food & Perishable',   'Low-moisture vacuum-sealed snack pouch',                   'pouch', '8901005000033', 50,  true, now() - interval '72 days'),
    -- Industrial Supplies
    ('d3000000-0000-0000-0000-000000000016', v_org, 'IND-LUB-01',   'Synthetic Gear Lubricant 20L',       'Industrial Supplies', 'Castrol ISO VG 220 industrial gear oil drum',              'drum',  '8901006000016', 18,  true, now() - interval '70 days'),
    ('d3000000-0000-0000-0000-000000000017', v_org, 'IND-BRG-02',   'Precision Ball Bearing Set 6205',    'Industrial Supplies', 'SKF deep-groove sealed bearing kit (10 pcs)',              'set',   '8901006000023', 40,  true, now() - interval '69 days'),
    ('d3000000-0000-0000-0000-000000000018', v_org, 'IND-GLV-03',   'Nitrile Protective Gloves (Box 100)','Industrial Supplies', 'Powder-free chemical-resistant industrial gloves',         'box',   '8901006000030', 50,  true, now() - interval '68 days'),
    -- General Consumables
    ('d3000000-0000-0000-0000-000000000019', v_org, 'CON-LBL-01',   'Thermal Shipping Label Roll 4x6',    'General Consumables', 'Direct thermal 500 labels/roll barcode compatible',        'roll',  '8901007000013', 60,  true, now() - interval '65 days'),
    ('d3000000-0000-0000-0000-000000000020', v_org, 'CON-TPE-02',   'Heavy-Duty Packing Tape 48mm',       'General Consumables', 'BOPP acrylic high-tack sealing tape 65m',                  'roll',  '8901007000020', 80,  true, now() - interval '64 days'),
    ('d3000000-0000-0000-0000-000000000021', v_org, 'CON-MCR-03',   'Microfiber Warehouse Cloth Pack',    'General Consumables', 'Lint-free 40x40cm cleaning cloths (pack of 12)',           'pack',  '8901007000037', 25,  true, now() - interval '62 days')
  ON CONFLICT (id) DO NOTHING;

  -- Storage requirements per product (used by Warehouse Inventory Map compatibility checks)
  INSERT INTO public.product_storage_requirements (product_id, organization_id, min_temperature, max_temperature, min_humidity, max_humidity, light_sensitive, moisture_sensitive, fragile, handling_instructions, shelf_life_value, shelf_life_unit)
  VALUES
    ('d3000000-0000-0000-0000-000000000001', v_org, 5,  40, 10, 65, false, true,  false, 'Store flat on dry pallet racks; avoid condensation', NULL, NULL),
    ('d3000000-0000-0000-0000-000000000002', v_org, 10, 35, 10, 55, true,  true,  false, 'Keep bags sealed away from direct sunlight', 24, 'months'),
    ('d3000000-0000-0000-0000-000000000007', v_org, 10, 40, 20, 60, false, true,  false, 'Keep elevated off floor to prevent dampness', NULL, NULL),
    ('d3000000-0000-0000-0000-000000000010', v_org, 15, 30, 20, 55, false, true,  true,  'ESD-safe storage required; handle with care', 36, 'months'),
    ('d3000000-0000-0000-0000-000000000011', v_org, 10, 30, 15, 55, false, true,  true,  'Keep in ESD vault away from magnets', 36, 'months'),
    ('d3000000-0000-0000-0000-000000000012', v_org, 15, 25, 20, 60, false, true,  true,  'Store at 40-60% state of charge in cool dry vault', 36, 'months'),
    ('d3000000-0000-0000-0000-000000000013', v_org, 2,  8,  30, 65, true,  true,  true,  'Refrigerated 2-8C required; FEFO dispatch mandatory', 6, 'months'),
    ('d3000000-0000-0000-0000-000000000014', v_org, 10, 22, 30, 60, true,  false, true,  'Keep cool and dark; avoid heat sources', 12, 'months'),
    ('d3000000-0000-0000-0000-000000000015', v_org, 5,  24, 10, 45, true,  true,  false, 'Low humidity storage required to preserve crispness', 9, 'months'),
    ('d3000000-0000-0000-0000-000000000016', v_org, 5,  38, 10, 75, false, false, false, 'Keep drums upright with spill containment tray', 36, 'months'),
    ('d3000000-0000-0000-0000-000000000019', v_org, 15, 28, 25, 55, true,  true,  false, 'Avoid heat to prevent premature thermal darkening', 18, 'months')
  ON CONFLICT (product_id) DO NOTHING;

  -- -----------------------------------------------------------------
  -- 4. Batches (healthy, low-stock, expiring soon, expired, multi-batch)
  -- -----------------------------------------------------------------
  INSERT INTO public.batches (id, organization_id, product_id, batch_number, manufacturing_date, expiry_date, created_at)
  VALUES
    ('d4000000-0000-0000-0000-000000000001', v_org, 'd3000000-0000-0000-0000-000000000001', 'SS304-2609A', current_date - 85, NULL,               now() - interval '82 days'),
    ('d4000000-0000-0000-0000-000000000002', v_org, 'd3000000-0000-0000-0000-000000000002', 'PPR-2610A',   current_date - 70, current_date + 650, now() - interval '68 days'),
    ('d4000000-0000-0000-0000-000000000003', v_org, 'd3000000-0000-0000-0000-000000000003', 'CUW-2611A',   current_date - 40, NULL,               now() - interval '38 days'),
    ('d4000000-0000-0000-0000-000000000004', v_org, 'd3000000-0000-0000-0000-000000000004', 'CHR-2610A',   current_date - 60, NULL,               now() - interval '55 days'),
    ('d4000000-0000-0000-0000-000000000005', v_org, 'd3000000-0000-0000-0000-000000000005', 'RCK-2609A',   current_date - 75, NULL,               now() - interval '70 days'),
    ('d4000000-0000-0000-0000-000000000006', v_org, 'd3000000-0000-0000-0000-000000000006', 'PLT-2611A',   current_date - 35, NULL,               now() - interval '32 days'),
    ('d4000000-0000-0000-0000-000000000007', v_org, 'd3000000-0000-0000-0000-000000000007', 'BOX-2610A',   current_date - 65, NULL,               now() - interval '62 days'),
    ('d4000000-0000-0000-0000-000000000008', v_org, 'd3000000-0000-0000-0000-000000000007', 'BOX-2611B',   current_date - 30, NULL,               now() - interval '28 days'),
    ('d4000000-0000-0000-0000-000000000009', v_org, 'd3000000-0000-0000-0000-000000000008', 'WRP-2611A',   current_date - 25, NULL,               now() - interval '24 days'),
    ('d4000000-0000-0000-0000-000000000010', v_org, 'd3000000-0000-0000-0000-000000000009', 'BBL-2610A',   current_date - 50, NULL,               now() - interval '48 days'),
    -- Story 1: Barcode Scanner Pro (two batches, low remaining stock)
    ('d4000000-0000-0000-0000-000000000011', v_org, 'd3000000-0000-0000-0000-000000000010', 'SCN-2609A',   current_date - 84, current_date + 900, now() - interval '79 days'),
    ('d4000000-0000-0000-0000-000000000012', v_org, 'd3000000-0000-0000-0000-000000000010', 'SCN-2611B',   current_date - 32, current_date + 980, now() - interval '30 days'),
    ('d4000000-0000-0000-0000-000000000013', v_org, 'd3000000-0000-0000-0000-000000000011', 'IOT-2610A',   current_date - 55, current_date + 820, now() - interval '50 days'),
    ('d4000000-0000-0000-0000-000000000014', v_org, 'd3000000-0000-0000-0000-000000000012', 'UPS-2611A',   current_date - 29, current_date + 920, now() - interval '25 days'),
    -- Story 2: Almond Butter (expired in quarantine, expiring soon in cold, healthy newer batch)
    ('d4000000-0000-0000-0000-000000000015', v_org, 'd3000000-0000-0000-0000-000000000013', 'ALM-2605X',   current_date - 205, current_date - 18, now() - interval '80 days'),
    ('d4000000-0000-0000-0000-000000000016', v_org, 'd3000000-0000-0000-0000-000000000013', 'ALM-2607S',   current_date - 165, current_date + 16, now() - interval '60 days'),
    ('d4000000-0000-0000-0000-000000000017', v_org, 'd3000000-0000-0000-0000-000000000013', 'ALM-2611C',   current_date - 22,  current_date + 155,now() - interval '20 days'),
    ('d4000000-0000-0000-0000-000000000018', v_org, 'd3000000-0000-0000-0000-000000000014', 'OLV-2610A',   current_date - 90,  current_date + 275,now() - interval '55 days'),
    ('d4000000-0000-0000-0000-000000000019', v_org, 'd3000000-0000-0000-0000-000000000015', 'FRT-2608S',   current_date - 245, current_date + 22, now() - interval '50 days'),
    ('d4000000-0000-0000-0000-000000000020', v_org, 'd3000000-0000-0000-0000-000000000016', 'LUB-2610A',   current_date - 60,  current_date + 990,now() - interval '52 days'),
    ('d4000000-0000-0000-0000-000000000021', v_org, 'd3000000-0000-0000-0000-000000000017', 'BRG-2610A',   current_date - 48,  NULL,              now() - interval '44 days'),
    ('d4000000-0000-0000-0000-000000000022', v_org, 'd3000000-0000-0000-0000-000000000018', 'GLV-2611A',   current_date - 38,  current_date + 680,now() - interval '35 days'),
    -- Story 4: Thermal Label Roll (low stock in WH-MUM)
    ('d4000000-0000-0000-0000-000000000023', v_org, 'd3000000-0000-0000-0000-000000000019', 'LBL-2609A',   current_date - 70,  current_date + 460,now() - interval '63 days'),
    ('d4000000-0000-0000-0000-000000000024', v_org, 'd3000000-0000-0000-0000-000000000020', 'TPE-2610A',   current_date - 50,  NULL,              now() - interval '46 days'),
    ('d4000000-0000-0000-0000-000000000025', v_org, 'd3000000-0000-0000-0000-000000000021', 'MCR-2611A',   current_date - 28,  NULL,              now() - interval '26 days')
  ON CONFLICT (id) DO NOTHING;

  -- Expiry subsystem status rows
  INSERT INTO public.batch_expiry_status (batch_id, organization_id, expiry_date, status, days_remaining, computed_at, source_version)
  VALUES
    ('d4000000-0000-0000-0000-000000000015', v_org, current_date - 18,  'expired',       -18, now(), 'demo-1.0'),
    ('d4000000-0000-0000-0000-000000000016', v_org, current_date + 16,  'expiring_soon',  16, now(), 'demo-1.0'),
    ('d4000000-0000-0000-0000-000000000017', v_org, current_date + 155, 'ok',            155, now(), 'demo-1.0'),
    ('d4000000-0000-0000-0000-000000000018', v_org, current_date + 275, 'ok',            275, now(), 'demo-1.0'),
    ('d4000000-0000-0000-0000-000000000019', v_org, current_date + 22,  'expiring_soon',  22, now(), 'demo-1.0'),
    ('d4000000-0000-0000-0000-000000000023', v_org, current_date + 460, 'ok',            460, now(), 'demo-1.0')
  ON CONFLICT (batch_id) DO NOTHING;

  -- -----------------------------------------------------------------
  -- 5. Historical Stock Movements (85-day operational story, immutable ledger)
  --    stock_balances below are computed strictly from these rows!
  -- -----------------------------------------------------------------
  INSERT INTO public.stock_movements (
    id, organization_id, operation_id, product_id, batch_id, quantity,
    movement_type, source_location_id, destination_location_id,
    reference_type, reference_id, performed_by, reason, created_at
  )
  VALUES
    -- === Story 1: Industrial Barcode Scanner Pro ===
    ('d5000000-0000-0000-0000-000000000001', v_org, 'd5100000-0000-0000-0000-000000000001', 'd3000000-0000-0000-0000-000000000010', 'd4000000-0000-0000-0000-000000000011', 60,  'receipt',  NULL,                                   'd2400001-0000-0000-0000-000000000001', 'po',       'PO-2026-0812', v_actor, 'Initial receipt into Mumbai General staging', now() - interval '79 days'),
    ('d5000000-0000-0000-0000-000000000002', v_org, 'd5100000-0000-0000-0000-000000000002', 'd3000000-0000-0000-0000-000000000010', 'd4000000-0000-0000-0000-000000000011', 60,  'transfer', 'd2400001-0000-0000-0000-000000000001', 'd2400001-0000-0000-0000-000000000006', 'putaway',  'PUT-2609-11',  v_actor, 'Moved scanners to ESD Vault B01', now() - interval '77 days'),
    ('d5000000-0000-0000-0000-000000000003', v_org, 'd5100000-0000-0000-0000-000000000003', 'd3000000-0000-0000-0000-000000000010', 'd4000000-0000-0000-0000-000000000011', 42,  'dispatch', 'd2400001-0000-0000-0000-000000000006', NULL,                                   'shipment', 'DEMO-SHP-1001',v_actor, 'Dispatched to Pune regional rollout', now() - interval '49 days'),
    ('d5000000-0000-0000-0000-000000000004', v_org, 'd5100000-0000-0000-0000-000000000004', 'd3000000-0000-0000-0000-000000000010', 'd4000000-0000-0000-0000-000000000012', 30,  'receipt',  NULL,                                   'd2400001-0000-0000-0000-000000000006', 'po',       'PO-2026-1044', v_actor, 'Replenishment batch B received', now() - interval '30 days'),
    ('d5000000-0000-0000-0000-000000000005', v_org, 'd5100000-0000-0000-0000-000000000005', 'd3000000-0000-0000-0000-000000000010', 'd4000000-0000-0000-0000-000000000012', 20,  'dispatch', 'd2400001-0000-0000-0000-000000000006', NULL,                                   'shipment', 'DEMO-SHP-1002',v_actor, 'Dispatched to Surat fulfillment node', now() - interval '12 days'),

    -- === Story 2: Organic Almond Butter (Expired quarantined + Expiring soon + Healthy) ===
    ('d5000000-0000-0000-0000-000000000006', v_org, 'd5100000-0000-0000-0000-000000000006', 'd3000000-0000-0000-0000-000000000013', 'd4000000-0000-0000-0000-000000000015', 40,  'receipt',  NULL,                                   'd2400001-0000-0000-0000-000000000004', 'po',       'PO-2026-0701', v_actor, 'Cold-chain batch X received', now() - interval '80 days'),
    ('d5000000-0000-0000-0000-000000000007', v_org, 'd5100000-0000-0000-0000-000000000007', 'd3000000-0000-0000-0000-000000000013', 'd4000000-0000-0000-0000-000000000015', 22,  'dispatch', 'd2400001-0000-0000-0000-000000000004', NULL,                                   'shipment', 'DEMO-SHP-1001',v_actor, 'Outbound retail order', now() - interval '48 days'),
    ('d5000000-0000-0000-0000-000000000008', v_org, 'd5100000-0000-0000-0000-000000000008', 'd3000000-0000-0000-0000-000000000013', 'd4000000-0000-0000-0000-000000000015', 18,  'transfer', 'd2400001-0000-0000-0000-000000000004', 'd2400001-0000-0000-0000-000000000008', 'quarantine','QR-EXP-01',   v_actor, 'Expired batch isolated in Quarantine Q01', now() - interval '17 days'),
    ('d5000000-0000-0000-0000-000000000009', v_org, 'd5100000-0000-0000-0000-000000000009', 'd3000000-0000-0000-0000-000000000013', 'd4000000-0000-0000-0000-000000000016', 55,  'receipt',  NULL,                                   'd2400001-0000-0000-0000-000000000004', 'po',       'PO-2026-0899', v_actor, 'Cold-chain batch S received (FEFO priority)', now() - interval '60 days'),
    ('d5000000-0000-0000-0000-000000000010', v_org, 'd5100000-0000-0000-0000-000000000010', 'd3000000-0000-0000-0000-000000000013', 'd4000000-0000-0000-0000-000000000017', 96,  'receipt',  NULL,                                   'd2400001-0000-0000-0000-000000000005', 'po',       'PO-2026-1122', v_actor, 'Fresh seasonal lot placed in Cold Bin B02', now() - interval '20 days'),
    -- Olive Oil & Freeze-Dried Fruit
    ('d5000000-0000-0000-0000-000000000011', v_org, 'd5100000-0000-0000-0000-000000000011', 'd3000000-0000-0000-0000-000000000014', 'd4000000-0000-0000-0000-000000000018', 64,  'receipt',  NULL,                                   'd2400001-0000-0000-0000-000000000004', 'po',       'PO-2026-0915', v_actor, 'Olive oil stored in Cold Bin B01', now() - interval '55 days'),
    ('d5000000-0000-0000-0000-000000000012', v_org, 'd5100000-0000-0000-0000-000000000012', 'd3000000-0000-0000-0000-000000000015', 'd4000000-0000-0000-0000-000000000019', 80,  'receipt',  NULL,                                   'd2400001-0000-0000-0000-000000000002', 'po',       'PO-2026-0930', v_actor, 'Freeze-dried fruit staged in General B02', now() - interval '50 days'),

    -- === Electronics Vault (IoT Sensors & UPS Batteries) ===
    ('d5000000-0000-0000-0000-000000000013', v_org, 'd5100000-0000-0000-0000-000000000013', 'd3000000-0000-0000-0000-000000000011', 'd4000000-0000-0000-0000-000000000013', 48,  'receipt',  NULL,                                   'd2400001-0000-0000-0000-000000000006', 'po',       'PO-2026-0950', v_actor, 'Cold-chain IoT loggers received', now() - interval '50 days'),
    ('d5000000-0000-0000-0000-000000000014', v_org, 'd5100000-0000-0000-0000-000000000014', 'd3000000-0000-0000-0000-000000000012', 'd4000000-0000-0000-0000-000000000014', 28,  'receipt',  NULL,                                   'd2400001-0000-0000-0000-000000000007', 'po',       'PO-2026-1099', v_actor, 'UPS battery modules stored in ESD B02', now() - interval '25 days'),

    -- === Bengaluru Raw Materials, Finished Goods, Packaging (Overstock!), Industrial ===
    ('d5000000-0000-0000-0000-000000000015', v_org, 'd5100000-0000-0000-0000-000000000015', 'd3000000-0000-0000-0000-000000000001', 'd4000000-0000-0000-0000-000000000001', 240, 'receipt',  NULL,                                   'd2400002-0000-0000-0000-000000000001', 'po',       'PO-2026-0802', v_actor, 'Stainless sheets received at BLR yard', now() - interval '82 days'),
    ('d5000000-0000-0000-0000-000000000016', v_org, 'd5100000-0000-0000-0000-000000000016', 'd3000000-0000-0000-0000-000000000001', 'd4000000-0000-0000-0000-000000000001', 55,  'dispatch', 'd2400002-0000-0000-0000-000000000001', NULL,                                   'shipment', 'DEMO-SHP-1003',v_actor, 'Sent to Chennai fabrication plant', now() - interval '35 days'),
    ('d5000000-0000-0000-0000-000000000017', v_org, 'd5100000-0000-0000-0000-000000000017', 'd3000000-0000-0000-0000-000000000002', 'd4000000-0000-0000-0000-000000000002', 175, 'receipt',  NULL,                                   'd2400002-0000-0000-0000-000000000002', 'po',       'PO-2026-0875', v_actor, 'Resin pellets staged in Hopper Bay R02', now() - interval '68 days'),
    ('d5000000-0000-0000-0000-000000000018', v_org, 'd5100000-0000-0000-0000-000000000018', 'd3000000-0000-0000-0000-000000000003', 'd4000000-0000-0000-0000-000000000003', 62,  'receipt',  NULL,                                   'd2400002-0000-0000-0000-000000000002', 'po',       'PO-2026-1010', v_actor, 'Copper winding spools stocked', now() - interval '38 days'),
    ('d5000000-0000-0000-0000-000000000019', v_org, 'd5100000-0000-0000-0000-000000000019', 'd3000000-0000-0000-0000-000000000004', 'd4000000-0000-0000-0000-000000000004', 72,  'receipt',  NULL,                                   'd2400002-0000-0000-0000-000000000003', 'po',       'PO-2026-0920', v_actor, 'Office chairs assembled & put away', now() - interval '55 days'),
    ('d5000000-0000-0000-0000-000000000020', v_org, 'd5100000-0000-0000-0000-000000000020', 'd3000000-0000-0000-0000-000000000005', 'd4000000-0000-0000-0000-000000000005', 38,  'receipt',  NULL,                                   'd2400002-0000-0000-0000-000000000003', 'po',       'PO-2026-0860', v_actor, 'Storage racks staged in Finished F01', now() - interval '70 days'),
    ('d5000000-0000-0000-0000-000000000021', v_org, 'd5100000-0000-0000-0000-000000000021', 'd3000000-0000-0000-0000-000000000006', 'd4000000-0000-0000-0000-000000000006', 14,  'receipt',  NULL,                                   'd2400002-0000-0000-0000-000000000006', 'po',       'PO-2026-1033', v_actor, 'Pallet trucks delivered to BLR', now() - interval '32 days'),
    -- Story 3: 5-Ply Shipping Boxes (Overstock across BLR and DEL!)
    ('d5000000-0000-0000-0000-000000000022', v_org, 'd5100000-0000-0000-0000-000000000022', 'd3000000-0000-0000-0000-000000000007', 'd4000000-0000-0000-0000-000000000007', 260, 'receipt',  NULL,                                   'd2400002-0000-0000-0000-000000000005', 'po',       'PO-2026-0891', v_actor, 'Bulk carton delivery batch A', now() - interval '62 days'),
    ('d5000000-0000-0000-0000-000000000023', v_org, 'd5100000-0000-0000-0000-000000000023', 'd3000000-0000-0000-0000-000000000007', 'd4000000-0000-0000-0000-000000000008', 220, 'receipt',  NULL,                                   'd2400002-0000-0000-0000-000000000005', 'po',       'PO-2026-1055', v_actor, 'Bulk carton delivery batch B (overstock)', now() - interval '28 days'),
    ('d5000000-0000-0000-0000-000000000024', v_org, 'd5100000-0000-0000-0000-000000000024', 'd3000000-0000-0000-0000-000000000007', 'd4000000-0000-0000-0000-000000000008', 110, 'transfer', 'd2400002-0000-0000-0000-000000000005', 'd2400003-0000-0000-0000-000000000002', 'transfer', 'TRF-2611-04',  v_actor, 'Inter-warehouse rebalance to Delhi NCR', now() - interval '15 days'),
    ('d5000000-0000-0000-0000-000000000025', v_org, 'd5100000-0000-0000-0000-000000000025', 'd3000000-0000-0000-0000-000000000008', 'd4000000-0000-0000-0000-000000000009', 95,  'receipt',  NULL,                                   'd2400003-0000-0000-0000-000000000002', 'po',       'PO-2026-1102', v_actor, 'Stretch wrap received at Delhi Bulk', now() - interval '24 days'),
    ('d5000000-0000-0000-0000-000000000026', v_org, 'd5100000-0000-0000-0000-000000000026', 'd3000000-0000-0000-0000-000000000009', 'd4000000-0000-0000-0000-000000000010', 84,  'receipt',  NULL,                                   'd2400003-0000-0000-0000-000000000001', 'po',       'PO-2026-0960', v_actor, 'Bubble mailers stocked at DEL Express', now() - interval '48 days'),
    ('d5000000-0000-0000-0000-000000000027', v_org, 'd5100000-0000-0000-0000-000000000027', 'd3000000-0000-0000-0000-000000000016', 'd4000000-0000-0000-0000-000000000020', 48,  'receipt',  NULL,                                   'd2400002-0000-0000-0000-000000000006', 'po',       'PO-2026-0942', v_actor, 'Gear oil drums stored with containment', now() - interval '52 days'),
    ('d5000000-0000-0000-0000-000000000028', v_org, 'd5100000-0000-0000-0000-000000000028', 'd3000000-0000-0000-0000-000000000017', 'd4000000-0000-0000-0000-000000000021', 90,  'receipt',  NULL,                                   'd2400002-0000-0000-0000-000000000007', 'po',       'PO-2026-0977', v_actor, 'Ball bearing sets put away in I02', now() - interval '44 days'),
    ('d5000000-0000-0000-0000-000000000029', v_org, 'd5100000-0000-0000-0000-000000000029', 'd3000000-0000-0000-0000-000000000018', 'd4000000-0000-0000-0000-000000000022', 110, 'receipt',  NULL,                                   'd2400002-0000-0000-0000-000000000007', 'po',       'PO-2026-1018', v_actor, 'Nitrile gloves stocked at BLR', now() - interval '35 days'),
    ('d5000000-0000-0000-0000-000000000030', v_org, 'd5100000-0000-0000-0000-000000000030', 'd3000000-0000-0000-0000-000000000018', 'd4000000-0000-0000-0000-000000000022', 2,   'damage',   'd2400002-0000-0000-0000-000000000007', NULL,                                   'discrepancy','DISC-2612-01',v_actor, 'Two torn boxes written off during cycle count', now() - interval '9 days'),

    -- === Story 4: Thermal Label Roll (Low stock triggering shortage token!) ===
    ('d5000000-0000-0000-0000-000000000031', v_org, 'd5100000-0000-0000-0000-000000000031', 'd3000000-0000-0000-0000-000000000019', 'd4000000-0000-0000-0000-000000000023', 90,  'receipt',  NULL,                                   'd2400001-0000-0000-0000-000000000001', 'po',       'PO-2026-0880', v_actor, 'Initial label roll supply received', now() - interval '63 days'),
    ('d5000000-0000-0000-0000-000000000032', v_org, 'd5100000-0000-0000-0000-000000000032', 'd3000000-0000-0000-0000-000000000019', 'd4000000-0000-0000-0000-000000000023', 68,  'dispatch', 'd2400001-0000-0000-0000-000000000001', NULL,                                   'shipment', 'DEMO-SHP-1002',v_actor, 'High dispatch consumption left low stock (22)', now() - interval '8 days'),
    ('d5000000-0000-0000-0000-000000000033', v_org, 'd5100000-0000-0000-0000-000000000033', 'd3000000-0000-0000-0000-000000000020', 'd4000000-0000-0000-0000-000000000024', 105, 'receipt',  NULL,                                   'd2400003-0000-0000-0000-000000000003', 'po',       'PO-2026-0965', v_actor, 'Packing tape stocked at DEL Consumables', now() - interval '46 days'),
    ('d5000000-0000-0000-0000-000000000034', v_org, 'd5100000-0000-0000-0000-000000000034', 'd3000000-0000-0000-0000-000000000021', 'd4000000-0000-0000-0000-000000000025', 56,  'receipt',  NULL,                                   'd2400003-0000-0000-0000-000000000003', 'po',       'PO-2026-1091', v_actor, 'Microfiber cloth packs stocked at DEL', now() - interval '26 days'),
    ('d5000000-0000-0000-0000-000000000035', v_org, 'd5100000-0000-0000-0000-000000000035', 'd3000000-0000-0000-0000-000000000019', 'd4000000-0000-0000-0000-000000000023', -2,  'adjustment','d2400001-0000-0000-0000-000000000001',NULL,                                   'cycle_count','CC-2612-09', v_actor, 'Cycle count shrinkage correction (-2 rolls)', now() - interval '3 days')
  ON CONFLICT (id) DO NOTHING;

  -- -----------------------------------------------------------------
  -- 6. Ledger-Derived Stock Balances (guaranteed reconciliation!)
  -- -----------------------------------------------------------------
  WITH ledger AS (
    SELECT
      m.organization_id,
      l.warehouse_id,
      m.destination_location_id AS location_id,
      m.product_id,
      m.batch_id,
      m.quantity AS delta
    FROM public.stock_movements m
    JOIN public.locations l ON l.id = m.destination_location_id
    WHERE m.organization_id = v_org
      AND m.destination_location_id IS NOT NULL
    UNION ALL
    SELECT
      m.organization_id,
      l.warehouse_id,
      m.source_location_id AS location_id,
      m.product_id,
      m.batch_id,
      CASE
        WHEN m.movement_type IN ('adjustment', 'correction') THEN m.quantity
        ELSE -m.quantity
      END AS delta
    FROM public.stock_movements m
    JOIN public.locations l ON l.id = m.source_location_id
    WHERE m.organization_id = v_org
      AND m.source_location_id IS NOT NULL
  ),
  net_balances AS (
    SELECT
      organization_id,
      warehouse_id,
      location_id,
      product_id,
      batch_id,
      SUM(delta) AS qty_on_hand
    FROM ledger
    GROUP BY organization_id, warehouse_id, location_id, product_id, batch_id
    HAVING SUM(delta) > 0
  )
  INSERT INTO public.stock_balances (
    organization_id, warehouse_id, location_id, product_id, batch_id, quantity_on_hand, quantity_reserved
  )
  SELECT organization_id, warehouse_id, location_id, product_id, batch_id, qty_on_hand, 0
  FROM net_balances
  ON CONFLICT (location_id, batch_id) DO NOTHING;

  -- -----------------------------------------------------------------
  -- 7. Product Conditions & Manual Location Inspections
  -- -----------------------------------------------------------------
  INSERT INTO public.product_conditions (id, organization_id, product_id, batch_id, location_id, condition, quantity_affected, source, notes, reported_by, observed_at)
  VALUES
    ('d6000000-0000-0000-0000-000000000001', v_org, 'd3000000-0000-0000-0000-000000000013', 'd4000000-0000-0000-0000-000000000015', 'd2400001-0000-0000-0000-000000000008', 'quarantined',         18, 'inspection', 'Expired batch isolated awaiting certified disposal', v_actor, now() - interval '17 days'),
    ('d6000000-0000-0000-0000-000000000002', v_org, 'd3000000-0000-0000-0000-000000000013', 'd4000000-0000-0000-0000-000000000016', 'd2400001-0000-0000-0000-000000000004', 'requires_inspection', 55, 'manual',     'Approaching expiry (16d); verify seal before FEFO pick', v_actor, now() - interval '4 days'),
    ('d6000000-0000-0000-0000-000000000003', v_org, 'd3000000-0000-0000-0000-000000000018', 'd4000000-0000-0000-0000-000000000022', 'd2400002-0000-0000-0000-000000000007', 'damaged',              2, 'manual',     'Outer cartons crushed during unloading; written off', v_actor, now() - interval '9 days'),
    ('d6000000-0000-0000-0000-000000000004', v_org, 'd3000000-0000-0000-0000-000000000010', 'd4000000-0000-0000-0000-000000000012', 'd2400001-0000-0000-0000-000000000006', 'normal',              10, 'manual',     'ESD grounding strap & packaging intact', v_actor, now() - interval '2 days')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.location_inspections (id, organization_id, location_id, source, temperature_c, humidity_pct, visual_status, notes, inspected_by, observed_at)
  VALUES
    ('d6100000-0000-0000-0000-000000000001', v_org, 'd2400001-0000-0000-0000-000000000004', 'manual', 6.2,  52.0, 'ok',        'Cold Bin B01 within 2-8C target range', v_actor, now() - interval '1 day'),
    ('d6100000-0000-0000-0000-000000000002', v_org, 'd2400001-0000-0000-0000-000000000005', 'manual', 9.4,  61.5, 'attention', 'Door left ajar briefly during restock; re-check in 2h', v_actor, now() - interval '6 hours'),
    ('d6100000-0000-0000-0000-000000000003', v_org, 'd2400001-0000-0000-0000-000000000006', 'manual', 23.1, 44.0, 'ok',        'ESD vault mat continuity tested OK', v_actor, now() - interval '2 days'),
    ('d6100000-0000-0000-0000-000000000004', v_org, 'd2400002-0000-0000-0000-000000000005', 'manual', 27.5, 58.0, 'attention', 'High carton stack near ceiling clearance; overstocked', v_actor, now() - interval '18 hours'),
    ('d6100000-0000-0000-0000-000000000005', v_org, 'd2400001-0000-0000-0000-000000000002', 'manual', 28.4, 62.0, 'exposure',  'Warm ambient reading; verify moisture-sensitive pouches', v_actor, now() - interval '14 hours')
  ON CONFLICT (id) DO NOTHING;

  -- -----------------------------------------------------------------
  -- 8. Vehicles, Shipments, Items, Allocations & Simulated Tracking
  -- -----------------------------------------------------------------
  INSERT INTO public.vehicles (id, organization_id, vehicle_number, vehicle_type, capacity, operational_status)
  VALUES
    ('d7000000-0000-0000-0000-000000000001', v_org, 'MH-04-SS-4101', 'Reefer Truck',   5000, 'in_transit'),
    ('d7000000-0000-0000-0000-000000000002', v_org, 'KA-01-SS-2208', 'Heavy Cargo',   12000, 'assigned'),
    ('d7000000-0000-0000-0000-000000000003', v_org, 'HR-26-SS-8814', 'Box Van',        3500, 'available'),
    ('d7000000-0000-0000-0000-000000000004', v_org, 'MH-12-SS-9902', 'Medium Truck',   7000, 'maintenance')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.shipments (
    id, organization_id, warehouse_id, vehicle_id, shipment_number,
    destination_address, destination_latitude, destination_longitude,
    shipment_status, scheduled_dispatch, actual_dispatch, delivered_at, created_by, created_at
  )
  VALUES
    ('d7100000-0000-0000-0000-000000000001', v_org, v_wh_mum, 'd7000000-0000-0000-0000-000000000001', 'DEMO-SHP-1001', 'Pune Wakad Distribution Point, MH', 18.5987, 73.7688, 'delivered',  now() - interval '49 days', now() - interval '49 days', now() - interval '48 days', v_actor, now() - interval '51 days'),
    ('d7100000-0000-0000-0000-000000000002', v_org, v_wh_mum, 'd7000000-0000-0000-0000-000000000001', 'DEMO-SHP-1002', 'Surat Textile Park Hub, GJ',        21.1702, 72.8311, 'in_transit', now() - interval '1 day',   now() - interval '12 hours', NULL,                     v_actor, now() - interval '2 days'),
    ('d7100000-0000-0000-0000-000000000003', v_org, v_wh_blr, 'd7000000-0000-0000-0000-000000000002', 'DEMO-SHP-1003', 'Chennai Guindy Industrial Hub, TN', 13.0067, 80.2206, 'assigned',   now() + interval '1 day',   NULL,                        NULL,                     v_actor, now() - interval '2 days'),
    ('d7100000-0000-0000-0000-000000000004', v_org, v_wh_del, NULL,                                   'DEMO-SHP-1004', 'Jaipur Sitapura Zone, RJ',          26.7848, 75.8342, 'ready',      now() + interval '2 days',  NULL,                        NULL,                     v_actor, now() - interval '1 day'),
    ('d7100000-0000-0000-0000-000000000005', v_org, v_wh_blr, NULL,                                   'DEMO-SHP-1005', 'Hyderabad Madhapur Depot, TS',      17.4483, 78.3915, 'draft',      now() + interval '4 days',  NULL,                        NULL,                     v_actor, now() - interval '8 hours')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.shipment_items (id, organization_id, shipment_id, product_id, batch_id, quantity)
  VALUES
    ('d7200000-0000-0000-0000-000000000001', v_org, 'd7100000-0000-0000-0000-000000000002', 'd3000000-0000-0000-0000-000000000013', 'd4000000-0000-0000-0000-000000000016', 10),
    ('d7200000-0000-0000-0000-000000000002', v_org, 'd7100000-0000-0000-0000-000000000003', 'd3000000-0000-0000-0000-000000000001', 'd4000000-0000-0000-0000-000000000001', 20),
    ('d7200000-0000-0000-0000-000000000003', v_org, 'd7100000-0000-0000-0000-000000000004', 'd3000000-0000-0000-0000-000000000007', 'd4000000-0000-0000-0000-000000000008', 30)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.shipment_allocations (id, organization_id, shipment_id, shipment_item_id, location_id, batch_id, quantity, released)
  VALUES
    ('d7300000-0000-0000-0000-000000000001', v_org, 'd7100000-0000-0000-0000-000000000003', 'd7200000-0000-0000-0000-000000000002', 'd2400002-0000-0000-0000-000000000001', 'd4000000-0000-0000-0000-000000000001', 20, false),
    ('d7300000-0000-0000-0000-000000000002', v_org, 'd7100000-0000-0000-0000-000000000004', 'd7200000-0000-0000-0000-000000000003', 'd2400003-0000-0000-0000-000000000002', 'd4000000-0000-0000-0000-000000000008', 30, false)
  ON CONFLICT (id) DO NOTHING;

  -- Sync reserved stock strictly from unreleased allocations
  UPDATE public.stock_balances sb
  SET quantity_reserved = COALESCE(a.res_qty, 0)
  FROM (
    SELECT location_id, batch_id, SUM(quantity) AS res_qty
    FROM public.shipment_allocations
    WHERE organization_id = v_org AND released = false
    GROUP BY location_id, batch_id
  ) a
  WHERE sb.organization_id = v_org
    AND sb.location_id = a.location_id
    AND sb.batch_id = a.batch_id
    AND a.res_qty <= sb.quantity_on_hand;

  INSERT INTO public.shipment_status_history (id, organization_id, shipment_id, from_status, to_status, changed_by, note, created_at)
  VALUES
    ('d7400000-0000-0000-0000-000000000001', v_org, 'd7100000-0000-0000-0000-000000000002', NULL,         'draft',      v_actor, 'Order created for Surat hub', now() - interval '2 days'),
    ('d7400000-0000-0000-0000-000000000002', v_org, 'd7100000-0000-0000-0000-000000000002', 'draft',      'ready',      v_actor, 'FEFO cold batch picked and packed', now() - interval '36 hours'),
    ('d7400000-0000-0000-0000-000000000003', v_org, 'd7100000-0000-0000-0000-000000000002', 'ready',      'assigned',   v_actor, 'Assigned reefer truck MH-04-SS-4101', now() - interval '24 hours'),
    ('d7400000-0000-0000-0000-000000000004', v_org, 'd7100000-0000-0000-0000-000000000002', 'assigned',   'dispatched', v_actor, 'Departed Bhiwandi gate 3', now() - interval '12 hours'),
    ('d7400000-0000-0000-0000-000000000005', v_org, 'd7100000-0000-0000-0000-000000000002', 'dispatched', 'in_transit', v_actor, 'Crossing NH-48 near Valsad (simulated)', now() - interval '4 hours')
  ON CONFLICT (id) DO NOTHING;

  -- Simulated GPS current position & history (explicitly tagged source = 'simulated')
  INSERT INTO public.vehicle_current_locations (vehicle_id, organization_id, shipment_id, latitude, longitude, accuracy, source, recorded_at, received_at)
  VALUES
    ('d7000000-0000-0000-0000-000000000001', v_org, 'd7100000-0000-0000-0000-000000000002', 20.5992, 72.9342, 18.0, 'simulated', now() - interval '15 minutes', now() - interval '15 minutes'),
    ('d7000000-0000-0000-0000-000000000002', v_org, 'd7100000-0000-0000-0000-000000000003', 12.8456, 77.6603, 12.0, 'simulated', now() - interval '25 minutes', now() - interval '25 minutes')
  ON CONFLICT (vehicle_id) DO NOTHING;

  INSERT INTO public.tracking_events (id, organization_id, vehicle_id, shipment_id, latitude, longitude, accuracy, source, event_identifier, recorded_at)
  VALUES
    ('d7500000-0000-0000-0000-000000000001', v_org, 'd7000000-0000-0000-0000-000000000001', 'd7100000-0000-0000-0000-000000000002', 19.2966, 73.0631, 15.0, 'simulated', 'demo-trk-001', now() - interval '12 hours'),
    ('d7500000-0000-0000-0000-000000000002', v_org, 'd7000000-0000-0000-0000-000000000001', 'd7100000-0000-0000-0000-000000000002', 19.9975, 72.9050, 20.0, 'simulated', 'demo-trk-002', now() - interval '6 hours'),
    ('d7500000-0000-0000-0000-000000000003', v_org, 'd7000000-0000-0000-0000-000000000001', 'd7100000-0000-0000-0000-000000000002', 20.5992, 72.9342, 18.0, 'simulated', 'demo-trk-003', now() - interval '15 minutes')
  ON CONFLICT (vehicle_id, event_identifier) DO NOTHING;

  -- -----------------------------------------------------------------
  -- 9. Expected Receipts
  -- -----------------------------------------------------------------
  INSERT INTO public.expected_receipts (id, organization_id, warehouse_id, product_id, batch_id, quantity, status, expected_at)
  VALUES
    ('d8000000-0000-0000-0000-000000000001', v_org, v_wh_mum, 'd3000000-0000-0000-0000-000000000019', 'd4000000-0000-0000-0000-000000000023', 100, 'expected', now() + interval '2 days'),
    ('d8000000-0000-0000-0000-000000000002', v_org, v_wh_mum, 'd3000000-0000-0000-0000-000000000010', 'd4000000-0000-0000-0000-000000000012',  50, 'expected', now() + interval '3 days'),
    ('d8000000-0000-0000-0000-000000000003', v_org, v_wh_blr, 'd3000000-0000-0000-0000-000000000001', 'd4000000-0000-0000-0000-000000000001', 240, 'received', now() - interval '82 days')
  ON CONFLICT (id) DO NOTHING;

  -- -----------------------------------------------------------------
  -- 10. Operational Requests & Tokens (Receiving, Dispatch, Shortage, Discrepancy)
  -- -----------------------------------------------------------------
  INSERT INTO public.operational_requests (
    id, organization_id, token_code, category, status, priority, title, reference_number,
    requesting_department, requested_by, assigned_to, warehouse_id, linked_shipment_id,
    destination_or_supplier, required_date, reason, handling_notes,
    carrier_name, transport_mode, tracking_reference, resolution_notes, completed_at, created_at
  )
  VALUES
    ('d9000000-0000-0000-0000-000000000001', v_org, 'TKN-RCV-1011', 'receiving', 'submitted',          'normal', 'Incoming HoneyWell Scanner Restock',   'PO-2026-1201', 'Inventory', v_actor, v_actor, v_wh_mum, NULL,                                   'Honeywell Sensing India',  current_date + 3, 'Replenish ESD Vault after regional rollout', 'ESD-safe dock bay 2', 'BlueDart Cargo', 'Road', 'BD-994821', NULL, NULL, now() - interval '2 days'),
    ('d9000000-0000-0000-0000-000000000002', v_org, 'TKN-RCV-1012', 'receiving', 'approved',           'high',   'Approved Label Rolls Delivery',        'PO-2026-1204', 'Inventory', v_actor, v_actor, v_wh_mum, NULL,                                   'Avery Dennison India',     current_date + 2, 'Critical consumable replenishment',          'Keep dry',            'Delhivery Freight','Road','DLV-44109', NULL, NULL, now() - interval '3 days'),
    ('d9000000-0000-0000-0000-000000000003', v_org, 'TKN-RCV-1013', 'receiving', 'partially_received', 'high',   'Partial Receipt: Nitrile Gloves',      'PO-2026-1188', 'Inventory', v_actor, v_actor, v_wh_blr, NULL,                                   'Ansell Safety Supplies',   current_date - 1, '80 of 100 boxes received; 20 backordered',   'Inspect crushed lids','TCI Express',    'Road', 'TCI-78211', 'Balance 20 expected next week', NULL, now() - interval '5 days'),
    ('d9000000-0000-0000-0000-000000000004', v_org, 'TKN-DSP-3021', 'dispatch',  'under_review',       'urgent', 'Chennai Steel Fabrication Dispatch',   'SO-2026-5011', 'Logistics', v_actor, v_actor, v_wh_blr, 'd7100000-0000-0000-0000-000000000003', 'Chennai Guindy Hub, TN',   current_date + 1, 'Urgent customer production run',             'Flatbed strapping',   'VRL Logistics',  'Road', 'VRL-66320', NULL, NULL, now() - interval '18 hours'),
    ('d9000000-0000-0000-0000-000000000005', v_org, 'TKN-DSP-3022', 'dispatch',  'submitted',          'normal', 'Jaipur Packaging Restock Dispatch',    'SO-2026-5014', 'Logistics', v_actor, v_actor, v_wh_del, 'd7100000-0000-0000-0000-000000000004', 'Jaipur Sitapura Zone, RJ', current_date + 2, 'Regional carton buffer transfer',            'Keep pallet dry',     'Internal Fleet', 'Road', 'SS-INT-04', NULL, NULL, now() - interval '10 hours'),
    ('d9000000-0000-0000-0000-000000000006', v_org, 'TKN-SHRT-2041','shortage',  'approved',           'urgent', 'Low Stock: Thermal Shipping Labels',   'ALT-LBL-2612', 'Inventory', v_actor, v_actor, v_wh_mum, NULL,                                   'Avery Dennison India',     current_date + 2, 'On-hand (20) well below reorder level (60)', 'Linked to TKN-RCV-1012', NULL, NULL, NULL, 'Approved emergency PO', NULL, now() - interval '4 days'),
    ('d9000000-0000-0000-0000-000000000007', v_org, 'TKN-SHRT-2042','shortage',  'submitted',          'high',   'Low Stock: Barcode Scanner Pro',       'ALT-SCN-2612', 'Inventory', v_actor, v_actor, v_wh_mum, NULL,                                   'Honeywell Sensing India',  current_date + 5, 'On-hand (28) below reorder threshold (45)',  'ESD vault only',      NULL, NULL, NULL, NULL, NULL, now() - interval '2 days'),
    ('d9000000-0000-0000-0000-000000000008', v_org, 'TKN-SHRT-2043','shortage',  'under_review',       'normal', 'Discrepancy: Cycle Count Label -2',    'CC-2612-09',   'Inventory', v_actor, v_actor, v_wh_mum, NULL,                                   'Internal Audit',           current_date + 4, 'Physical count 2 rolls short of book qty',   'Verify dock CCTV',    NULL, NULL, NULL, NULL, NULL, now() - interval '3 days'),
    ('d9000000-0000-0000-0000-000000000009', v_org, 'TKN-RCV-1014', 'receiving', 'closed',             'normal', 'Completed: Olive Oil Cold Intake',     'PO-2026-0915', 'Inventory', v_actor, v_actor, v_wh_mum, NULL,                                   'Borges India',             current_date - 55,'Seasonal stock fully received & binned',     'Verified seal',       'SafeExpress',    'Road', 'SFX-11290', 'All 64 bottles binned in Cold B01', now() - interval '55 days', now() - interval '57 days'),
    ('d9000000-0000-0000-0000-000000000010', v_org, 'TKN-DSP-3023', 'dispatch',  'closed',             'normal', 'Completed: Pune Scanner Rollout',      'SO-2026-4810', 'Logistics', v_actor, v_actor, v_wh_mum, 'd7100000-0000-0000-0000-000000000001', 'Pune Wakad Node, MH',      current_date - 48,'Delivered on time with signed POD',           'Fragile ESD',         'Internal Fleet', 'Road', 'SS-INT-01', 'POD signed at Wakad dock', now() - interval '48 days', now() - interval '51 days')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.request_items (id, request_id, product_id, batch_id, sku_snapshot, product_name_snapshot, requested_qty, actual_qty, damaged_qty, notes)
  VALUES
    ('d9100000-0000-0000-0000-000000000001', 'd9000000-0000-0000-0000-000000000001', 'd3000000-0000-0000-0000-000000000010', 'd4000000-0000-0000-0000-000000000012', 'ELC-SCN-01', 'Industrial Barcode Scanner Pro',      50, NULL, 0, 'Awaiting dock arrival'),
    ('d9100000-0000-0000-0000-000000000002', 'd9000000-0000-0000-0000-000000000002', 'd3000000-0000-0000-0000-000000000019', 'd4000000-0000-0000-0000-000000000023', 'CON-LBL-01', 'Thermal Shipping Label Roll 4x6',    100, NULL, 0, 'Expedited delivery approved'),
    ('d9100000-0000-0000-0000-000000000003', 'd9000000-0000-0000-0000-000000000003', 'd3000000-0000-0000-0000-000000000018', 'd4000000-0000-0000-0000-000000000022', 'IND-GLV-03', 'Nitrile Protective Gloves (Box 100)',100, 80,   2, '20 boxes backordered; 2 outer cartons crushed'),
    ('d9100000-0000-0000-0000-000000000004', 'd9000000-0000-0000-0000-000000000004', 'd3000000-0000-0000-0000-000000000001', 'd4000000-0000-0000-0000-000000000001', 'RAW-SS304-01','Industrial Steel Sheet 304 (2mm)',   20, NULL, 0, 'Reserved in BLR-RAW-B01'),
    ('d9100000-0000-0000-0000-000000000005', 'd9000000-0000-0000-0000-000000000006', 'd3000000-0000-0000-0000-000000000019', 'd4000000-0000-0000-0000-000000000023', 'CON-LBL-01', 'Thermal Shipping Label Roll 4x6',    100, NULL, 0, 'Replenishment target 120 rolls'),
    ('d9100000-0000-0000-0000-000000000006', 'd9000000-0000-0000-0000-000000000007', 'd3000000-0000-0000-0000-000000000010', 'd4000000-0000-0000-0000-000000000012', 'ELC-SCN-01', 'Industrial Barcode Scanner Pro',      50, NULL, 0, 'Restock above 45-unit threshold')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.request_comments (id, request_id, author_id, body, created_at)
  VALUES
    ('d9200000-0000-0000-0000-000000000001', 'd9000000-0000-0000-0000-000000000003', v_actor, 'Carrier delivered 80 boxes intact, 2 damaged on pallet edge, 20 pending.', now() - interval '4 days'),
    ('d9200000-0000-0000-0000-000000000002', 'd9000000-0000-0000-0000-000000000006', v_actor, 'Approved urgent replenishment — linked receiving token TKN-RCV-1012.', now() - interval '3 days'),
    ('d9200000-0000-0000-0000-000000000003', 'd9000000-0000-0000-0000-000000000004', v_actor, 'Stock verified & reserved in BLR-RAW-B01. Awaiting final dispatch sign-off.', now() - interval '12 hours')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.request_activity (id, request_id, actor_id, action, details, created_at)
  VALUES
    ('d9300000-0000-0000-0000-000000000001', 'd9000000-0000-0000-0000-000000000002', v_actor, 'status_changed', '{"from":"submitted","to":"approved"}'::jsonb, now() - interval '2 days'),
    ('d9300000-0000-0000-0000-000000000002', 'd9000000-0000-0000-0000-000000000003', v_actor, 'partial_receipt', '{"expected":100,"received":80,"damaged":2}'::jsonb, now() - interval '4 days'),
    ('d9300000-0000-0000-0000-000000000003', 'd9000000-0000-0000-0000-000000000006', v_actor, 'linked_receiving', '{"token":"TKN-RCV-1012"}'::jsonb, now() - interval '3 days')
  ON CONFLICT (id) DO NOTHING;

  -- -----------------------------------------------------------------
  -- 11. Audit Logs (drives activity feed from real persisted history)
  -- -----------------------------------------------------------------
  INSERT INTO public.audit_logs (id, organization_id, user_id, action, entity_type, entity_id, details, created_at)
  VALUES
    ('da000000-0000-0000-0000-000000000001', v_org, v_actor, 'stock.received',         'stock_movement', 'd5000000-0000-0000-0000-000000000001', '{"sku":"ELC-SCN-01","qty":60,"warehouse":"WH-MUM"}'::jsonb, now() - interval '79 days'),
    ('da000000-0000-0000-0000-000000000002', v_org, v_actor, 'stock.transferred',      'stock_movement', 'd5000000-0000-0000-0000-000000000002', '{"sku":"ELC-SCN-01","qty":60,"to":"MUM-ELEC-B01"}'::jsonb, now() - interval '77 days'),
    ('da000000-0000-0000-0000-000000000003', v_org, v_actor, 'batch.quarantined',      'batch',          'd4000000-0000-0000-0000-000000000015', '{"batch":"ALM-2605X","reason":"expired","to":"MUM-QUAR-B01"}'::jsonb, now() - interval '17 days'),
    ('da000000-0000-0000-0000-000000000004', v_org, v_actor, 'stock.transferred',      'stock_movement', 'd5000000-0000-0000-0000-000000000024', '{"sku":"PKG-BOX-01","qty":110,"from":"WH-BLR","to":"WH-DEL"}'::jsonb, now() - interval '15 days'),
    ('da000000-0000-0000-0000-000000000005', v_org, v_actor, 'request.approved',       'request',        'TKN-SHRT-2041',                        '{"sku":"CON-LBL-01","qty":100}'::jsonb, now() - interval '3 days'),
    ('da000000-0000-0000-0000-000000000006', v_org, v_actor, 'shipment.dispatched',    'shipment',       'DEMO-SHP-1002',                        '{"vehicle":"MH-04-SS-4101","dest":"Surat"}'::jsonb, now() - interval '12 hours'),
    ('da000000-0000-0000-0000-000000000007', v_org, v_actor, 'location.inspection',    'location',       'MUM-COLD-B02',                         '{"temp_c":9.4,"status":"attention"}'::jsonb, now() - interval '6 hours')
  ON CONFLICT (id) DO NOTHING;

END $$;

COMMIT;

-- OPTIONAL: Attach your own existing auth user to org-demo-ops as admin:
-- INSERT INTO public.memberships (organization_id, user_id, role, status)
-- SELECT 'dddddddd-0000-0000-0000-000000000001', p.id, 'admin', 'active'
-- FROM public.profiles p
-- WHERE p.email = 'your-email@example.com'
-- ON CONFLICT (organization_id, user_id) DO NOTHING;
