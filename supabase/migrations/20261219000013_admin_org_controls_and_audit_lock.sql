-- Restrict list_audit_logs strictly to Executive / Technical Admin ('admin')
-- and Manager ('warehouse_manager'). Inventory Staff and Logistics Staff cannot read audit logs.

CREATE OR REPLACE FUNCTION public.list_audit_logs(
  p_org_id uuid,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  organization_id uuid,
  user_id uuid,
  actor_name text,
  actor_email text,
  action text,
  entity_type text,
  entity_id text,
  details jsonb,
  created_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile_id uuid;
  v_role public.app_role;
  v_limit integer;
  v_offset integer;
BEGIN
  v_profile_id := public.current_profile_id();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'auth_required: authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT m.role INTO v_role
  FROM public.memberships m
  WHERE m.organization_id = p_org_id
    AND m.user_id = v_profile_id
    AND m.status = 'active'
  LIMIT 1;

  IF v_role IS NULL OR v_role NOT IN ('admin', 'warehouse_manager') THEN
    RAISE EXCEPTION 'permission_denied: only admin or manager can access audit logs'
      USING ERRCODE = '42501';
  END IF;

  v_limit := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 200);
  v_offset := GREATEST(COALESCE(p_offset, 0), 0);

  RETURN QUERY
  SELECT
    al.id,
    al.organization_id,
    al.user_id,
    COALESCE(p.full_name, '') AS actor_name,
    COALESCE(p.email, '') AS actor_email,
    al.action,
    al.entity_type,
    al.entity_id,
    al.details,
    al.created_at
  FROM public.audit_logs al
  LEFT JOIN public.profiles p ON p.id = al.user_id
  WHERE al.organization_id = p_org_id
    AND (
      v_role = 'admin'
      OR (
        v_role = 'warehouse_manager'
        AND al.entity_type NOT IN ('integration_client', 'system_setting', 'api_key')
      )
    )
  ORDER BY al.created_at DESC
  LIMIT v_limit
  OFFSET v_offset;
END;
$$;
