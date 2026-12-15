BEGIN;
SELECT plan(10);

INSERT INTO auth.users (id, instance_id, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, aud, role, created_at, updated_at)
VALUES
  ('a1111111-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'cv-admin-a@example.local', 'local-hash', now(), '{}', '{"full_name":"CV Admin A"}', 'authenticated', 'authenticated', now(), now()),
  ('a2222222-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'cv-viewer-a@example.local', 'local-hash', now(), '{}', '{"full_name":"CV Viewer A"}', 'authenticated', 'authenticated', now(), now());

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'a1111111-0000-0000-0000-000000000001', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT public.create_organization('CV Org A', 'pgtap-cv-a');

RESET ROLE;
INSERT INTO public.memberships (organization_id, user_id, role, status)
SELECT o.id, p.id, 'viewer', 'active'
FROM public.organizations o, public.profiles p
WHERE o.organization_code = 'pgtap-cv-a' AND p.auth_user_id = 'a2222222-0000-0000-0000-000000000002';

INSERT INTO public.warehouses (id, organization_id, name, warehouse_code)
SELECT 'aa111111-0000-0000-0000-000000000001', id, 'CV WH', 'CVWH1'
FROM public.organizations WHERE organization_code = 'pgtap-cv-a';

INSERT INTO public.locations (id, organization_id, warehouse_id, location_code, location_name)
SELECT 'ab111111-0000-0000-0000-000000000001', organization_id, id, 'CV-BIN-1', 'CV Bin 1'
FROM public.warehouses WHERE id = 'aa111111-0000-0000-0000-000000000001';

INSERT INTO public.products (id, organization_id, sku, name)
SELECT 'ac111111-0000-0000-0000-000000000001', id, 'SKU-CV-1', 'CV Item'
FROM public.organizations WHERE organization_code = 'pgtap-cv-a';

INSERT INTO public.batches (id, organization_id, product_id, batch_number)
SELECT 'ad111111-0000-0000-0000-000000000001', organization_id, id, 'BATCH-CV-1'
FROM public.products WHERE id = 'ac111111-0000-0000-0000-000000000001';

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'a1111111-0000-0000-0000-000000000001', true);

-- 1. Ingest CV event -> pending_review, stock untouched
SELECT is(
  (public.ingest_cv_event_record(
    (SELECT id FROM public.organizations WHERE organization_code = 'pgtap-cv-a'),
    'ae111111-0000-0000-0000-000000000001',
    'pallet_count',
    'ac111111-0000-0000-0000-000000000001',
    'ad111111-0000-0000-0000-000000000001',
    'aa111111-0000-0000-0000-000000000001',
    'ab111111-0000-0000-0000-000000000001',
    25, 'inbound', 0.72, now(), '{}'::jsonb
  ) ->> 'status'),
  'pending_review',
  'CV event lands in pending_review'
);

SELECT is(
  (SELECT count(*)::int FROM public.stock_balances WHERE product_id = 'ac111111-0000-0000-0000-000000000001'),
  0,
  'CV event never touches stock_balances before approval'
);

-- 2. Duplicate event_id deduped
SELECT is(
  (public.ingest_cv_event_record(
    (SELECT id FROM public.organizations WHERE organization_code = 'pgtap-cv-a'),
    'ae111111-0000-0000-0000-000000000001',
    'pallet_count',
    'ac111111-0000-0000-0000-000000000001',
    'ad111111-0000-0000-0000-000000000001',
    'aa111111-0000-0000-0000-000000000001',
    'ab111111-0000-0000-0000-000000000001',
    25, 'inbound', 0.72, now(), '{}'::jsonb
  ) ->> 'deduplicated')::boolean,
  true,
  'duplicate event_id is deduplicated'
);

-- 3. Unknown product -> invalid
SELECT is(
  (public.ingest_cv_event_record(
    (SELECT id FROM public.organizations WHERE organization_code = 'pgtap-cv-a'),
    'ae222222-0000-0000-0000-000000000002',
    'pallet_count',
    'ffffffff-ffff-ffff-ffff-ffffffffffff',
    NULL,
    'aa111111-0000-0000-0000-000000000001',
    NULL, 10, 'inbound', 0.95, now(), '{}'::jsonb
  ) ->> 'status'),
  'invalid',
  'unknown product marks CV event invalid'
);

-- 4. Viewer cannot approve CV event
SELECT set_config('request.jwt.claim.sub', 'a2222222-0000-0000-0000-000000000002', true);
SELECT throws_ok(
  $$SELECT public.approve_cv_event((SELECT id FROM public.cv_events WHERE event_id = 'ae111111-0000-0000-0000-000000000001'))$$,
  '42501',
  NULL,
  'viewer cannot approve CV event'
);

-- 5. Admin approves CV event -> stock_balances + stock_movements updated
SELECT set_config('request.jwt.claim.sub', 'a1111111-0000-0000-0000-000000000001', true);
SELECT lives_ok(
  $$SELECT public.approve_cv_event((SELECT id FROM public.cv_events WHERE event_id = 'ae111111-0000-0000-0000-000000000001'))$$,
  'admin approves CV event'
);

SELECT is(
  (SELECT quantity_on_hand::int FROM public.stock_balances WHERE location_id = 'ab111111-0000-0000-0000-000000000001'),
  25,
  'stock_balances updated to 25 after CV approval'
);

-- 6. Expiry status upsert & alerts_feed surfacing
SELECT lives_ok(
  $$SELECT public.upsert_batch_expiry_status('ad111111-0000-0000-0000-000000000001', (current_date + 5), 'expiring_soon', 5, now(), '1.0')$$,
  'upsert_batch_expiry_status succeeds'
);

SELECT is(
  (SELECT count(*)::int FROM public.alerts_feed((SELECT id FROM public.organizations WHERE organization_code = 'pgtap-cv-a')) WHERE alert_type = 'batch_expiring_soon'),
  1,
  'alerts_feed surfaces batch_expiring_soon'
);

-- 7. Reject invalid CV event
SELECT lives_ok(
  $$SELECT public.reject_cv_event((SELECT id FROM public.cv_events WHERE event_id = 'ae222222-0000-0000-0000-000000000002'), 'Bad SKU')$$,
  'admin can reject invalid CV event'
);

SELECT * FROM finish();
ROLLBACK;
