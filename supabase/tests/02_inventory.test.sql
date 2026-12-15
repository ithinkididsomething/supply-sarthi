BEGIN;
SELECT plan(23);

-- Setup test users in Org A (admin, inventory_staff, viewer) and Org B (admin)
INSERT INTO auth.users (id, instance_id, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, aud, role, created_at, updated_at)
VALUES
  ('41111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'inv-admin-a@example.local', 'local-hash', now(), '{}', '{"full_name":"Inv Admin A"}', 'authenticated', 'authenticated', now(), now()),
  ('42222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000', 'inv-staff-a@example.local', 'local-hash', now(), '{}', '{"full_name":"Inv Staff A"}', 'authenticated', 'authenticated', now(), now()),
  ('43333333-3333-3333-3333-333333333333', '00000000-0000-0000-0000-000000000000', 'inv-viewer-a@example.local', 'local-hash', now(), '{}', '{"full_name":"Inv Viewer A"}', 'authenticated', 'authenticated', now(), now()),
  ('44444444-4444-4444-4444-444444444444', '00000000-0000-0000-0000-000000000000', 'inv-admin-b@example.local', 'local-hash', now(), '{}', '{"full_name":"Inv Admin B"}', 'authenticated', 'authenticated', now(), now());

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '41111111-1111-1111-1111-111111111111', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT public.create_organization('Inv Org A', 'pgtap-inv-a');

SELECT set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', true);
SELECT public.create_organization('Inv Org B', 'pgtap-inv-b');

RESET ROLE;
INSERT INTO public.memberships (organization_id, user_id, role, status)
SELECT o.id, p.id, v.role::public.app_role, 'active'::public.membership_status
FROM (VALUES
  ('42222222-2222-2222-2222-222222222222'::uuid, 'inventory_staff'),
  ('43333333-3333-3333-3333-333333333333'::uuid, 'viewer')
) AS v(auth_id, role)
JOIN public.profiles p ON p.auth_user_id = v.auth_id
JOIN public.organizations o ON o.organization_code = 'pgtap-inv-a';

-- Create Warehouse A1, Locations L1 & L2, Product P1, Batch B1
INSERT INTO public.warehouses (id, organization_id, name, warehouse_code)
SELECT '51111111-1111-1111-1111-111111111111', id, 'WH A1', 'WHA1'
FROM public.organizations WHERE organization_code = 'pgtap-inv-a';

INSERT INTO public.warehouses (id, organization_id, name, warehouse_code)
SELECT '52222222-2222-2222-2222-222222222222', id, 'WH B1', 'WHB1'
FROM public.organizations WHERE organization_code = 'pgtap-inv-b';

INSERT INTO public.locations (id, organization_id, warehouse_id, location_code, location_name, location_type, capacity)
SELECT '61111111-1111-1111-1111-111111111111', organization_id, id, 'Z1-A1', 'Zone 1 Aisle 1', 'zone', 500
FROM public.warehouses WHERE id = '51111111-1111-1111-1111-111111111111';

INSERT INTO public.locations (id, organization_id, warehouse_id, parent_location_id, location_code, location_name, location_type, capacity)
SELECT '62222222-2222-2222-2222-222222222222', organization_id, id, '61111111-1111-1111-1111-111111111111', 'Z1-A1-B1', 'Bin 1', 'bin', 200
FROM public.warehouses WHERE id = '51111111-1111-1111-1111-111111111111';

INSERT INTO public.locations (id, organization_id, warehouse_id, parent_location_id, location_code, location_name, location_type, capacity)
SELECT '63333333-3333-3333-3333-333333333333', organization_id, id, '61111111-1111-1111-1111-111111111111', 'Z1-A1-B2', 'Bin 2', 'bin', 200
FROM public.warehouses WHERE id = '51111111-1111-1111-1111-111111111111';

-- 1. Hierarchy cycle & cross-warehouse parent rejected
SELECT throws_ok(
  $$UPDATE public.locations SET parent_location_id = '62222222-2222-2222-2222-222222222222' WHERE id = '61111111-1111-1111-1111-111111111111'$$,
  '22023',
  NULL,
  'location hierarchy cycle rejected'
);

SELECT throws_ok(
  $$INSERT INTO public.locations (organization_id, warehouse_id, parent_location_id, location_code, location_name)
    SELECT organization_id, id, '61111111-1111-1111-1111-111111111111', 'X1', 'Bad Parent'
    FROM public.warehouses WHERE id = '52222222-2222-2222-2222-222222222222'$$,
  '22023',
  NULL,
  'cross-warehouse parent location rejected'
);

-- Create Product & Batch
INSERT INTO public.products (id, organization_id, sku, name, reorder_level)
SELECT '71111111-1111-1111-1111-111111111111', id, 'SKU-PGTAP-1', 'Test Bolt', 10
FROM public.organizations WHERE organization_code = 'pgtap-inv-a';

-- 2. Batch expiry < manufacturing rejected
SELECT throws_ok(
  $$INSERT INTO public.batches (organization_id, product_id, batch_number, manufacturing_date, expiry_date)
    SELECT organization_id, id, 'BAD-EXP', '2026-06-01', '2026-05-01'
    FROM public.products WHERE id = '71111111-1111-1111-1111-111111111111'$$,
  '23514',
  NULL,
  'batch expiry before manufacturing rejected'
);

INSERT INTO public.batches (id, organization_id, product_id, batch_number, manufacturing_date, expiry_date)
SELECT '81111111-1111-1111-1111-111111111111', organization_id, id, 'BATCH-001', '2026-01-01', '2027-01-01'
FROM public.products WHERE id = '71111111-1111-1111-1111-111111111111';

-- 3. Direct writes to stock_balances & stock_movements denied for authenticated
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '41111111-1111-1111-1111-111111111111', true);

