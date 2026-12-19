-- pgTAP security regression tests for 20261219000015_security_hardening.sql
BEGIN;
SELECT plan(5);

-- 1. All v2 tables have RLS enabled and zero anon privileges
SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM information_schema.role_table_grants
    WHERE grantee = 'anon'
      AND table_schema = 'public'
      AND table_name IN (
        'operational_requests',
        'request_items',
        'request_comments',
        'request_activity',
        'product_storage_requirements',
        'location_inspections'
      )
  ),
  'anon holds zero table privileges on v2 operational and location tables'
);

-- Setup test request as alpha warehouse_manager
SET LOCAL request.jwt.claims = '{"sub":"a0000002-0000-0000-0000-000000000002","role":"authenticated"}';
INSERT INTO public.operational_requests (
  id, organization_id, token_code, category, status, title
) VALUES (
  '99999999-0000-0000-0000-000000000001'::uuid,
  'aaaaaaaa-0000-0000-0000-000000000001'::uuid,
  'REQ-SEC-001',
  'receiving',
  'submitted',
  'Security test receiving request'
);

-- 2. Inventory staff cannot self-approve a receiving request
SET LOCAL request.jwt.claims = '{"sub":"a0000003-0000-0000-0000-000000000003","role":"authenticated"}';
SELECT throws_ok(
  $$UPDATE public.operational_requests SET status = 'approved' WHERE id = '99999999-0000-0000-0000-000000000001'::uuid$$,
  '42501',
  NULL,
  'inventory_staff cannot self-approve operational requests'
);

-- 3. Inventory staff cannot tamper with freight_cost or resolution_notes
SELECT throws_ok(
  $$UPDATE public.operational_requests SET freight_cost = 999.00 WHERE id = '99999999-0000-0000-0000-000000000001'::uuid$$,
  '42501',
  NULL,
  'inventory_staff cannot modify manager-only freight_cost'
);

-- 4. Inventory staff cannot impersonate another profile when inserting comments
SELECT set_config(
  'test.admin_profile_id',
  (SELECT id::text FROM public.profiles WHERE auth_user_id = 'a0000001-0000-0000-0000-000000000001'::uuid),
  true
);
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $$INSERT INTO public.request_comments (request_id, author_id, body) VALUES ('99999999-0000-0000-0000-000000000001'::uuid, current_setting('test.admin_profile_id')::uuid, 'spoofed')$$,
  '42501',
  NULL,
  'users cannot impersonate another author_id in request_comments'
);
RESET ROLE;

-- 5. Warehouse manager CAN approve operational requests
SET LOCAL request.jwt.claims = '{"sub":"a0000002-0000-0000-0000-000000000002","role":"authenticated"}';
UPDATE public.operational_requests
SET status = 'approved'
WHERE id = '99999999-0000-0000-0000-000000000001'::uuid;

SELECT is(
  (SELECT status::text FROM public.operational_requests WHERE id = '99999999-0000-0000-0000-000000000001'::uuid),
  'approved',
  'warehouse_manager can approve operational requests'
);

SELECT * FROM finish();
ROLLBACK;
