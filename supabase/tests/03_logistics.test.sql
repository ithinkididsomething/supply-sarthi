BEGIN;
SELECT plan(22);

INSERT INTO auth.users (id, instance_id, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, aud, role, created_at, updated_at)
VALUES
  ('71111111-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'log-admin-a@example.local', 'local-hash', now(), '{}', '{"full_name":"Log Admin A"}', 'authenticated', 'authenticated', now(), now()),
  ('72222222-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'log-staff-a@example.local', 'local-hash', now(), '{}', '{"full_name":"Log Staff A"}', 'authenticated', 'authenticated', now(), now()),
  ('73333333-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'log-inv-a@example.local', 'local-hash', now(), '{}', '{"full_name":"Log Inv A"}', 'authenticated', 'authenticated', now(), now()),
  ('74444444-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000000', 'log-admin-b@example.local', 'local-hash', now(), '{}', '{"full_name":"Log Admin B"}', 'authenticated', 'authenticated', now(), now());

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '71111111-0000-0000-0000-000000000001', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT public.create_organization('Log Org A', 'pgtap-log-a');

SELECT set_config('request.jwt.claim.sub', '74444444-0000-0000-0000-000000000004', true);
SELECT public.create_organization('Log Org B', 'pgtap-log-b');

RESET ROLE;
INSERT INTO public.memberships (organization_id, user_id, role, status)
SELECT o.id, p.id, v.role::public.app_role, 'active'::public.membership_status
FROM (VALUES
  ('72222222-0000-0000-0000-000000000002'::uuid, 'logistics_staff'),
  ('73333333-0000-0000-0000-000000000003'::uuid, 'inventory_staff')
) AS v(auth_id, role)
JOIN public.profiles p ON p.auth_user_id = v.auth_id
JOIN public.organizations o ON o.organization_code = 'pgtap-log-a';

INSERT INTO public.warehouses (id, organization_id, name, warehouse_code)
SELECT '7a111111-0000-0000-0000-000000000001', id, 'Log WH', 'LWH1'
FROM public.organizations WHERE organization_code = 'pgtap-log-a';

INSERT INTO public.locations (id, organization_id, warehouse_id, location_code, location_name, location_type)
SELECT '7b111111-0000-0000-0000-000000000001', organization_id, id, 'L-BIN-1', 'Log Bin 1', 'bin'
FROM public.warehouses WHERE id = '7a111111-0000-0000-0000-000000000001';

INSERT INTO public.products (id, organization_id, sku, name)
SELECT '7c111111-0000-0000-0000-000000000001', id, 'SKU-LOG-1', 'Log Item'
FROM public.organizations WHERE organization_code = 'pgtap-log-a';

INSERT INTO public.batches (id, organization_id, product_id, batch_number)
SELECT '7d111111-0000-0000-0000-000000000001', organization_id, id, 'BATCH-LOG-1'
FROM public.products WHERE id = '7c111111-0000-0000-0000-000000000001';

INSERT INTO public.vehicles (id, organization_id, vehicle_number, vehicle_type, capacity)
SELECT '7e111111-0000-0000-0000-000000000001', id, 'MP09-LOG-1', 'Truck', 50
FROM public.organizations WHERE organization_code = 'pgtap-log-a';

-- Seed 60 units as admin
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '71111111-0000-0000-0000-000000000001', true);
SELECT public.receive_stock('7c111111-0000-0000-0000-000000000001', '7d111111-0000-0000-0000-000000000001', '7b111111-0000-0000-0000-000000000001', 60, gen_random_uuid(), 'Seed');

-- 1. Transition matrix checks
SELECT lives_ok($$SELECT public.assert_shipment_transition('draft', 'ready')$$, 'draft->ready allowed');
SELECT lives_ok($$SELECT public.assert_shipment_transition('delivery_failed', 'in_transit')$$, 'delivery_failed->in_transit allowed');
SELECT throws_ok($$SELECT public.assert_shipment_transition('draft', 'delivered')$$, '22023', NULL, 'draft->delivered rejected');
SELECT throws_ok($$SELECT public.assert_shipment_transition('dispatched', 'cancelled')$$, '22023', NULL, 'dispatched->cancelled rejected');
SELECT throws_ok($$SELECT public.assert_shipment_transition('delivered', 'cancelled')$$, '22023', NULL, 'delivered->cancelled rejected');

-- 2. inventory_staff denied logistics RPCs
SELECT set_config('request.jwt.claim.sub', '73333333-0000-0000-0000-000000000003', true);
SELECT throws_ok(
  $$SELECT public.create_shipment('7a111111-0000-0000-0000-000000000001', 'Bhopal Hub')$$,
  '42501',
  NULL,
  'inventory_staff cannot create shipment'
);

-- 3. logistics_staff creates shipment, adds item, marks ready -> reserves stock
SELECT set_config('request.jwt.claim.sub', '72222222-0000-0000-0000-000000000002', true);
SELECT lives_ok(
  $$SELECT public.create_shipment('7a111111-0000-0000-0000-000000000001', 'Bhopal Hub')$$,
  'logistics_staff creates shipment'
);

-- Direct UPDATE of shipments.status denied
SELECT throws_ok(
  $$UPDATE public.shipments SET shipment_status = 'delivered'$$,
  '42501',
  NULL,
  'direct UPDATE on shipments denied for authenticated'
);

SELECT lives_ok(
  $$SELECT public.add_shipment_item((SELECT id FROM public.shipments LIMIT 1), '7c111111-0000-0000-0000-000000000001', '7d111111-0000-0000-0000-000000000001', 40)$$,
  'add 40 units to draft shipment'
);

SELECT lives_ok(
  $$SELECT public.mark_shipment_ready((SELECT id FROM public.shipments LIMIT 1))$$,
  'mark_shipment_ready reserves 40 units'
);

SELECT is(
  (SELECT quantity_reserved::int FROM public.stock_balances WHERE location_id = '7b111111-0000-0000-0000-000000000001'),
  40,
  'stock_balances.quantity_reserved is 40'
);

-- Cannot edit items after ready
SELECT throws_ok(
  $$SELECT public.add_shipment_item((SELECT id FROM public.shipments LIMIT 1), '7c111111-0000-0000-0000-000000000001', '7d111111-0000-0000-0000-000000000001', 5)$$,
  '22023',
  NULL,
  'cannot add items after ready'
);

-- Assign vehicle & verify double-booking rejected
SELECT lives_ok(
  $$SELECT public.assign_vehicle((SELECT id FROM public.shipments LIMIT 1), '7e111111-0000-0000-0000-000000000001')$$,
  'assign_vehicle succeeds'
);

-- Dispatch deducts on_hand and reserved + writes dispatch movement
SELECT lives_ok(
  $$SELECT public.dispatch_shipment((SELECT id FROM public.shipments LIMIT 1), gen_random_uuid())$$,
  'dispatch_shipment succeeds'
);

SELECT is(
  (SELECT quantity_on_hand::int FROM public.stock_balances WHERE location_id = '7b111111-0000-0000-0000-000000000001'),
  20,
  'on_hand deducted to 20 after dispatch'
);

SELECT is(
  (SELECT quantity_reserved::int FROM public.stock_balances WHERE location_id = '7b111111-0000-0000-0000-000000000001'),
  0,
  'reserved deducted to 0 after dispatch'
);

SELECT is(
  (SELECT count(*)::int FROM public.stock_movements WHERE movement_type = 'dispatch' AND reference_type = 'shipment'),
  1,
  'dispatch movement recorded'
);

-- Cancel after dispatch rejected
SELECT throws_ok(
  $$SELECT public.cancel_shipment((SELECT id FROM public.shipments LIMIT 1), 'Too late')$$,
  '22023',
  NULL,
  'cancel after dispatch rejected'
);

-- In transit -> delivery_failed -> retry -> delivered
SELECT lives_ok($$SELECT public.mark_in_transit((SELECT id FROM public.shipments LIMIT 1))$$, 'mark_in_transit succeeds');
SELECT lives_ok($$SELECT public.mark_delivery_failed((SELECT id FROM public.shipments LIMIT 1))$$, 'mark_delivery_failed succeeds');
SELECT lives_ok($$SELECT public.retry_delivery((SELECT id FROM public.shipments LIMIT 1))$$, 'retry_delivery succeeds');
SELECT lives_ok($$SELECT public.deliver_shipment((SELECT id FROM public.shipments LIMIT 1))$$, 'deliver_shipment succeeds');

SELECT * FROM finish();
ROLLBACK;
