BEGIN;
SELECT plan(8);

INSERT INTO auth.users (id, instance_id, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, aud, role, created_at, updated_at)
VALUES
  ('91111111-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'an-admin-a@example.local', 'local-hash', now(), '{}', '{"full_name":"An Admin A"}', 'authenticated', 'authenticated', now(), now()),
  ('92222222-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'an-admin-b@example.local', 'local-hash', now(), '{}', '{"full_name":"An Admin B"}', 'authenticated', 'authenticated', now(), now());

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '91111111-0000-0000-0000-000000000001', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT public.create_organization('An Org A', 'pgtap-an-a');

SELECT set_config('request.jwt.claim.sub', '92222222-0000-0000-0000-000000000002', true);
SELECT public.create_organization('An Org B', 'pgtap-an-b');

RESET ROLE;
INSERT INTO public.warehouses (id, organization_id, name, warehouse_code)
SELECT '9a111111-0000-0000-0000-000000000001', id, 'An WH', 'AWH1'
FROM public.organizations WHERE organization_code = 'pgtap-an-a';

INSERT INTO public.locations (id, organization_id, warehouse_id, location_code, location_name)
SELECT '9b111111-0000-0000-0000-000000000001', organization_id, id, 'A-BIN-1', 'An Bin 1'
FROM public.warehouses WHERE id = '9a111111-0000-0000-0000-000000000001';

INSERT INTO public.products (id, organization_id, sku, name, reorder_level)
SELECT '9c111111-0000-0000-0000-000000000001', id, 'SKU-AN-1', 'Widget Alpha', 50
FROM public.organizations WHERE organization_code = 'pgtap-an-a';

INSERT INTO public.batches (id, organization_id, product_id, batch_number)
SELECT '9d111111-0000-0000-0000-000000000001', organization_id, id, 'BATCH-AN-1'
FROM public.products WHERE id = '9c111111-0000-0000-0000-000000000001';

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '91111111-0000-0000-0000-000000000001', true);
SELECT public.receive_stock('9c111111-0000-0000-0000-000000000001', '9d111111-0000-0000-0000-000000000001', '9b111111-0000-0000-0000-000000000001', 30, gen_random_uuid(), 'Seed');

-- 1. dashboard_kpis hand-computed values
SELECT is(
  (public.dashboard_kpis((SELECT id FROM public.organizations WHERE organization_code = 'pgtap-an-a')) ->> 'total_units')::numeric,
  30::numeric,
  'dashboard_kpis returns 30 total_units'
);

SELECT is(
  (public.dashboard_kpis((SELECT id FROM public.organizations WHERE organization_code = 'pgtap-an-a')) ->> 'total_products')::int,
  1,
  'dashboard_kpis returns 1 active product'
);

-- 2. low_stock detects 30 <= 50 reorder_level
SELECT is(
  (SELECT count(*)::int FROM public.low_stock((SELECT id FROM public.organizations WHERE organization_code = 'pgtap-an-a'))),
  1,
  'low_stock identifies Widget Alpha (30 <= 50)'
);

-- 3. alerts_feed surfaces low_stock alert
SELECT is(
  (SELECT count(*)::int FROM public.alerts_feed((SELECT id FROM public.organizations WHERE organization_code = 'pgtap-an-a')) WHERE alert_type = 'low_stock'),
  1,
  'alerts_feed surfaces low_stock alert'
);

-- 4. global_search finds SKU-AN-1 and A-BIN-1
SELECT is(
  (SELECT count(*)::int FROM public.global_search((SELECT id FROM public.organizations WHERE organization_code = 'pgtap-an-a'), 'SKU-AN-1')),
  1,
  'global_search finds product by SKU'
);

SELECT is(
  (SELECT count(*)::int FROM public.global_search((SELECT id FROM public.organizations WHERE organization_code = 'pgtap-an-a'), 'A-BIN-1')),
  1,
  'global_search finds location by code'
);

-- 5. Cross-org isolation on dashboard_kpis and global_search
SELECT set_config('request.jwt.claim.sub', '92222222-0000-0000-0000-000000000002', true);

SELECT throws_ok(
  $$SELECT public.dashboard_kpis((SELECT id FROM public.organizations WHERE organization_code = 'pgtap-an-a'))$$,
  '42501',
  NULL,
  'Org B admin denied dashboard_kpis for Org A'
);

SELECT is(
  (SELECT count(*)::int FROM public.global_search((SELECT id FROM public.organizations WHERE organization_code = 'pgtap-an-a'), 'SKU-AN-1')),
  0,
  'Org B admin sees 0 results in Org A global_search'
);

SELECT * FROM finish();
ROLLBACK;
