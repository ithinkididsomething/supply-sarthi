-- Phase 4-Role RBAC Upgrade:
-- 1. Non-breaking product_conditions table + RLS (supports normal, damaged, requires_inspection, quarantined)
-- 2. Role-scoped audit log read RPC (admin = full, warehouse_manager = operational, staff = own/domain)
-- 3. Admin-only integration health summary RPC (NEVER exposes key_hash, API keys, or secrets)
-- Note: Existing app_role enum ('warehouse_manager', 'viewer') is preserved for zero-downtime compatibility.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'product_condition_status') THEN
    CREATE TYPE public.product_condition_status AS ENUM (
      'normal',
      'damaged',
      'requires_inspection',
      'quarantined'
    );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.product_conditions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  batch_id uuid REFERENCES public.batches(id) ON DELETE SET NULL,
  location_id uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  condition public.product_condition_status NOT NULL,
  quantity_affected numeric(14, 3) CHECK (quantity_affected IS NULL OR quantity_affected >= 0),
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'cv_event', 'inspection')),
  cv_event_id uuid REFERENCES public.cv_events(id) ON DELETE SET NULL,
  notes text NOT NULL DEFAULT '',
  reported_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  observed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_product_conditions_org_observed
  ON public.product_conditions (organization_id, observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_product_conditions_org_condition
  ON public.product_conditions (organization_id, condition);
CREATE INDEX IF NOT EXISTS idx_product_conditions_product
  ON public.product_conditions (product_id, observed_at DESC);

ALTER TABLE public.product_conditions ENABLE ROW LEVEL SECURITY;

-- All active org members can view product conditions relevant to their work (cross-role visibility)
DROP POLICY IF EXISTS product_conditions_select_org ON public.product_conditions;
CREATE POLICY product_conditions_select_org
  ON public.product_conditions
  FOR SELECT
  USING (public.is_org_member(organization_id));

-- Only admin, warehouse_manager (Manager), and inventory_staff may insert/record condition observations
DROP POLICY IF EXISTS product_conditions_insert_authorized ON public.product_conditions;
CREATE POLICY product_conditions_insert_authorized
  ON public.product_conditions
  FOR INSERT
  WITH CHECK (
    public.has_org_role(
      organization_id,
      ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]
    )
  );

-- Authorized RPC to record a product condition observation and log an immutable audit entry
CREATE OR REPLACE FUNCTION public.record_product_condition(
  p_org_id uuid,
  p_product_id uuid,
  p_condition public.product_condition_status,
  p_batch_id uuid DEFAULT NULL,
  p_location_id uuid DEFAULT NULL,
  p_quantity_affected numeric DEFAULT NULL,
  p_source text DEFAULT 'manual',
  p_cv_event_id uuid DEFAULT NULL,
  p_notes text DEFAULT ''
)
RETURNS public.product_conditions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile_id uuid;
  v_row public.product_conditions;
  v_valid_product boolean;
