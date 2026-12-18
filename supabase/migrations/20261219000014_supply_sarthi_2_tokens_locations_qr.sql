-- SUPPLY SARTHI 2.0:
-- 1. Operational Request & Token Management (dispatch, receiving, shortage)
-- 2. Location Intelligence (product storage requirements, manual condition inspections)
-- 3. Self-contained JSON QR label generation authorization & audit RPC (admin + manager ONLY)
-- Non-breaking migration: preserves all existing tables, rows, and 4-role RBAC enum.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'request_category') THEN
    CREATE TYPE public.request_category AS ENUM ('dispatch', 'receiving', 'shortage');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'request_status') THEN
    CREATE TYPE public.request_status AS ENUM (
      'draft',
      'submitted',
      'under_review',
      'needs_clarification',
      'approved',
      'rejected',
      'in_progress',
      'partially_received',
      'resolved',
      'closed'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'request_priority') THEN
    CREATE TYPE public.request_priority AS ENUM ('low', 'normal', 'high', 'urgent');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'inspection_source') THEN
    CREATE TYPE public.inspection_source AS ENUM ('manual', 'sensor');
  END IF;
END $$;

-- 1. Operational Requests & Tokens
CREATE TABLE IF NOT EXISTS public.operational_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  token_code text NOT NULL,
  category public.request_category NOT NULL,
  status public.request_status NOT NULL DEFAULT 'submitted',
  priority public.request_priority NOT NULL DEFAULT 'normal',
  title text NOT NULL,
  reference_number text,
  requesting_department text NOT NULL DEFAULT '',
  requested_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  warehouse_id uuid REFERENCES public.warehouses(id) ON DELETE SET NULL,
  linked_shipment_id uuid REFERENCES public.shipments(id) ON DELETE SET NULL,
  destination_or_supplier text NOT NULL DEFAULT '',
  required_date date,
  reason text NOT NULL DEFAULT '',
  handling_notes text NOT NULL DEFAULT '',
  -- Progressive transportation / carrier fields (filled when approved / dispatched)
  carrier_name text,
  carrier_contact text,
  transport_mode text,
  vehicle_registration text,
  driver_name text,
  tracking_reference text,
  freight_cost numeric(12, 2),
  resolution_notes text,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, token_code)
);

CREATE INDEX IF NOT EXISTS idx_op_requests_org_cat_status
  ON public.operational_requests (organization_id, category, status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.request_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.operational_requests(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  batch_id uuid REFERENCES public.batches(id) ON DELETE SET NULL,
  sku_snapshot text NOT NULL DEFAULT '',
  product_name_snapshot text NOT NULL DEFAULT '',
  requested_qty numeric(14, 3) NOT NULL CHECK (requested_qty >= 0),
  actual_qty numeric(14, 3) CHECK (actual_qty IS NULL OR actual_qty >= 0),
  damaged_qty numeric(14, 3) NOT NULL DEFAULT 0 CHECK (damaged_qty >= 0),
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.request_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.operational_requests(id) ON DELETE CASCADE,
  author_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  body text NOT NULL CHECK (char_length(trim(body)) > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.request_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.operational_requests(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.operational_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_activity ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS op_requests_select_org ON public.operational_requests;
CREATE POLICY op_requests_select_org ON public.operational_requests
  FOR SELECT USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS op_requests_insert_role ON public.operational_requests;
CREATE POLICY op_requests_insert_role ON public.operational_requests
  FOR INSERT WITH CHECK (
    (category = 'dispatch' AND public.has_org_role(organization_id, ARRAY['admin', 'warehouse_manager', 'logistics_staff']::public.app_role[]))
    OR (category IN ('receiving', 'shortage') AND public.has_org_role(organization_id, ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]))
  );

DROP POLICY IF EXISTS op_requests_update_role ON public.operational_requests;
CREATE POLICY op_requests_update_role ON public.operational_requests
  FOR UPDATE USING (
    public.has_org_role(organization_id, ARRAY['admin', 'warehouse_manager']::public.app_role[])
    OR (category = 'dispatch' AND public.has_org_role(organization_id, ARRAY['logistics_staff']::public.app_role[]))
    OR (category IN ('receiving', 'shortage') AND public.has_org_role(organization_id, ARRAY['inventory_staff']::public.app_role[]))
  );

DROP POLICY IF EXISTS req_items_select ON public.request_items;
CREATE POLICY req_items_select ON public.request_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.operational_requests r
      WHERE r.id = request_id AND public.is_org_member(r.organization_id)
    )
  );

DROP POLICY IF EXISTS req_comments_select ON public.request_comments;
CREATE POLICY req_comments_select ON public.request_comments
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.operational_requests r
      WHERE r.id = request_id AND public.is_org_member(r.organization_id)
    )
  );

