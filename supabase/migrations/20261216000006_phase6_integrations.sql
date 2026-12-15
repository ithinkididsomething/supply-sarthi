-- Phase 6: Computer Vision & Expiry Integration Contracts
-- Blueprint §12, §13, §15 & AGENTS.md §3.7

CREATE TYPE public.cv_event_status AS ENUM (
  'received',
  'pending_review',
  'approved',
  'rejected',
  'invalid',
  'duplicate'
);

CREATE TYPE public.expiry_status AS ENUM ('ok', 'expiring_soon', 'expired');

CREATE TABLE public.integration_clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 100),
  key_hash text NOT NULL UNIQUE,
  scopes text[] NOT NULL DEFAULT ARRAY['cv:ingest', 'expiry:ingest'],
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_integration_clients_org ON public.integration_clients (organization_id);

CREATE TABLE public.cv_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  event_id uuid NOT NULL,
  event_type text NOT NULL,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  batch_id uuid REFERENCES public.batches(id) ON DELETE SET NULL,
  warehouse_id uuid REFERENCES public.warehouses(id) ON DELETE SET NULL,
  location_id uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  quantity numeric(14, 3),
  direction text CHECK (direction IN ('inbound', 'outbound')),
  confidence numeric(5, 4) CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
  low_confidence_flag boolean NOT NULL DEFAULT false,
  status public.cv_event_status NOT NULL DEFAULT 'pending_review',
  raw_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  review_note text NOT NULL DEFAULT '',
  linked_movement_id uuid REFERENCES public.stock_movements(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, event_id)
);

CREATE INDEX idx_cv_events_org_status ON public.cv_events (organization_id, status, created_at DESC);

CREATE TABLE public.batch_expiry_status (
  batch_id uuid PRIMARY KEY REFERENCES public.batches(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  expiry_date date,
  status public.expiry_status NOT NULL,
  days_remaining integer NOT NULL,
  computed_at timestamptz NOT NULL,
  source_version text NOT NULL DEFAULT '1.0',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_batch_expiry_org_status ON public.batch_expiry_status (organization_id, status);

-- Ingest CV event (never touches stock directly; dedupes by event_id; flags unknown/low-confidence)
CREATE OR REPLACE FUNCTION public.ingest_cv_event_record(
  p_org_id uuid,
  p_event_id uuid,
  p_event_type text,
  p_product_id uuid,
  p_batch_id uuid,
  p_warehouse_id uuid,
  p_location_id uuid,
  p_quantity numeric,
  p_direction text,
  p_confidence numeric,
  p_occurred_at timestamptz,
  p_raw_payload jsonb,
  p_client_key_hash text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_client_id uuid;
  v_existing public.cv_events;
  v_valid_product boolean;
  v_valid_warehouse boolean;
  v_status public.cv_event_status;
  v_low_conf boolean;
  v_row public.cv_events;
BEGIN
  IF p_client_key_hash IS NOT NULL THEN
    SELECT id INTO v_client_id
    FROM public.integration_clients
    WHERE organization_id = p_org_id
      AND key_hash = p_client_key_hash
      AND revoked_at IS NULL
      AND 'cv:ingest' = ANY(scopes);

    IF v_client_id IS NULL THEN
      RAISE EXCEPTION 'permission_denied: invalid or revoked integration client' USING ERRCODE = '42501';
    END IF;
    UPDATE public.integration_clients SET last_used_at = now() WHERE id = v_client_id;
  ELSE
    IF NOT public.has_org_role(p_org_id, ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]) THEN
      RAISE EXCEPTION 'permission_denied: insufficient role to ingest cv event' USING ERRCODE = '42501';
    END IF;
  END IF;

  SELECT * INTO v_existing
  FROM public.cv_events
  WHERE organization_id = p_org_id AND event_id = p_event_id;

  IF v_existing.id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'deduplicated', true,
      'id', v_existing.id,
      'status', v_existing.status
    );
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.products WHERE id = p_product_id AND organization_id = p_org_id
  ) INTO v_valid_product;

  SELECT EXISTS (
    SELECT 1 FROM public.warehouses WHERE id = p_warehouse_id AND organization_id = p_org_id
  ) INTO v_valid_warehouse;

  v_low_conf := (p_confidence IS NULL OR p_confidence < 0.85);

  IF NOT v_valid_product OR NOT v_valid_warehouse OR p_quantity IS NULL OR p_quantity <= 0 THEN
    v_status := 'invalid';
  ELSE
    v_status := 'pending_review';
  END IF;

  INSERT INTO public.cv_events (
    organization_id, event_id, event_type, product_id, batch_id, warehouse_id, location_id,
    quantity, direction, confidence, low_confidence_flag, status, raw_payload, occurred_at
  )
  VALUES (
    p_org_id,
    p_event_id,
    p_event_type,
    CASE WHEN v_valid_product THEN p_product_id ELSE NULL END,
    p_batch_id,
    CASE WHEN v_valid_warehouse THEN p_warehouse_id ELSE NULL END,
    p_location_id,
    p_quantity,
    p_direction,
    p_confidence,
    v_low_conf,
    v_status,
    COALESCE(p_raw_payload, '{}'::jsonb),
    COALESCE(p_occurred_at, now())
  )
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'deduplicated', false,
    'id', v_row.id,
    'status', v_row.status,
    'low_confidence_flag', v_row.low_confidence_flag
  );