SELECT throws_ok(
  $$INSERT INTO public.stock_balances (organization_id, warehouse_id, location_id, product_id, batch_id, quantity_on_hand)
    VALUES ('51111111-1111-1111-1111-111111111111', '51111111-1111-1111-1111-111111111111', '62222222-2222-2222-2222-222222222222', '71111111-1111-1111-1111-111111111111', '81111111-1111-1111-1111-111111111111', 50)$$,
  '42501',
  NULL,
  'authenticated cannot insert directly into stock_balances'
);

SELECT throws_ok(
  $$INSERT INTO public.stock_movements (organization_id, operation_id, product_id, batch_id, quantity, movement_type, destination_location_id)
    VALUES ('51111111-1111-1111-1111-111111111111', '90000000-0000-0000-0000-000000000001', '71111111-1111-1111-1111-111111111111', '81111111-1111-1111-1111-111111111111', 10, 'receipt', '62222222-2222-2222-2222-222222222222')$$,
  '42501',
  NULL,
  'authenticated cannot insert directly into stock_movements'
);

-- 4. receive_stock as inventory_staff
SELECT set_config('request.jwt.claim.sub', '42222222-2222-2222-2222-222222222222', true);

SELECT lives_ok(
  $$SELECT public.receive_stock('71111111-1111-1111-1111-111111111111', '81111111-1111-1111-1111-111111111111', '62222222-2222-2222-2222-222222222222', 100, '91111111-1111-1111-1111-111111111111', 'Initial receipt')$$,
  'inventory_staff can receive stock'
);

-- 5. Idempotent replay by operation_id does not double-credit
SELECT lives_ok(
  $$SELECT public.receive_stock('71111111-1111-1111-1111-111111111111', '81111111-1111-1111-1111-111111111111', '62222222-2222-2222-2222-222222222222', 100, '91111111-1111-1111-1111-111111111111', 'Initial receipt')$$,
  'idempotent replay of receive_stock succeeds'
);

SELECT is(
  (SELECT quantity_on_hand::int FROM public.stock_balances WHERE location_id = '62222222-2222-2222-2222-222222222222' AND batch_id = '81111111-1111-1111-1111-111111111111'),
  100,
  'idempotent replay keeps balance at 100'
);

-- 6. transfer_stock succeeds & failure rolls back without changing balances or movements
SELECT lives_ok(
  $$SELECT public.transfer_stock('62222222-2222-2222-2222-222222222222', '63333333-3333-3333-3333-333333333333', '81111111-1111-1111-1111-111111111111', 35, '92222222-2222-2222-2222-222222222222', 'Move to Bin 2')$$,
  'transfer_stock moves 35 units to Bin 2'
);

SELECT throws_ok(
  $$SELECT public.transfer_stock('62222222-2222-2222-2222-222222222222', '63333333-3333-3333-3333-333333333333', '81111111-1111-1111-1111-111111111111', 999, '93333333-3333-3333-3333-333333333333', 'Overdraw')$$,
  '22023',
  NULL,
  'transfer_stock rejects insufficient available stock'
);