DROP POLICY IF EXISTS req_activity_select ON public.request_activity;
CREATE POLICY req_activity_select ON public.request_activity
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.operational_requests r
      WHERE r.id = request_id AND public.is_org_member(r.organization_id)
    )
  );

-- 2. Location Intelligence: Product Storage Requirements & Manual Inspections
CREATE TABLE IF NOT EXISTS public.product_storage_requirements (
  product_id uuid PRIMARY KEY REFERENCES public.products(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  min_temperature numeric(6, 2),
  max_temperature numeric(6, 2),
  min_humidity numeric(5, 2),
  max_humidity numeric(5, 2),
  light_sensitive boolean NOT NULL DEFAULT false,
  moisture_sensitive boolean NOT NULL DEFAULT false,
  fragile boolean NOT NULL DEFAULT false,
  handling_instructions text NOT NULL DEFAULT '',
  shelf_life_value integer CHECK (shelf_life_value IS NULL OR shelf_life_value > 0),
  shelf_life_unit text CHECK (shelf_life_unit IS NULL OR shelf_life_unit IN ('days', 'weeks', 'months', 'years')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.location_inspections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  location_id uuid NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
  source public.inspection_source NOT NULL DEFAULT 'manual',
  temperature_c numeric(6, 2),
  humidity_pct numeric(5, 2),
  visual_status text NOT NULL DEFAULT 'ok' CHECK (visual_status IN ('ok', 'attention', 'damaged', 'exposure')),
  notes text NOT NULL DEFAULT '',
  inspected_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  observed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_loc_inspections_org_loc
  ON public.location_inspections (organization_id, location_id, observed_at DESC);

ALTER TABLE public.product_storage_requirements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.location_inspections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS prod_storage_req_select ON public.product_storage_requirements;
CREATE POLICY prod_storage_req_select ON public.product_storage_requirements
  FOR SELECT USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS prod_storage_req_write ON public.product_storage_requirements;
CREATE POLICY prod_storage_req_write ON public.product_storage_requirements
  FOR ALL USING (
    public.has_org_role(
      organization_id,
      ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]
    )
  );

DROP POLICY IF EXISTS loc_inspections_select ON public.location_inspections;
CREATE POLICY loc_inspections_select ON public.location_inspections
  FOR SELECT USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS loc_inspections_insert ON public.location_inspections;
CREATE POLICY loc_inspections_insert ON public.location_inspections
  FOR INSERT WITH CHECK (
    public.has_org_role(
      organization_id,
      ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]
    )
  );

-- 3. Backend-enforced QR Label Generation Authorization & Audit RPC
-- STRICTLY Executive / Technical Admin ('admin') and Manager ('warehouse_manager') ONLY.
CREATE OR REPLACE FUNCTION public.log_qr_label_generation(
  p_org_id uuid,
  p_sku text,
  p_batch_number text DEFAULT NULL,
  p_label_count integer DEFAULT 1
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.has_org_role(p_org_id, ARRAY['admin', 'warehouse_manager']::public.app_role[]) THEN
    RAISE EXCEPTION 'permission_denied: only admin or manager can generate QR labels'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.audit_logs (organization_id, user_id, action, entity_type, entity_id, details)
  VALUES (
    p_org_id,
    public.current_profile_id(),
    'qr_label.generated',
    'qr_label',
    p_sku,
    jsonb_build_object(
      'sku', p_sku,
      'batch_number', p_batch_number,
      'label_count', GREATEST(COALESCE(p_label_count, 1), 1)
    )
  );

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.log_qr_label_generation(uuid, text, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_qr_label_generation(uuid, text, text, integer) TO authenticated;
