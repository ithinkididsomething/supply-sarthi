BEGIN;
SELECT plan(8);

INSERT INTO auth.users (id, instance_id, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, aud, role, created_at, updated_at)
VALUES
  ('b1111111-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'ctx-admin@example.local', 'local-hash', now(), '{}', '{"full_name":"Ctx Admin"}', 'authenticated', 'authenticated', now(), now()),
  ('b2222222-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'ctx-invited@example.local', 'local-hash', now(), '{}', '{"full_name":"Ctx Invited"}', 'authenticated', 'authenticated', now(), now()),
  ('b3333333-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'ctx-disabled@example.local', 'local-hash', now(), '{}', '{"full_name":"Ctx Disabled"}', 'authenticated', 'authenticated', now(), now());

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'b1111111-0000-0000-0000-000000000001', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);

-- 1. Create org and verify idempotent duplicate returns same org
SELECT is(
  (public.create_organization('  Supply   Hub  ', 'pgtap-ctx-hub')).id,
  (public.create_organization('supply hub', 'pgtap-ctx-hub-2')).id,
  'create_organization returns existing org for same normalized name'
);

SELECT is(
  (SELECT count(*)::int FROM public.organizations WHERE lower(regexp_replace(trim(name), '\s+', ' ', 'g')) = 'supply hub'),
  1,
  'create_organization does not create duplicate org'
);

-- 2. get_my_context returns profile + active memberships in one call
SELECT is(
  (public.get_my_context() -> 'profile' ->> 'email'),
  'ctx-admin@example.local',
  'get_my_context returns caller profile'
);

SELECT is(
  jsonb_array_length(public.get_my_context() -> 'memberships'),
  1,
  'get_my_context returns active memberships'
);

-- Seed invited and disabled memberships
RESET ROLE;
INSERT INTO public.memberships (organization_id, user_id, role, status)
SELECT o.id, p.id, 'inventory_staff', 'invited'
FROM public.organizations o, public.profiles p
WHERE o.organization_code = 'pgtap-ctx-hub'
  AND p.auth_user_id = 'b2222222-0000-0000-0000-000000000002';

INSERT INTO public.memberships (organization_id, user_id, role, status)
SELECT o.id, p.id, 'viewer', 'disabled'
FROM public.organizations o, public.profiles p
WHERE o.organization_code = 'pgtap-ctx-hub'
  AND p.auth_user_id = 'b3333333-0000-0000-0000-000000000003';

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'b2222222-0000-0000-0000-000000000002', true);

-- 3. Invited user sees pending_invitations and zero active memberships
SELECT is(
  jsonb_array_length(public.get_my_context() -> 'pending_invitations'),
  1,
  'invited user receives pending_invitations'
);

SELECT is(
  jsonb_array_length(public.get_my_context() -> 'memberships'),
  0,
  'invited user has zero active memberships'
);

-- 4. Disabled user sees disabled_memberships
SELECT set_config('request.jwt.claim.sub', 'b3333333-0000-0000-0000-000000000003', true);
SELECT is(
  jsonb_array_length(public.get_my_context() -> 'disabled_memberships'),
  1,
  'disabled user receives disabled_memberships'
);

-- 5. Anon cannot execute get_my_context
RESET ROLE;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT set_config('request.jwt.claim.role', 'anon', true);

SELECT throws_ok(
  $$SELECT public.get_my_context()$$,
  '42501',
  NULL,
  'anon cannot execute get_my_context'
);

SELECT * FROM finish();
ROLLBACK;
