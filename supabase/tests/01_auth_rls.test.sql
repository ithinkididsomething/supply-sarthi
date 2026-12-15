BEGIN;
SELECT plan(18);

-- Setup test auth users (triggers handle_new_user -> public.profiles)
INSERT INTO auth.users (id, instance_id, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, aud, role, created_at, updated_at)
VALUES
  ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'pgtap-admin-a@example.local', 'local-hash', now(), '{}', '{"full_name":"Admin A"}', 'authenticated', 'authenticated', now(), now()),
  ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000', 'pgtap-viewer-a@example.local', 'local-hash', now(), '{}', '{"full_name":"Viewer A"}', 'authenticated', 'authenticated', now(), now()),
  ('33333333-3333-3333-3333-333333333333', '00000000-0000-0000-0000-000000000000', 'pgtap-admin-b@example.local', 'local-hash', now(), '{}', '{"full_name":"Admin B"}', 'authenticated', 'authenticated', now(), now());

-- 1. Profile trigger created profiles for all 3 users
SELECT is(
  (SELECT count(*)::int FROM public.profiles WHERE email LIKE 'pgtap-%@example.local'),
  3,
  'handle_new_user trigger auto-creates profiles'
);

-- 2. Act as Admin A and create Org A
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);

SELECT lives_ok(
  $$SELECT public.create_organization('Org Alpha', 'pgtap-org-a')$$,
  'authenticated user can create Org Alpha'
);

SELECT is(
  (SELECT role::text FROM public.memberships m JOIN public.organizations o ON o.id = m.organization_id WHERE o.organization_code = 'pgtap-org-a'),
  'admin',
  'create_organization assigns creator as admin'
);

SELECT is(
  (SELECT count(*)::int FROM public.audit_logs a JOIN public.organizations o ON o.id = a.organization_id WHERE o.organization_code = 'pgtap-org-a' AND a.action = 'organization.created'),
  1,
  'create_organization writes audit log'
);

-- 3. Act as Admin B and create Org B
SELECT set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true);
SELECT lives_ok(
  $$SELECT public.create_organization('Org Beta', 'pgtap-org-b')$$,
  'Admin B can create Org Beta'
);

-- Add Viewer A into Org A (as superuser setup)
RESET ROLE;
INSERT INTO public.memberships (organization_id, user_id, role, status)
SELECT o.id, p.id, 'viewer', 'active'
FROM public.organizations o, public.profiles p
WHERE o.organization_code = 'pgtap-org-a'
  AND p.auth_user_id = '22222222-2222-2222-2222-222222222222';

-- 4. Org isolation: Admin A cannot see Org B in any table
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);

SELECT is(
  (SELECT count(*)::int FROM public.organizations WHERE organization_code = 'pgtap-org-b'),
  0,
  'Admin A cannot select Org B'
);

SELECT is(
  (SELECT count(*)::int FROM public.profiles WHERE email = 'pgtap-admin-b@example.local'),
  0,
  'Admin A cannot select Org B profile'
);

SELECT is(
  (SELECT count(*)::int FROM public.memberships m JOIN public.organizations o ON o.id = m.organization_id WHERE o.organization_code = 'pgtap-org-b'),
  0,
  'Admin A cannot select Org B memberships'
);

SELECT is(
  (SELECT count(*)::int FROM public.audit_logs a JOIN public.organizations o ON o.id = a.organization_id WHERE o.organization_code = 'pgtap-org-b'),
  0,
  'Admin A cannot select Org B audit_logs'
);

-- 5. Last-admin protection
SELECT throws_ok(
  $$SELECT public.set_member_role(
    (SELECT id FROM public.organizations WHERE organization_code = 'pgtap-org-a'),
    (SELECT id FROM public.profiles WHERE auth_user_id = '11111111-1111-1111-1111-111111111111'),
    'viewer'::public.app_role
  )$$,
  '22023',
  NULL,
  'cannot demote last active admin'
);

SELECT throws_ok(
  $$SELECT public.set_member_status(
    (SELECT id FROM public.organizations WHERE organization_code = 'pgtap-org-a'),
    (SELECT id FROM public.profiles WHERE auth_user_id = '11111111-1111-1111-1111-111111111111'),
    'disabled'::public.membership_status
  )$$,
  '22023',
  NULL,
  'cannot disable last active admin'
);

-- 6. Admin can change Viewer A role
SELECT lives_ok(
  $$SELECT public.set_member_role(
    (SELECT id FROM public.organizations WHERE organization_code = 'pgtap-org-a'),
    (SELECT id FROM public.profiles WHERE auth_user_id = '22222222-2222-2222-2222-222222222222'),
    'inventory_staff'::public.app_role
  )$$,
  'Admin A can promote Viewer A to inventory_staff'
);

-- Revert Viewer A back to viewer for role denial checks
SELECT lives_ok(
  $$SELECT public.set_member_role(
    (SELECT id FROM public.organizations WHERE organization_code = 'pgtap-org-a'),
    (SELECT id FROM public.profiles WHERE auth_user_id = '22222222-2222-2222-2222-222222222222'),
    'viewer'::public.app_role
  )$$,
  'Admin A can set Viewer A back to viewer'
);

-- 7. Viewer A cannot call admin RPCs or read audit_logs
SELECT set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);

SELECT throws_ok(
  $$SELECT public.set_member_role(
    (SELECT id FROM public.organizations WHERE organization_code = 'pgtap-org-a'),
    (SELECT id FROM public.profiles WHERE auth_user_id = '11111111-1111-1111-1111-111111111111'),
    'viewer'::public.app_role
  )$$,
  '42501',
  NULL,
  'viewer cannot call set_member_role'
);

SELECT throws_ok(
  $$SELECT public.update_organization(
    (SELECT id FROM public.organizations WHERE organization_code = 'pgtap-org-a'),
    'Hacked Org'
  )$$,
  '42501',
  NULL,
  'viewer cannot call update_organization'
);

SELECT is(
  (SELECT count(*)::int FROM public.audit_logs),
  0,
  'viewer cannot select audit_logs'
);

-- 8. Anon role has zero access
RESET ROLE;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT set_config('request.jwt.claim.role', 'anon', true);

SELECT throws_ok(
  $$SELECT * FROM public.organizations$$,
  '42501',
  NULL,
  'anon cannot select organizations'
);

SELECT throws_ok(
  $$SELECT public.create_organization('Anon Org', 'anon-org')$$,
  '42501',
  NULL,
  'anon cannot execute create_organization'
);

SELECT * FROM finish();
ROLLBACK;
