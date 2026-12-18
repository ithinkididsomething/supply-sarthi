BEGIN;
SELECT plan(10);

INSERT INTO auth.users (id, instance_id, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, aud, role, created_at, updated_at)
VALUES
  ('c1111111-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'ho-staff@example.local', 'local-hash', now(), '{}', '{"full_name":"HO Staff"}', 'authenticated', 'authenticated', now(), now()),
  ('c2222222-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'ho-other@example.local', 'local-hash', now(), '{}', '{"full_name":"HO Other"}', 'authenticated', 'authenticated', now(), now()),
  ('c3333333-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'ho-viewer@example.local', 'local-hash', now(), '{}', '{"full_name":"HO Viewer"}', 'authenticated', 'authenticated', now(), now());

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'c1111111-0000-0000-0000-000000000001', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT public.create_organization('Handoff Org', 'pgtap-ho-org');

RESET ROLE;
INSERT INTO public.memberships (organization_id, user_id, role, status)
SELECT o.id, p.id, 'inventory_staff', 'active'
FROM public.organizations o, public.profiles p
WHERE o.organization_code = 'pgtap-ho-org'
  AND p.auth_user_id = 'c2222222-0000-0000-0000-000000000002';

INSERT INTO public.memberships (organization_id, user_id, role, status)
SELECT o.id, p.id, 'viewer', 'active'
FROM public.organizations o, public.profiles p
WHERE o.organization_code = 'pgtap-ho-org'
  AND p.auth_user_id = 'c3333333-0000-0000-0000-000000000003';

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'c1111111-0000-0000-0000-000000000001', true);

-- 1. Owner creates a handoff
SELECT lives_ok(
  $$SELECT public.create_scan_handoff(
    (SELECT id FROM public.organizations WHERE organization_code = 'pgtap-ho-org'),
    '8901234567890',
    'EAN13',
    NULL,
    'phone-1',
    ARRAY['desktop-1']::text[]
  )$$,
  'inventory user can create scan handoff'
);

-- 2. Optimistic draft update increments draft_version
SELECT is(
  (public.update_scan_handoff_draft(
    (SELECT id FROM public.scan_handoffs LIMIT 1),
    '{"quantity":"5"}'::jsonb,
    0
  )).draft_version,
  1,
  'draft update succeeds with matching expected_version'
);

-- 3. Stale version fails with 40001
SELECT throws_ok(
  $$SELECT public.update_scan_handoff_draft(
    (SELECT id FROM public.scan_handoffs LIMIT 1),
    '{"quantity":"9"}'::jsonb,
    0
  )$$,
  '40001',
  NULL,
  'stale expected_version raises version conflict'
);

-- 4. First complete_scan_handoff succeeds
SELECT is(
  (public.complete_scan_handoff(
    (SELECT id FROM public.scan_handoffs LIMIT 1),
    'desktop-1',
    NULL
  )).status,
  'completed',
  'first complete_scan_handoff marks handoff completed'
);

-- 5. Second complete_scan_handoff fails with already_completed
SELECT throws_ok(
  $$SELECT public.complete_scan_handoff(
    (SELECT id FROM public.scan_handoffs LIMIT 1),
    'phone-1',
    NULL
  )$$,
  'P0001',
  'already_completed: handoff was already completed',
  'second complete_scan_handoff fails with already_completed'
);

-- 6. Another user in the same org cannot read or update my handoffs
SELECT set_config('request.jwt.claim.sub', 'c2222222-0000-0000-0000-000000000002', true);
SELECT is(
  (SELECT count(*)::int FROM public.scan_handoffs),
  0,
  'other user cannot read my scan_handoffs'
);

SELECT throws_ok(
  $$SELECT public.update_scan_handoff_draft(
    (SELECT id FROM public.scan_handoffs LIMIT 1),
    '{"quantity":"99"}'::jsonb,
    1
  )$$,
  'P0002',
  NULL,
  'other user cannot locate/update my handoff under RLS'
);

-- 7. Viewer cannot create handoffs
SELECT set_config('request.jwt.claim.sub', 'c3333333-0000-0000-0000-000000000003', true);
SELECT throws_ok(
  $$SELECT public.create_scan_handoff(
    (SELECT id FROM public.organizations WHERE organization_code = 'pgtap-ho-org'),
    '8901234567890',
    'EAN13',
    NULL,
    'phone-v',
    ARRAY[]::text[]
  )$$,
  '42501',
  NULL,
  'viewer role cannot create scan handoffs'
);

-- 8. Expiry cleanup marks stale pending handoff as expired
RESET ROLE;
INSERT INTO public.scan_handoffs (id, organization_id, created_by, source_device_id, barcode, format, status, expires_at)
SELECT
  'cd111111-0000-0000-0000-000000000001',
  o.id,
  p.id,
  'phone-1',
  '1234567890128',
  'EAN13',
  'pending',
  now() - interval '1 minute'
FROM public.organizations o, public.profiles p
WHERE o.organization_code = 'pgtap-ho-org'
  AND p.auth_user_id = 'c1111111-0000-0000-0000-000000000001';

SELECT public.expire_stale_scan_handoffs();

SELECT is(
  (SELECT status FROM public.scan_handoffs WHERE id = 'cd111111-0000-0000-0000-000000000001'),
  'expired',
  'expired handoff transitions to expired'
);

SELECT ok(
  EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'scan_handoffs'
  ),
  'scan_handoffs in supabase_realtime publication'
);

SELECT * FROM finish();
ROLLBACK;
