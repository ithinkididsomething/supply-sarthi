-- pgTAP tests for 4-role RBAC product_conditions, list_audit_logs, and get_integration_health_summary
BEGIN;
SELECT plan(6);

-- 1. Table exists with RLS enabled
SELECT ok(
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.product_conditions'::regclass),
  'product_conditions has RLS enabled'
);

-- 2. Admin can call get_integration_health_summary and key_hash is never exposed
SET LOCAL request.jwt.claims = '{"sub":"a0000001-0000-0000-0000-000000000001","role":"authenticated"}';
SELECT ok(
  NOT ((public.get_integration_health_summary('aaaaaaaa-0000-0000-0000-000000000001'::uuid))::text LIKE '%key_hash%'),
  'integration health summary never leaks key_hash'
);

-- 3. Manager (warehouse_manager) is denied technical integration health summary
SET LOCAL request.jwt.claims = '{"sub":"a0000002-0000-0000-0000-000000000002","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.get_integration_health_summary('aaaaaaaa-0000-0000-0000-000000000001'::uuid)$$,
  '42501',
  NULL,
  'manager cannot access technical integration health summary'
);

-- 4. Inventory staff is denied technical integration health summary
SET LOCAL request.jwt.claims = '{"sub":"a0000003-0000-0000-0000-000000000003","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.get_integration_health_summary('aaaaaaaa-0000-0000-0000-000000000001'::uuid)$$,
  '42501',
  NULL,
  'inventory_staff cannot access technical integration health summary'
);

-- 5. Logistics staff is denied record_product_condition
SET LOCAL request.jwt.claims = '{"sub":"a0000004-0000-0000-0000-000000000004","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT public.record_product_condition('aaaaaaaa-0000-0000-0000-000000000001'::uuid, gen_random_uuid(), 'damaged'::public.product_condition_status)$$,
  '42501',
  NULL,
  'logistics_staff cannot mutate product condition records'
);

-- 6. Cross-org isolation on list_audit_logs
SET LOCAL request.jwt.claims = '{"sub":"b0000001-0000-0000-0000-000000000001","role":"authenticated"}';
SELECT throws_ok(
  $$SELECT * FROM public.list_audit_logs('aaaaaaaa-0000-0000-0000-000000000001'::uuid, 20, 0)$$,
  '42501',
  NULL,
  'beta org admin cannot read alpha org audit logs'
);

SELECT * FROM finish();
ROLLBACK;