END;
$$;

-- Approve CV event -> posts movement via receive_stock (inbound) or adjust_stock (outbound)
CREATE OR REPLACE FUNCTION public.approve_cv_event(
  p_cv_event_id uuid,
  p_location_id uuid DEFAULT NULL,
  p_batch_id uuid DEFAULT NULL,
  p_quantity numeric DEFAULT NULL,
  p_note text DEFAULT 'Approved CV detection'
)
RETURNS public.cv_events
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile_id uuid;
  v_ev public.cv_events;
  v_loc_id uuid;
  v_batch_id uuid;
  v_qty numeric;
  v_mov public.stock_movements;
BEGIN
  v_profile_id := public.current_profile_id();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'auth_required: authenticated user profile not found' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_ev FROM public.cv_events WHERE id = p_cv_event_id FOR UPDATE;
  IF v_ev.id IS NULL THEN
    RAISE EXCEPTION 'not_found: cv event not found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.has_org_role(v_ev.organization_id, ARRAY['admin', 'warehouse_manager']::public.app_role[]) THEN
    RAISE EXCEPTION 'permission_denied: only admin or warehouse_manager can approve cv events' USING ERRCODE = '42501';
  END IF;

  IF v_ev.status <> 'pending_review' THEN
    RAISE EXCEPTION 'validation_error: cv event is not pending_review' USING ERRCODE = '22023';
  END IF;

  v_loc_id := COALESCE(p_location_id, v_ev.location_id);
  v_batch_id := COALESCE(p_batch_id, v_ev.batch_id);
  v_qty := COALESCE(p_quantity, v_ev.quantity);

  IF v_ev.product_id IS NULL OR v_loc_id IS NULL OR v_batch_id IS NULL OR v_qty IS NULL OR v_qty <= 0 THEN
    RAISE EXCEPTION 'validation_error: location, batch, and positive quantity are required to approve' USING ERRCODE = '22023';
  END IF;

  IF v_ev.direction = 'inbound' THEN
    v_mov := public.receive_stock(
      v_ev.product_id, v_batch_id, v_loc_id, v_qty, v_ev.event_id,
      COALESCE(NULLIF(trim(p_note), ''), 'CV inbound approval'), 'cv_event', v_ev.id::text
    );
  ELSE
    IF char_length(trim(COALESCE(p_note, ''))) < 3 THEN
      RAISE EXCEPTION 'validation_error: reason is mandatory for outbound cv adjustment' USING ERRCODE = '22023';
    END IF;
    v_mov := public.adjust_stock(
      v_loc_id, v_batch_id, -abs(v_qty), v_ev.event_id, trim(p_note)
    );
  END IF;

  UPDATE public.cv_events
  SET status = 'approved',
      location_id = v_loc_id,
      batch_id = v_batch_id,
      quantity = v_qty,
      reviewed_by = v_profile_id,
      reviewed_at = now(),
      review_note = COALESCE(p_note, ''),
      linked_movement_id = v_mov.id
  WHERE id = p_cv_event_id
  RETURNING * INTO v_ev;

  RETURN v_ev;
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_cv_event(
  p_cv_event_id uuid,
  p_reason text
)
RETURNS public.cv_events
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile_id uuid;
  v_ev public.cv_events;
