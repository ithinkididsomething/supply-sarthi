-- Phase 1: Single-round-trip auth context RPC + idempotent create_organization guard.
-- Note: 20261216000008_fix_ingest_location_race.sql already exists, so this uses 000009.

CREATE OR REPLACE FUNCTION public.get_my_context()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_auth_uid uuid;
  v_profile public.profiles;
  v_active jsonb;
  v_invited jsonb;
  v_disabled jsonb;
BEGIN
  v_auth_uid := auth.uid();
  IF v_auth_uid IS NULL THEN
    RAISE EXCEPTION 'auth_required: authentication required'
      USING ERRCODE = '42501';
  END IF;

  SELECT *
  INTO v_profile
  FROM public.profiles
  WHERE auth_user_id = v_auth_uid
  LIMIT 1;

  IF v_profile.id IS NULL THEN
    RETURN jsonb_build_object(
      'profile', NULL,
      'memberships', '[]'::jsonb,
      'pending_invitations', '[]'::jsonb,
      'disabled_memberships', '[]'::jsonb
    );
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', m.id,
        'organization_id', m.organization_id,
        'user_id', m.user_id,
        'role', m.role,
        'status', m.status,
        'organization', to_jsonb(o.*)
      )
      ORDER BY m.created_at ASC
    ),
    '[]'::jsonb
  )
  INTO v_active
  FROM public.memberships m
  JOIN public.organizations o ON o.id = m.organization_id
  WHERE m.user_id = v_profile.id
    AND m.status = 'active';

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', m.id,
        'organization_id', m.organization_id,
        'user_id', m.user_id,
        'role', m.role,
        'status', m.status,
        'organization', to_jsonb(o.*)
      )
      ORDER BY m.created_at ASC
    ),
    '[]'::jsonb
  )
  INTO v_invited
  FROM public.memberships m
  JOIN public.organizations o ON o.id = m.organization_id
  WHERE m.user_id = v_profile.id
    AND m.status = 'invited';

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', m.id,
        'organization_id', m.organization_id,
        'user_id', m.user_id,
        'role', m.role,
        'status', m.status,
        'organization', to_jsonb(o.*)
      )
      ORDER BY m.created_at ASC
    ),
    '[]'::jsonb
  )
  INTO v_disabled
  FROM public.memberships m
  JOIN public.organizations o ON o.id = m.organization_id
  WHERE m.user_id = v_profile.id
    AND m.status = 'disabled';

  RETURN jsonb_build_object(
    'profile', to_jsonb(v_profile.*),
    'memberships', v_active,
    'pending_invitations', v_invited,
    'disabled_memberships', v_disabled
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_context() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_context() TO authenticated;

-- Idempotent guard: if caller already admins an organization with the same normalized name,
-- return that existing organization instead of creating a duplicate.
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
  v_norm_name text;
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

  v_norm_name := lower(regexp_replace(v_clean_name, '\s+', ' ', 'g'));

  -- Serialize concurrent create_organization calls for the same profile.
  PERFORM pg_advisory_xact_lock(hashtextextended(v_profile_id::text || ':create_org', 0));

  SELECT o.*
  INTO v_org
  FROM public.organizations o
  JOIN public.memberships m ON m.organization_id = o.id
  WHERE m.user_id = v_profile_id
    AND m.role = 'admin'
    AND m.status = 'active'
    AND lower(regexp_replace(trim(o.name), '\s+', ' ', 'g')) = v_norm_name
  ORDER BY o.created_at ASC
  LIMIT 1;

  IF v_org.id IS NOT NULL THEN
    RETURN v_org;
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

REVOKE ALL ON FUNCTION public.create_organization(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_organization(text, text) TO authenticated;
