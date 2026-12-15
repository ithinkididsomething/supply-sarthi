-- Phase 1: Auth, Organizations, Profiles, Memberships, Audit Logs & RLS
-- Blueprint §6.2 (A, B, C, O) & AGENTS.md §3.4

-- 1. Enums
CREATE TYPE public.app_role AS ENUM (
  'admin',
  'warehouse_manager',
  'inventory_staff',
  'logistics_staff',
  'viewer'
);

CREATE TYPE public.membership_status AS ENUM (
  'active',
  'invited',
  'disabled'
);

-- 2. Updated-at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- 3. Tables
CREATE TABLE public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 120),
  organization_code text NOT NULL UNIQUE CHECK (organization_code ~ '^[a-z0-9-]{3,40}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_organizations_updated_at
  BEFORE UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  email text NOT NULL,
  phone text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role public.app_role NOT NULL DEFAULT 'viewer',
  status public.membership_status NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, user_id)
);

CREATE INDEX idx_memberships_org ON public.memberships (organization_id);
CREATE INDEX idx_memberships_user ON public.memberships (user_id);

CREATE TRIGGER trg_memberships_updated_at
  BEFORE UPDATE ON public.memberships
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_org_created ON public.audit_logs (organization_id, created_at DESC);

-- 4. Auto-create profile when auth.users row is inserted
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (auth_user_id, full_name, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
    COALESCE(NEW.email, '')
  )
  ON CONFLICT (auth_user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 5. SECURITY DEFINER non-recursive RLS helpers
CREATE OR REPLACE FUNCTION public.current_profile_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT id
  FROM public.profiles
  WHERE auth_user_id = auth.uid()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_org_member(p_org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.memberships m
    JOIN public.profiles p ON p.id = m.user_id
    WHERE m.organization_id = p_org_id
      AND p.auth_user_id = auth.uid()
      AND m.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.has_org_role(p_org_id uuid, p_roles public.app_role[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.memberships m
    JOIN public.profiles p ON p.id = m.user_id
    WHERE m.organization_id = p_org_id
      AND p.auth_user_id = auth.uid()
      AND m.status = 'active'
      AND m.role = ANY(p_roles)
  );
$$;

CREATE OR REPLACE FUNCTION public.shares_org_with_profile(p_target_profile_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.memberships m_self
    JOIN public.profiles p_self ON p_self.id = m_self.user_id
    JOIN public.memberships m_other ON m_other.organization_id = m_self.organization_id
    WHERE p_self.auth_user_id = auth.uid()
      AND m_self.status = 'active'
      AND m_other.user_id = p_target_profile_id
  );
$$;

REVOKE ALL ON FUNCTION public.current_profile_id() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_org_member(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.has_org_role(uuid, public.app_role[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.shares_org_with_profile(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_profile_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_org_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_org_role(uuid, public.app_role[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.shares_org_with_profile(uuid) TO authenticated;

-- 6. Server-side RPCs
CREATE OR REPLACE FUNCTION public.log_audit(
  p_org_id uuid,
  p_action text,
  p_entity_type text,
  p_entity_id text DEFAULT NULL,
  p_details jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile_id uuid;
  v_log_id uuid;
BEGIN
  v_profile_id := public.current_profile_id();
  IF v_profile_id IS NULL OR NOT public.is_org_member(p_org_id) THEN
    RAISE EXCEPTION 'permission_denied: caller is not an active member of organization'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.audit_logs (organization_id, user_id, action, entity_type, entity_id, details)
  VALUES (p_org_id, v_profile_id, p_action, p_entity_type, p_entity_id, COALESCE(p_details, '{}'::jsonb))
  RETURNING id INTO v_log_id;

  RETURN v_log_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_organization(
  p_name text,
  p_code text DEFAULT NULL
)
RETURNS public.organizations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile_id uuid;
  v_clean_name text;
  v_code text;
  v_org public.organizations;
BEGIN
  v_profile_id := public.current_profile_id();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'auth_required: authenticated user profile not found'
      USING ERRCODE = '42501';
  END IF;

  v_clean_name := trim(COALESCE(p_name, ''));
  IF char_length(v_clean_name) < 2 OR char_length(v_clean_name) > 120 THEN
    RAISE EXCEPTION 'validation_error: organization name must be between 2 and 120 characters'
      USING ERRCODE = '22023';
  END IF;

  IF p_code IS NOT NULL AND trim(p_code) <> '' THEN
    v_code := lower(trim(p_code));
  ELSE
    v_code := lower(regexp_replace(v_clean_name, '[^a-zA-Z0-9]+', '-', 'g'));
    v_code := trim(both '-' FROM v_code);
    IF char_length(v_code) < 3 THEN
      v_code := 'org';
    END IF;
    v_code := left(v_code, 30) || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);
  END IF;

  INSERT INTO public.organizations (name, organization_code)
  VALUES (v_clean_name, v_code)
  RETURNING * INTO v_org;

  INSERT INTO public.memberships (organization_id, user_id, role, status)
  VALUES (v_org.id, v_profile_id, 'admin', 'active');

  INSERT INTO public.audit_logs (organization_id, user_id, action, entity_type, entity_id, details)
  VALUES (
    v_org.id,
    v_profile_id,
    'organization.created',
    'organization',
    v_org.id::text,
    jsonb_build_object('name', v_org.name, 'organization_code', v_org.organization_code)
  );

  RETURN v_org;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_organization(
  p_org_id uuid,
  p_name text
)
RETURNS public.organizations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile_id uuid;
  v_clean_name text;
  v_org public.organizations;
BEGIN
  v_profile_id := public.current_profile_id();
  IF v_profile_id IS NULL OR NOT public.has_org_role(p_org_id, ARRAY['admin']::public.app_role[]) THEN
    RAISE EXCEPTION 'permission_denied: admin role required'
      USING ERRCODE = '42501';
  END IF;

  v_clean_name := trim(COALESCE(p_name, ''));
  IF char_length(v_clean_name) < 2 OR char_length(v_clean_name) > 120 THEN
    RAISE EXCEPTION 'validation_error: organization name must be between 2 and 120 characters'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.organizations
  SET name = v_clean_name
  WHERE id = p_org_id
  RETURNING * INTO v_org;

  IF v_org.id IS NULL THEN
    RAISE EXCEPTION 'not_found: organization not found'
      USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.audit_logs (organization_id, user_id, action, entity_type, entity_id, details)
  VALUES (
    p_org_id,
    v_profile_id,
    'organization.updated',
    'organization',
    p_org_id::text,
    jsonb_build_object('name', v_clean_name)
  );

  RETURN v_org;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_member_role(
  p_org_id uuid,
  p_target_user_id uuid,
  p_role public.app_role
)
RETURNS public.memberships
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_profile_id uuid;
  v_membership public.memberships;
  v_other_active_admins integer;
BEGIN
  v_actor_profile_id := public.current_profile_id();
  IF v_actor_profile_id IS NULL OR NOT public.has_org_role(p_org_id, ARRAY['admin']::public.app_role[]) THEN
    RAISE EXCEPTION 'permission_denied: admin role required'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_membership
  FROM public.memberships
  WHERE organization_id = p_org_id
    AND user_id = p_target_user_id
  FOR UPDATE;

  IF v_membership.id IS NULL THEN
    RAISE EXCEPTION 'not_found: membership not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_membership.role = 'admin' AND v_membership.status = 'active' AND p_role <> 'admin' THEN
    SELECT count(*) INTO v_other_active_admins
    FROM public.memberships
    WHERE organization_id = p_org_id
      AND role = 'admin'
      AND status = 'active'
      AND user_id <> p_target_user_id;

    IF v_other_active_admins = 0 THEN
      RAISE EXCEPTION 'validation_error: cannot remove the last active admin'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  UPDATE public.memberships
  SET role = p_role
  WHERE id = v_membership.id
  RETURNING * INTO v_membership;

  INSERT INTO public.audit_logs (organization_id, user_id, action, entity_type, entity_id, details)
  VALUES (
    p_org_id,
    v_actor_profile_id,
    'membership.role_updated',
    'membership',
    v_membership.id::text,
    jsonb_build_object('target_user_id', p_target_user_id, 'role', p_role)
  );

  RETURN v_membership;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_member_status(
  p_org_id uuid,
  p_target_user_id uuid,
  p_status public.membership_status
)
RETURNS public.memberships
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_profile_id uuid;
  v_membership public.memberships;
  v_other_active_admins integer;
BEGIN
  v_actor_profile_id := public.current_profile_id();
  IF v_actor_profile_id IS NULL OR NOT public.has_org_role(p_org_id, ARRAY['admin']::public.app_role[]) THEN
    RAISE EXCEPTION 'permission_denied: admin role required'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_membership
  FROM public.memberships
  WHERE organization_id = p_org_id
    AND user_id = p_target_user_id
  FOR UPDATE;

  IF v_membership.id IS NULL THEN
    RAISE EXCEPTION 'not_found: membership not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_membership.role = 'admin' AND v_membership.status = 'active' AND p_status <> 'active' THEN
    SELECT count(*) INTO v_other_active_admins
    FROM public.memberships
    WHERE organization_id = p_org_id
      AND role = 'admin'
      AND status = 'active'
      AND user_id <> p_target_user_id;

    IF v_other_active_admins = 0 THEN
      RAISE EXCEPTION 'validation_error: cannot disable the last active admin'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  UPDATE public.memberships
  SET status = p_status
  WHERE id = v_membership.id
  RETURNING * INTO v_membership;

  INSERT INTO public.audit_logs (organization_id, user_id, action, entity_type, entity_id, details)
  VALUES (
    p_org_id,
    v_actor_profile_id,
    'membership.status_updated',
    'membership',
    v_membership.id::text,
    jsonb_build_object('target_user_id', p_target_user_id, 'status', p_status)
  );

  RETURN v_membership;
END;
$$;

REVOKE ALL ON FUNCTION public.log_audit(uuid, text, text, text, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_organization(text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_organization(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_member_role(uuid, uuid, public.app_role) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_member_status(uuid, uuid, public.membership_status) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.log_audit(uuid, text, text, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_organization(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_organization(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_member_role(uuid, uuid, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_member_status(uuid, uuid, public.membership_status) TO authenticated;

-- 7. Enable RLS on EVERY public table & revoke broad client writes
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

REVOKE INSERT, UPDATE, DELETE ON public.organizations FROM anon, authenticated;
REVOKE INSERT, DELETE ON public.profiles FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.memberships FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.audit_logs FROM anon, authenticated;
REVOKE SELECT ON public.organizations, public.profiles, public.memberships, public.audit_logs FROM anon;

-- Organizations policies
CREATE POLICY organizations_select_member
  ON public.organizations FOR SELECT TO authenticated
  USING (public.is_org_member(id));

-- Profiles policies
CREATE POLICY profiles_select_self_or_org
  ON public.profiles FOR SELECT TO authenticated
  USING (auth_user_id = auth.uid() OR public.shares_org_with_profile(id));

CREATE POLICY profiles_update_self
  ON public.profiles FOR UPDATE TO authenticated
  USING (auth_user_id = auth.uid())
  WITH CHECK (auth_user_id = auth.uid());

-- Memberships policies
CREATE POLICY memberships_select_org
  ON public.memberships FOR SELECT TO authenticated
  USING (public.is_org_member(organization_id));

-- Audit logs policies
CREATE POLICY audit_logs_select_admin_or_manager
  ON public.audit_logs FOR SELECT TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['admin', 'warehouse_manager']::public.app_role[]));