SELECT is(
  (SELECT quantity_on_hand::int FROM public.stock_balances WHERE location_id = '62222222-2222-2222-2222-222222222222' AND batch_id = '81111111-1111-1111-1111-111111111111'),
  65,
  'source balance remains 65 after failed transfer'
);

SELECT is(
  (SELECT quantity_on_hand::int FROM public.stock_balances WHERE location_id = '63333333-3333-3333-3333-333333333333' AND batch_id = '81111111-1111-1111-1111-111111111111'),
  35,
  'destination balance remains 35 after failed transfer'
);

-- 7. adjust_stock denied for inventory_staff, allowed for admin with mandatory reason
SELECT throws_ok(
  $$SELECT public.adjust_stock('62222222-2222-2222-2222-222222222222', '81111111-1111-1111-1111-111111111111', -5, '94444444-4444-4444-4444-444444444444', 'Cycle count')$$,
  '42501',
  NULL,
  'inventory_staff cannot call adjust_stock'
);

SELECT set_config('request.jwt.claim.sub', '41111111-1111-1111-1111-111111111111', true);

SELECT throws_ok(
  $$SELECT public.adjust_stock('62222222-2222-2222-2222-222222222222', '81111111-1111-1111-1111-111111111111', -5, '94444444-4444-4444-4444-444444444444', '')$$,
  '22023',
  NULL,
  'adjust_stock requires non-empty reason'
);

SELECT lives_ok(
  $$SELECT public.adjust_stock('62222222-2222-2222-2222-222222222222', '81111111-1111-1111-1111-111111111111', -5, '94444444-4444-4444-4444-444444444444', 'Damaged unit')$$,
  'admin can adjust stock with reason'
);

SELECT is(
  (SELECT quantity_on_hand::int FROM public.stock_balances WHERE location_id = '62222222-2222-2222-2222-222222222222' AND batch_id = '81111111-1111-1111-1111-111111111111'),
  60,
  'balance is 60 after -5 adjustment'
);

-- 8. reverse_movement reverses the transfer and prevents double reversal
SELECT lives_ok(
  $$SELECT public.reverse_movement(
    (SELECT id FROM public.stock_movements WHERE operation_id = '92222222-2222-2222-2222-222222222222'),
    '95555555-5555-5555-5555-555555555555',
    'Wrong destination bin'
  )$$,
  'admin can reverse transfer movement'
);

SELECT is(
  (SELECT quantity_on_hand::int FROM public.stock_balances WHERE location_id = '63333333-3333-3333-3333-333333333333' AND batch_id = '81111111-1111-1111-1111-111111111111'),
  0,
  'destination balance restored to 0 after reversal'
);

SELECT throws_ok(
  $$SELECT public.reverse_movement(
    (SELECT id FROM public.stock_movements WHERE operation_id = '92222222-2222-2222-2222-222222222222'),
    '96666666-6666-6666-6666-666666666666',
    'Double reverse'
  )$$,
  '22023',
  NULL,
  'cannot reverse same movement twice'
);

-- 9. Immutability trigger blocks UPDATE/DELETE on stock_movements even as superuser
RESET ROLE;
SELECT throws_ok(
  $$UPDATE public.stock_movements SET quantity = 999 WHERE operation_id = '91111111-1111-1111-1111-111111111111'$$,
  '42501',
  NULL,
  'stock_movements UPDATE blocked by immutability trigger'
);

SELECT throws_ok(
  $$DELETE FROM public.stock_movements WHERE operation_id = '91111111-1111-1111-1111-111111111111'$$,
  '42501',
  NULL,
  'stock_movements DELETE blocked by immutability trigger'
);

-- 10. Viewer denied receive_stock & Org B admin cannot see Org A inventory
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '43333333-3333-3333-3333-333333333333', true);

SELECT throws_ok(
  $$SELECT public.receive_stock('71111111-1111-1111-1111-111111111111', '81111111-1111-1111-1111-111111111111', '62222222-2222-2222-2222-222222222222', 10, '97777777-7777-7777-7777-777777777777', 'Viewer attempt')$$,
  '42501',
  NULL,
  'viewer cannot call receive_stock'
);

SELECT set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', true);
SELECT is(
  (SELECT count(*)::int FROM public.stock_balances WHERE product_id = '71111111-1111-1111-1111-111111111111'),
  0,
  'Org B admin cannot see Org A stock_balances'
);

SELECT * FROM finish();
ROLLBACK;