BEGIN
  IF NOT public.has_org_role(
    p_org_id,
    ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]
  ) THEN
    RAISE EXCEPTION 'permission_denied: insufficient role to record product condition'
      USING ERRCODE = '42501';
  END IF;

  IF p_source NOT IN ('manual', 'cv_event', 'inspection') THEN
    RAISE EXCEPTION 'invalid_input: unsupported condition source'
      USING ERRCODE = '22023';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.products
    WHERE id = p_product_id AND organization_id = p_org_id
  ) INTO v_valid_product;

  IF NOT v_valid_product THEN
    RAISE EXCEPTION 'not_found: product not found in organization'
      USING ERRCODE = '22023';
  END IF;

  v_profile_id := public.current_profile_id();

  INSERT INTO public.product_conditions (
    organization_id,
    product_id,
    batch_id,
    location_id,
    condition,
    quantity_affected,
    source,
    cv_event_id,
    notes,
    reported_by
  )
  VALUES (
    p_org_id,
    p_product_id,
    p_batch_id,
    p_location_id,
    p_condition,
    p_quantity_affected,
    p_source,
    p_cv_event_id,
    COALESCE(trim(p_notes), ''),
    v_profile_id
  )
  RETURNING * INTO v_row;

  INSERT INTO public.audit_logs (organization_id, user_id, action, entity_type, entity_id, details)
  VALUES (
    p_org_id,
    v_profile_id,
    'product_condition.recorded',
    'product_condition',
    v_row.id::text,
    jsonb_build_object(
      'product_id', p_product_id,
      'batch_id', p_batch_id,
      'location_id', p_location_id,
      'condition', p_condition,
      'quantity_affected', p_quantity_affected,
      'source', p_source
    )
  );

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.record_product_condition(
  uuid, uuid, public.product_condition_status, uuid, uuid, numeric, text, uuid, text
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_product_condition(
  uuid, uuid, public.product_condition_status, uuid, uuid, numeric, text, uuid, text
) TO authenticated;

-- Role-scoped read-only audit log query
-- admin: full org audit log
-- warehouse_manager (Manager): operational audit logs (excludes technical/integration configuration events)
-- inventory_staff: own actions + inventory/product/condition/cv events
-- logistics_staff: own actions + shipment/vehicle/tracking events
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

  IF v_role IS NULL THEN
    RAISE EXCEPTION 'permission_denied: not an active organization member' USING ERRCODE = '42501';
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
      OR (
        v_role = 'inventory_staff'
        AND (
          al.user_id = v_profile_id
          OR al.entity_type IN ('product', 'batch', 'stock_movement', 'product_condition', 'location', 'cv_event')
        )
      )
      OR (
        v_role = 'logistics_staff'
        AND (
          al.user_id = v_profile_id
          OR al.entity_type IN ('shipment', 'vehicle', 'tracking_event', 'route')
        )
      )
    )
  ORDER BY al.created_at DESC
  LIMIT v_limit
  OFFSET v_offset;
END;
$$;

REVOKE ALL ON FUNCTION public.list_audit_logs(uuid, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_audit_logs(uuid, integer, integer) TO authenticated;

-- Admin-only, secret-free integration & subsystem health summary
-- NEVER selects or returns key_hash, credentials, tokens, or environment secrets.
CREATE OR REPLACE FUNCTION public.get_integration_health_summary(p_org_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_clients jsonb;
  v_cv_pending integer;
  v_cv_total integer;
  v_expiry_count integer;
  v_expiry_soon integer;
  v_expired integer;
  v_condition_alerts integer;
BEGIN
  IF NOT public.has_org_role(p_org_id, ARRAY['admin']::public.app_role[]) THEN
    RAISE EXCEPTION 'permission_denied: technical admin role required'
      USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', ic.id,
        'name', ic.name,
        'scopes', ic.scopes,
        'is_active', (ic.revoked_at IS NULL),
        'last_used_at', ic.last_used_at,
        'created_at', ic.created_at
      )
      ORDER BY ic.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_clients
  FROM public.integration_clients ic
  WHERE ic.organization_id = p_org_id;

  SELECT
    COUNT(*) FILTER (WHERE status = 'pending_review')::integer,
    COUNT(*)::integer
  INTO v_cv_pending, v_cv_total
  FROM public.cv_events
  WHERE organization_id = p_org_id;

  SELECT
    COUNT(*)::integer,
    COUNT(*) FILTER (WHERE status = 'expiring_soon')::integer,
    COUNT(*) FILTER (WHERE status = 'expired')::integer
  INTO v_expiry_count, v_expiry_soon, v_expired
  FROM public.batch_expiry_status
  WHERE organization_id = p_org_id;

  SELECT COUNT(*)::integer
  INTO v_condition_alerts
  FROM public.product_conditions
  WHERE organization_id = p_org_id
    AND condition IN ('damaged', 'requires_inspection', 'quarantined');

  RETURN jsonb_build_object(
    'clients', v_clients,
    'cv_events_pending', COALESCE(v_cv_pending, 0),
    'cv_events_total', COALESCE(v_cv_total, 0),
    'expiry_tracked_batches', COALESCE(v_expiry_count, 0),
    'expiry_expiring_soon', COALESCE(v_expiry_soon, 0),
    'expiry_expired', COALESCE(v_expired, 0),
    'condition_alerts', COALESCE(v_condition_alerts, 0),
    'checked_at', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_integration_health_summary(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_integration_health_summary(uuid) TO authenticated;
