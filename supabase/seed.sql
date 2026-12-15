-- SUPPLY SARTHI local-only seed data (fake demo accounts for local Supabase Docker)
-- Do NOT use these credentials anywhere outside local development.

DO $$
DECLARE
  v_org_a uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  v_org_b uuid := 'bbbbbbbb-0000-0000-0000-000000000002';
  v_pw_hash text := extensions.crypt('DemoPass123!', extensions.gen_salt('bf'));
BEGIN
  INSERT INTO auth.users (
    id, instance_id, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, aud, role, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  )
  VALUES
    ('a0000001-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'admin@alpha.local', v_pw_hash, now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Aarav Admin"}', 'authenticated', 'authenticated', now(), now(), '', '', '', ''),
    ('a0000002-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'manager@alpha.local', v_pw_hash, now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Maya Manager"}', 'authenticated', 'authenticated', now(), now(), '', '', '', ''),
    ('a0000003-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'inventory@alpha.local', v_pw_hash, now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Ishaan Inventory"}', 'authenticated', 'authenticated', now(), now(), '', '', '', ''),
    ('a0000004-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000000', 'logistics@alpha.local', v_pw_hash, now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Lakshmi Logistics"}', 'authenticated', 'authenticated', now(), now(), '', '', '', ''),
    ('a0000005-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000000', 'viewer@alpha.local', v_pw_hash, now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Vikram Viewer"}', 'authenticated', 'authenticated', now(), now(), '', '', '', ''),
    ('b0000001-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'admin@beta.local', v_pw_hash, now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Bhavna Beta Admin"}', 'authenticated', 'authenticated', now(), now(), '', '', '', '')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO auth.identities (
    id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
  )
  SELECT
    u.id,
    u.id,
    jsonb_build_object('sub', u.id::text, 'email', u.email),
    'email',
    u.id::text,
    now(),
    now(),
    now()
  FROM auth.users u
  WHERE u.id IN (
    'a0000001-0000-0000-0000-000000000001',
    'a0000002-0000-0000-0000-000000000002',
    'a0000003-0000-0000-0000-000000000003',
    'a0000004-0000-0000-0000-000000000004',
    'a0000005-0000-0000-0000-000000000005',
    'b0000001-0000-0000-0000-000000000001'
  )
  ON CONFLICT DO NOTHING;

  INSERT INTO public.organizations (id, name, organization_code)
  VALUES
    (v_org_a, 'Supply Sarthi Alpha', 'org-alpha'),
    (v_org_b, 'Supply Sarthi Beta', 'org-beta')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.memberships (organization_id, user_id, role, status)
  SELECT v_org_a, p.id, v.role::public.app_role, 'active'::public.membership_status
  FROM (VALUES
    ('a0000001-0000-0000-0000-000000000001'::uuid, 'admin'),
    ('a0000002-0000-0000-0000-000000000002'::uuid, 'warehouse_manager'),
    ('a0000003-0000-0000-0000-000000000003'::uuid, 'inventory_staff'),
    ('a0000004-0000-0000-0000-000000000004'::uuid, 'logistics_staff'),
    ('a0000005-0000-0000-0000-000000000005'::uuid, 'viewer')
  ) AS v(auth_id, role)
  JOIN public.profiles p ON p.auth_user_id = v.auth_id
  ON CONFLICT (organization_id, user_id) DO NOTHING;

  INSERT INTO public.memberships (organization_id, user_id, role, status)
  SELECT v_org_b, p.id, 'admin'::public.app_role, 'active'::public.membership_status
  FROM public.profiles p
  WHERE p.auth_user_id = 'b0000001-0000-0000-0000-000000000001'
  ON CONFLICT (organization_id, user_id) DO NOTHING;
END $$;