BEGIN
  v_profile_id := public.current_profile_id();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'auth_required: authenticated user profile not found' USING ERRCODE = '42501';
  END IF;

  IF char_length(trim(COALESCE(p_reason, ''))) < 3 THEN
    RAISE EXCEPTION 'validation_error: rejection reason required' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_ev FROM public.cv_events WHERE id = p_cv_event_id FOR UPDATE;
  IF v_ev.id IS NULL THEN
    RAISE EXCEPTION 'not_found: cv event not found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.has_org_role(v_ev.organization_id, ARRAY['admin', 'warehouse_manager']::public.app_role[]) THEN
    RAISE EXCEPTION 'permission_denied: insufficient role' USING ERRCODE = '42501';
  END IF;

  IF v_ev.status NOT IN ('pending_review', 'invalid') THEN
    RAISE EXCEPTION 'validation_error: cv event cannot be rejected from current status' USING ERRCODE = '22023';
  END IF;

  UPDATE public.cv_events
  SET status = 'rejected',
      reviewed_by = v_profile_id,
      reviewed_at = now(),
      review_note = trim(p_reason)
  WHERE id = p_cv_event_id
  RETURNING * INTO v_ev;

  RETURN v_ev;
END;
$$;

-- Upsert batch expiry status (from external expiry engine only)
CREATE OR REPLACE FUNCTION public.upsert_batch_expiry_status(
  p_batch_id uuid,
  p_expiry_date date,
  p_status public.expiry_status,
  p_days_remaining integer,
  p_computed_at timestamptz,
  p_source_version text DEFAULT '1.0'
)
RETURNS public.batch_expiry_status
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_org_id uuid;
  v_row public.batch_expiry_status;
BEGIN
  SELECT organization_id INTO v_org_id FROM public.batches WHERE id = p_batch_id;
  IF v_org_id IS NULL THEN
    RAISE EXCEPTION 'not_found: batch not found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.has_org_role(v_org_id, ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]) THEN
    RAISE EXCEPTION 'permission_denied: insufficient role' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.batch_expiry_status (
    batch_id, organization_id, expiry_date, status, days_remaining, computed_at, source_version
  )
  VALUES (
    p_batch_id, v_org_id, p_expiry_date, p_status, p_days_remaining, p_computed_at, p_source_version
  )
  ON CONFLICT (batch_id) DO UPDATE SET
    expiry_date = EXCLUDED.expiry_date,
    status = EXCLUDED.status,
    days_remaining = EXCLUDED.days_remaining,
    computed_at = EXCLUDED.computed_at,
    source_version = EXCLUDED.source_version,
    updated_at = now()
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

-- Extend alerts_feed to include pending CV reviews and expiring/expired batches
CREATE OR REPLACE FUNCTION public.alerts_feed(
  p_org_id uuid,
  p_limit integer DEFAULT 50
)
RETURNS TABLE (
  alert_id text,
  alert_type text,
  severity text,
  title text,
  entity_type text,
  entity_id uuid,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  (
    SELECT
      'low_stock:' || ls.product_id::text,
      'low_stock',
      'warning',
      ls.sku || ' - ' || ls.product_name,
      'product',
      ls.product_id,
      now() AS created_at
    FROM public.low_stock(p_org_id, 20) ls
  )
  UNION ALL
  (
    SELECT
      'delivery_failed:' || s.id::text,
      'delivery_failed',
      'critical',
      s.shipment_number || ' - ' || s.destination_address,
      'shipment',
      s.id,
      s.updated_at
    FROM public.shipments s
    WHERE s.organization_id = p_org_id AND s.shipment_status = 'delivery_failed'
  )
  UNION ALL
  (
    SELECT
      'stale_vehicle:' || v.id::text,
      'stale_vehicle',
      'warning',
      v.vehicle_number,
      'vehicle',
      v.id,
      COALESCE(vcl.recorded_at, v.updated_at)
    FROM public.vehicles v
    JOIN public.shipments s ON s.vehicle_id = v.id AND s.shipment_status IN ('dispatched', 'in_transit')
    LEFT JOIN public.vehicle_current_locations vcl ON vcl.vehicle_id = v.id
    WHERE v.organization_id = p_org_id
      AND (vcl.recorded_at IS NULL OR vcl.recorded_at < now() - interval '5 minutes')
  )
  UNION ALL
  (
    SELECT
      'cv_pending:' || c.id::text,
      'cv_pending_review',
      CASE WHEN c.status = 'invalid' OR c.low_confidence_flag THEN 'warning' ELSE 'info' END,
      c.event_type || ' (' || c.status::text || ')',
      'cv_event',
      c.id,
      c.created_at
    FROM public.cv_events c
    WHERE c.organization_id = p_org_id AND c.status IN ('pending_review', 'invalid')
  )
  UNION ALL
  (
    SELECT
      'expiry:' || be.batch_id::text,
      'batch_' || be.status::text,
      CASE WHEN be.status = 'expired' THEN 'critical' ELSE 'warning' END,
      p.sku || ' / ' || b.batch_number || ' (' || be.days_remaining::text || 'd)',
      'product',
      p.id,
      be.computed_at
    FROM public.batch_expiry_status be
    JOIN public.batches b ON b.id = be.batch_id
    JOIN public.products p ON p.id = b.product_id
    WHERE be.organization_id = p_org_id AND be.status IN ('expiring_soon', 'expired')
  )
  ORDER BY created_at DESC
  LIMIT GREATEST(1, LEAST(p_limit, 100));
$$;

REVOKE ALL ON FUNCTION public.ingest_cv_event_record(uuid, uuid, text, uuid, uuid, uuid, uuid, numeric, text, numeric, timestamptz, jsonb, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.approve_cv_event(uuid, uuid, uuid, numeric, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reject_cv_event(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.upsert_batch_expiry_status(uuid, date, public.expiry_status, integer, timestamptz, text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.ingest_cv_event_record(uuid, uuid, text, uuid, uuid, uuid, uuid, numeric, text, numeric, timestamptz, jsonb, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.approve_cv_event(uuid, uuid, uuid, numeric, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reject_cv_event(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_batch_expiry_status(uuid, date, public.expiry_status, integer, timestamptz, text) TO authenticated;

ALTER TABLE public.integration_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cv_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.batch_expiry_status ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.integration_clients, public.cv_events, public.batch_expiry_status FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.cv_events, public.batch_expiry_status FROM authenticated;

CREATE POLICY integration_clients_admin_only ON public.integration_clients
  FOR ALL TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['admin']::public.app_role[]))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['admin']::public.app_role[]));

CREATE POLICY cv_events_select_member ON public.cv_events
  FOR SELECT TO authenticated USING (public.is_org_member(organization_id));

CREATE POLICY batch_expiry_select_member ON public.batch_expiry_status
  FOR SELECT TO authenticated USING (public.is_org_member(organization_id));
