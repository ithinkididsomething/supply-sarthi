-- Phase 3: Logistics & Dispatch
-- Blueprint §6.2 (J–L), §7.3 & AGENTS.md §3.1–3.6

-- 1. Enums & Sequence
CREATE TYPE public.vehicle_operational_status AS ENUM (
  'available',
  'assigned',
  'in_transit',
  'maintenance',
  'inactive'
);

CREATE TYPE public.shipment_status AS ENUM (
  'draft',
  'ready',
  'assigned',
  'dispatched',
  'in_transit',
  'delivery_failed',
  'delivered',
  'cancelled'
);

CREATE SEQUENCE public.shipment_number_seq START 1001;

-- 2. Tables
CREATE TABLE public.vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  vehicle_number text NOT NULL CHECK (char_length(trim(vehicle_number)) BETWEEN 2 AND 40),
  vehicle_type text NOT NULL DEFAULT 'Truck',
  capacity numeric(12, 2) CHECK (capacity IS NULL OR capacity > 0),
  operational_status public.vehicle_operational_status NOT NULL DEFAULT 'available',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, vehicle_number)
);

CREATE INDEX idx_vehicles_org ON public.vehicles (organization_id);

CREATE TRIGGER trg_vehicles_updated_at
  BEFORE UPDATE ON public.vehicles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.shipments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  warehouse_id uuid NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  vehicle_id uuid REFERENCES public.vehicles(id) ON DELETE RESTRICT,
  shipment_number text NOT NULL,
  destination_address text NOT NULL CHECK (char_length(trim(destination_address)) >= 3),
  destination_latitude double precision,
  destination_longitude double precision,
  shipment_status public.shipment_status NOT NULL DEFAULT 'draft',
  scheduled_dispatch timestamptz,
  actual_dispatch timestamptz,
  delivered_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, shipment_number)
);

CREATE INDEX idx_shipments_org_status ON public.shipments (organization_id, shipment_status, created_at DESC);
CREATE INDEX idx_shipments_vehicle ON public.shipments (vehicle_id) WHERE vehicle_id IS NOT NULL;

CREATE TRIGGER trg_shipments_updated_at
  BEFORE UPDATE ON public.shipments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.shipment_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  shipment_id uuid NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  batch_id uuid NOT NULL REFERENCES public.batches(id) ON DELETE RESTRICT,
  quantity numeric(14, 3) NOT NULL CHECK (quantity > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (shipment_id, batch_id, product_id)
);

CREATE INDEX idx_shipment_items_shipment ON public.shipment_items (shipment_id);
CREATE INDEX idx_shipment_items_product ON public.shipment_items (product_id);

CREATE TABLE public.shipment_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  shipment_id uuid NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  shipment_item_id uuid NOT NULL REFERENCES public.shipment_items(id) ON DELETE CASCADE,
  location_id uuid NOT NULL REFERENCES public.locations(id) ON DELETE RESTRICT,
  batch_id uuid NOT NULL REFERENCES public.batches(id) ON DELETE RESTRICT,
  quantity numeric(14, 3) NOT NULL CHECK (quantity > 0),
  released boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_shipment_allocations_shipment ON public.shipment_allocations (shipment_id);

CREATE TABLE public.shipment_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  shipment_id uuid NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  from_status public.shipment_status,
  to_status public.shipment_status NOT NULL,
  changed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_shipment_history_shipment ON public.shipment_status_history (shipment_id, created_at ASC);

-- 3. Table-driven transition engine
CREATE TABLE public.shipment_allowed_transitions (
  from_status public.shipment_status NOT NULL,
  to_status public.shipment_status NOT NULL,
  PRIMARY KEY (from_status, to_status)
);

INSERT INTO public.shipment_allowed_transitions (from_status, to_status) VALUES
  ('draft', 'ready'),
  ('draft', 'cancelled'),
  ('ready', 'assigned'),
  ('ready', 'cancelled'),
  ('assigned', 'dispatched'),
  ('assigned', 'cancelled'),
  ('dispatched', 'in_transit'),
  ('in_transit', 'delivered'),
  ('in_transit', 'delivery_failed'),
  ('delivery_failed', 'in_transit');

CREATE OR REPLACE FUNCTION public.assert_shipment_transition(
  p_from public.shipment_status,
  p_to public.shipment_status
)
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.shipment_allowed_transitions
    WHERE from_status = p_from AND to_status = p_to
  ) THEN
    RAISE EXCEPTION 'validation_error: invalid shipment transition from % to %', p_from, p_to
      USING ERRCODE = '22023';
  END IF;
END;
$$;

-- 4. Shipment RPCs
CREATE OR REPLACE FUNCTION public.create_shipment(
  p_warehouse_id uuid,
  p_destination_address text,
  p_dest_lat double precision DEFAULT NULL,
  p_dest_lng double precision DEFAULT NULL,
  p_scheduled_dispatch timestamptz DEFAULT NULL
)
RETURNS public.shipments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile_id uuid;
  v_org_id uuid;
  v_num text;
  v_shipment public.shipments;
BEGIN
  v_profile_id := public.current_profile_id();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'auth_required: authenticated user profile not found' USING ERRCODE = '42501';
  END IF;

  SELECT organization_id INTO v_org_id FROM public.warehouses WHERE id = p_warehouse_id;
  IF v_org_id IS NULL THEN
    RAISE EXCEPTION 'not_found: warehouse not found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.has_org_role(v_org_id, ARRAY['admin', 'warehouse_manager', 'logistics_staff']::public.app_role[]) THEN
    RAISE EXCEPTION 'permission_denied: insufficient role to create shipment' USING ERRCODE = '42501';
  END IF;

  v_num := 'SHP-' || to_char(now(), 'YYYYMMDD') || '-' || nextval('public.shipment_number_seq')::text;

  INSERT INTO public.shipments (
    organization_id, warehouse_id, shipment_number, destination_address,
    destination_latitude, destination_longitude, shipment_status, scheduled_dispatch, created_by
  )
  VALUES (
    v_org_id, p_warehouse_id, v_num, trim(p_destination_address),
    p_dest_lat, p_dest_lng, 'draft', p_scheduled_dispatch, v_profile_id
  )
  RETURNING * INTO v_shipment;

  INSERT INTO public.shipment_status_history (organization_id, shipment_id, from_status, to_status, changed_by, note)
  VALUES (v_org_id, v_shipment.id, NULL, 'draft', v_profile_id, 'Shipment created');

  RETURN v_shipment;
END;
$$;

CREATE OR REPLACE FUNCTION public.add_shipment_item(
  p_shipment_id uuid,
  p_product_id uuid,
  p_batch_id uuid,
  p_quantity numeric
)
RETURNS public.shipment_items
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile_id uuid;
  v_shipment public.shipments;
  v_prod_org uuid;
  v_batch_prod uuid;
  v_item public.shipment_items;
BEGIN
  v_profile_id := public.current_profile_id();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'auth_required: authenticated user profile not found' USING ERRCODE = '42501';
  END IF;

  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'validation_error: item quantity must be positive' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_shipment FROM public.shipments WHERE id = p_shipment_id FOR UPDATE;
  IF v_shipment.id IS NULL THEN
    RAISE EXCEPTION 'not_found: shipment not found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.has_org_role(v_shipment.organization_id, ARRAY['admin', 'warehouse_manager', 'logistics_staff']::public.app_role[]) THEN
    RAISE EXCEPTION 'permission_denied: insufficient role to edit shipment items' USING ERRCODE = '42501';
  END IF;

  IF v_shipment.shipment_status <> 'draft' THEN
    RAISE EXCEPTION 'validation_error: items can only be modified in draft status' USING ERRCODE = '22023';
  END IF;

  SELECT organization_id INTO v_prod_org FROM public.products WHERE id = p_product_id;
  SELECT product_id INTO v_batch_prod FROM public.batches WHERE id = p_batch_id;
  IF v_prod_org IS DISTINCT FROM v_shipment.organization_id OR v_batch_prod IS DISTINCT FROM p_product_id THEN
    RAISE EXCEPTION 'validation_error: product/batch mismatch for organization' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.shipment_items (organization_id, shipment_id, product_id, batch_id, quantity)
  VALUES (v_shipment.organization_id, p_shipment_id, p_product_id, p_batch_id, p_quantity)
  ON CONFLICT (shipment_id, batch_id, product_id)
  DO UPDATE SET quantity = public.shipment_items.quantity + EXCLUDED.quantity
  RETURNING * INTO v_item;

  RETURN v_item;
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_shipment_item(
  p_shipment_id uuid,
  p_item_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_shipment public.shipments;
BEGIN
  SELECT * INTO v_shipment FROM public.shipments WHERE id = p_shipment_id FOR UPDATE;
  IF v_shipment.id IS NULL THEN
    RAISE EXCEPTION 'not_found: shipment not found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.has_org_role(v_shipment.organization_id, ARRAY['admin', 'warehouse_manager', 'logistics_staff']::public.app_role[]) THEN
    RAISE EXCEPTION 'permission_denied: insufficient role to edit shipment items' USING ERRCODE = '42501';
  END IF;

  IF v_shipment.shipment_status <> 'draft' THEN
    RAISE EXCEPTION 'validation_error: items can only be removed in draft status' USING ERRCODE = '22023';
  END IF;

  DELETE FROM public.shipment_items WHERE id = p_item_id AND shipment_id = p_shipment_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_shipment_ready(p_shipment_id uuid)
RETURNS public.shipments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile_id uuid;
  v_shipment public.shipments;
  v_item record;
  v_bal record;
  v_remaining numeric;
  v_take numeric;
  v_item_count integer;
BEGIN
  v_profile_id := public.current_profile_id();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'auth_required: authenticated user profile not found' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_shipment FROM public.shipments WHERE id = p_shipment_id FOR UPDATE;
  IF v_shipment.id IS NULL THEN
    RAISE EXCEPTION 'not_found: shipment not found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.has_org_role(v_shipment.organization_id, ARRAY['admin', 'warehouse_manager', 'logistics_staff']::public.app_role[]) THEN
    RAISE EXCEPTION 'permission_denied: insufficient role' USING ERRCODE = '42501';
  END IF;

  PERFORM public.assert_shipment_transition(v_shipment.shipment_status, 'ready');

  SELECT count(*) INTO v_item_count FROM public.shipment_items WHERE shipment_id = p_shipment_id;
  IF v_item_count = 0 THEN
    RAISE EXCEPTION 'validation_error: shipment must contain at least one item' USING ERRCODE = '22023';
  END IF;

  -- Lock balances in deterministic order and reserve stock
  FOR v_item IN
    SELECT * FROM public.shipment_items
    WHERE shipment_id = p_shipment_id
    ORDER BY batch_id, product_id
  LOOP
    v_remaining := v_item.quantity;
    FOR v_bal IN
      SELECT *
      FROM public.stock_balances
      WHERE warehouse_id = v_shipment.warehouse_id
        AND batch_id = v_item.batch_id
        AND (quantity_on_hand - quantity_reserved) > 0
      ORDER BY location_id ASC
      FOR UPDATE
    LOOP
      EXIT WHEN v_remaining <= 0;
      v_take := LEAST(v_remaining, v_bal.quantity_on_hand - v_bal.quantity_reserved);
      IF v_take > 0 THEN
        UPDATE public.stock_balances
        SET quantity_reserved = quantity_reserved + v_take
        WHERE id = v_bal.id;

        INSERT INTO public.shipment_allocations (
          organization_id, shipment_id, shipment_item_id, location_id, batch_id, quantity
        )
        VALUES (
          v_shipment.organization_id, p_shipment_id, v_item.id, v_bal.location_id, v_item.batch_id, v_take
        );
        v_remaining := v_remaining - v_take;
      END IF;
    END LOOP;

    IF v_remaining > 0 THEN
      RAISE EXCEPTION 'validation_error: insufficient available stock to reserve shipment item' USING ERRCODE = '22023';
    END IF;
  END LOOP;

  UPDATE public.shipments SET shipment_status = 'ready' WHERE id = p_shipment_id RETURNING * INTO v_shipment;
  INSERT INTO public.shipment_status_history (organization_id, shipment_id, from_status, to_status, changed_by, note)
  VALUES (v_shipment.organization_id, p_shipment_id, 'draft', 'ready', v_profile_id, 'Stock reserved');

  RETURN v_shipment;
END;
$$;

CREATE OR REPLACE FUNCTION public.assign_vehicle(
  p_shipment_id uuid,
  p_vehicle_id uuid
)
RETURNS public.shipments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile_id uuid;
  v_shipment public.shipments;
  v_vehicle public.vehicles;
  v_total_qty numeric;
  v_conflict_id uuid;
BEGIN
  v_profile_id := public.current_profile_id();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'auth_required: authenticated user profile not found' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_shipment FROM public.shipments WHERE id = p_shipment_id FOR UPDATE;
  IF v_shipment.id IS NULL THEN
    RAISE EXCEPTION 'not_found: shipment not found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.has_org_role(v_shipment.organization_id, ARRAY['admin', 'warehouse_manager', 'logistics_staff']::public.app_role[]) THEN
    RAISE EXCEPTION 'permission_denied: insufficient role' USING ERRCODE = '42501';
  END IF;

  PERFORM public.assert_shipment_transition(v_shipment.shipment_status, 'assigned');

  SELECT * INTO v_vehicle FROM public.vehicles WHERE id = p_vehicle_id FOR UPDATE;
  IF v_vehicle.id IS NULL OR v_vehicle.organization_id <> v_shipment.organization_id THEN
    RAISE EXCEPTION 'not_found: vehicle not found in organization' USING ERRCODE = 'P0002';
  END IF;

  IF v_vehicle.operational_status <> 'available' THEN
    RAISE EXCEPTION 'validation_error: vehicle is not available' USING ERRCODE = '22023';
  END IF;

  SELECT id INTO v_conflict_id
  FROM public.shipments
  WHERE vehicle_id = p_vehicle_id
    AND id <> p_shipment_id
    AND shipment_status IN ('assigned', 'dispatched', 'in_transit', 'delivery_failed')
  LIMIT 1;

  IF v_conflict_id IS NOT NULL THEN
    RAISE EXCEPTION 'validation_error: vehicle already assigned to an active shipment' USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(SUM(quantity), 0) INTO v_total_qty FROM public.shipment_items WHERE shipment_id = p_shipment_id;
  IF v_vehicle.capacity IS NOT NULL AND v_total_qty > v_vehicle.capacity THEN
    RAISE EXCEPTION 'validation_error: shipment quantity exceeds vehicle capacity' USING ERRCODE = '22023';
  END IF;

  UPDATE public.vehicles SET operational_status = 'assigned' WHERE id = p_vehicle_id;
  UPDATE public.shipments
  SET vehicle_id = p_vehicle_id, shipment_status = 'assigned'
  WHERE id = p_shipment_id
  RETURNING * INTO v_shipment;

  INSERT INTO public.shipment_status_history (organization_id, shipment_id, from_status, to_status, changed_by, note)
  VALUES (v_shipment.organization_id, p_shipment_id, 'ready', 'assigned', v_profile_id, 'Vehicle assigned: ' || v_vehicle.vehicle_number);

  INSERT INTO public.audit_logs (organization_id, user_id, action, entity_type, entity_id, details)
  VALUES (v_shipment.organization_id, v_profile_id, 'shipment.assigned', 'shipment', p_shipment_id::text, jsonb_build_object('vehicle_id', p_vehicle_id));

  RETURN v_shipment;
END;
$$;

CREATE OR REPLACE FUNCTION public.dispatch_shipment(
  p_shipment_id uuid,
  p_operation_id uuid DEFAULT gen_random_uuid()
)
RETURNS public.shipments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile_id uuid;
  v_shipment public.shipments;
  v_alloc record;
  v_bal public.stock_balances;
  v_idx integer := 0;
  v_op_uuid uuid;
BEGIN
  v_profile_id := public.current_profile_id();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'auth_required: authenticated user profile not found' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_shipment FROM public.shipments WHERE id = p_shipment_id FOR UPDATE;
  IF v_shipment.id IS NULL THEN
    RAISE EXCEPTION 'not_found: shipment not found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.has_org_role(v_shipment.organization_id, ARRAY['admin', 'warehouse_manager', 'logistics_staff']::public.app_role[]) THEN
    RAISE EXCEPTION 'permission_denied: insufficient role' USING ERRCODE = '42501';
  END IF;

  PERFORM public.assert_shipment_transition(v_shipment.shipment_status, 'dispatched');

  IF v_shipment.vehicle_id IS NULL THEN
    RAISE EXCEPTION 'validation_error: shipment has no assigned vehicle' USING ERRCODE = '22023';
  END IF;

  -- Deduct both quantity_on_hand and quantity_reserved in deterministic order and write dispatch movements
  FOR v_alloc IN
    SELECT sa.*, si.product_id
    FROM public.shipment_allocations sa
    JOIN public.shipment_items si ON si.id = sa.shipment_item_id
    WHERE sa.shipment_id = p_shipment_id AND sa.released = false
    ORDER BY sa.location_id ASC, sa.batch_id ASC
    FOR UPDATE OF sa
  LOOP
    v_idx := v_idx + 1;
    SELECT * INTO v_bal
    FROM public.stock_balances
    WHERE location_id = v_alloc.location_id AND batch_id = v_alloc.batch_id
    FOR UPDATE;

    IF v_bal.id IS NULL OR v_bal.quantity_on_hand < v_alloc.quantity OR v_bal.quantity_reserved < v_alloc.quantity THEN
      RAISE EXCEPTION 'validation_error: insufficient reserved/on-hand stock for dispatch' USING ERRCODE = '22023';
    END IF;

    UPDATE public.stock_balances
    SET quantity_on_hand = quantity_on_hand - v_alloc.quantity,
        quantity_reserved = quantity_reserved - v_alloc.quantity
    WHERE id = v_bal.id;

    v_op_uuid := md5(p_operation_id::text || ':' || v_idx::text)::uuid;

    INSERT INTO public.stock_movements (
      organization_id, operation_id, product_id, batch_id, quantity, movement_type,
      source_location_id, reference_type, reference_id, performed_by, reason
    )
    VALUES (
      v_shipment.organization_id, v_op_uuid, v_alloc.product_id, v_alloc.batch_id,
      v_alloc.quantity, 'dispatch', v_alloc.location_id, 'shipment', p_shipment_id::text,
      v_profile_id, 'Dispatched ' || v_shipment.shipment_number
    );

    UPDATE public.shipment_allocations SET released = true WHERE id = v_alloc.id;
  END LOOP;

  UPDATE public.vehicles SET operational_status = 'in_transit' WHERE id = v_shipment.vehicle_id;

  UPDATE public.shipments
  SET shipment_status = 'dispatched', actual_dispatch = now()
  WHERE id = p_shipment_id
  RETURNING * INTO v_shipment;

  INSERT INTO public.shipment_status_history (organization_id, shipment_id, from_status, to_status, changed_by, note)
  VALUES (v_shipment.organization_id, p_shipment_id, 'assigned', 'dispatched', v_profile_id, 'Shipment dispatched');

  INSERT INTO public.audit_logs (organization_id, user_id, action, entity_type, entity_id, details)
  VALUES (v_shipment.organization_id, v_profile_id, 'shipment.dispatched', 'shipment', p_shipment_id::text, jsonb_build_object('shipment_number', v_shipment.shipment_number));

  RETURN v_shipment;
END;
$$;

CREATE OR REPLACE FUNCTION public.transition_shipment_status(
  p_shipment_id uuid,
  p_to_status public.shipment_status,
  p_note text DEFAULT ''
)
RETURNS public.shipments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile_id uuid;
  v_shipment public.shipments;
  v_from public.shipment_status;
BEGIN
  v_profile_id := public.current_profile_id();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'auth_required: authenticated user profile not found' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_shipment FROM public.shipments WHERE id = p_shipment_id FOR UPDATE;
  IF v_shipment.id IS NULL THEN
    RAISE EXCEPTION 'not_found: shipment not found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.has_org_role(v_shipment.organization_id, ARRAY['admin', 'warehouse_manager', 'logistics_staff']::public.app_role[]) THEN
    RAISE EXCEPTION 'permission_denied: insufficient role' USING ERRCODE = '42501';
  END IF;

  v_from := v_shipment.shipment_status;
  PERFORM public.assert_shipment_transition(v_from, p_to_status);

  IF p_to_status = 'delivered' THEN
    IF v_shipment.vehicle_id IS NOT NULL THEN
      UPDATE public.vehicles SET operational_status = 'available' WHERE id = v_shipment.vehicle_id;
    END IF;
    UPDATE public.shipments
    SET shipment_status = 'delivered', delivered_at = now()
    WHERE id = p_shipment_id
    RETURNING * INTO v_shipment;

    INSERT INTO public.audit_logs (organization_id, user_id, action, entity_type, entity_id, details)
    VALUES (v_shipment.organization_id, v_profile_id, 'shipment.delivered', 'shipment', p_shipment_id::text, '{}'::jsonb);
  ELSE
    UPDATE public.shipments
    SET shipment_status = p_to_status
    WHERE id = p_shipment_id
    RETURNING * INTO v_shipment;
  END IF;

  INSERT INTO public.shipment_status_history (organization_id, shipment_id, from_status, to_status, changed_by, note)
  VALUES (v_shipment.organization_id, p_shipment_id, v_from, p_to_status, v_profile_id, COALESCE(p_note, ''));

  RETURN v_shipment;
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_in_transit(p_shipment_id uuid, p_note text DEFAULT 'In transit')
RETURNS public.shipments LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.transition_shipment_status(p_shipment_id, 'in_transit'::public.shipment_status, p_note);
$$;

CREATE OR REPLACE FUNCTION public.mark_delivery_failed(p_shipment_id uuid, p_note text DEFAULT 'Delivery failed')
RETURNS public.shipments LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.transition_shipment_status(p_shipment_id, 'delivery_failed'::public.shipment_status, p_note);
$$;

CREATE OR REPLACE FUNCTION public.retry_delivery(p_shipment_id uuid, p_note text DEFAULT 'Retrying delivery')
RETURNS public.shipments LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.transition_shipment_status(p_shipment_id, 'in_transit'::public.shipment_status, p_note);
$$;

CREATE OR REPLACE FUNCTION public.deliver_shipment(p_shipment_id uuid, p_note text DEFAULT 'Delivered')
RETURNS public.shipments LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.transition_shipment_status(p_shipment_id, 'delivered'::public.shipment_status, p_note);
$$;

CREATE OR REPLACE FUNCTION public.cancel_shipment(
  p_shipment_id uuid,
  p_note text DEFAULT 'Cancelled'
)
RETURNS public.shipments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile_id uuid;
  v_shipment public.shipments;
  v_from public.shipment_status;
  v_alloc record;
BEGIN
  v_profile_id := public.current_profile_id();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'auth_required: authenticated user profile not found' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_shipment FROM public.shipments WHERE id = p_shipment_id FOR UPDATE;
  IF v_shipment.id IS NULL THEN
    RAISE EXCEPTION 'not_found: shipment not found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.has_org_role(v_shipment.organization_id, ARRAY['admin', 'warehouse_manager', 'logistics_staff']::public.app_role[]) THEN
    RAISE EXCEPTION 'permission_denied: insufficient role' USING ERRCODE = '42501';
  END IF;

  v_from := v_shipment.shipment_status;
  PERFORM public.assert_shipment_transition(v_from, 'cancelled');

  -- Release unreleased reservations
  FOR v_alloc IN
    SELECT * FROM public.shipment_allocations
    WHERE shipment_id = p_shipment_id AND released = false
    ORDER BY location_id ASC, batch_id ASC
    FOR UPDATE
  LOOP
    UPDATE public.stock_balances
    SET quantity_reserved = GREATEST(0, quantity_reserved - v_alloc.quantity)
    WHERE location_id = v_alloc.location_id AND batch_id = v_alloc.batch_id;

    UPDATE public.shipment_allocations SET released = true WHERE id = v_alloc.id;
  END LOOP;

  IF v_shipment.vehicle_id IS NOT NULL THEN
    UPDATE public.vehicles SET operational_status = 'available' WHERE id = v_shipment.vehicle_id;
  END IF;

  UPDATE public.shipments
  SET shipment_status = 'cancelled'
  WHERE id = p_shipment_id
  RETURNING * INTO v_shipment;

  INSERT INTO public.shipment_status_history (organization_id, shipment_id, from_status, to_status, changed_by, note)
  VALUES (v_shipment.organization_id, p_shipment_id, v_from, 'cancelled', v_profile_id, COALESCE(p_note, 'Cancelled'));

  INSERT INTO public.audit_logs (organization_id, user_id, action, entity_type, entity_id, details)
  VALUES (v_shipment.organization_id, v_profile_id, 'shipment.cancelled', 'shipment', p_shipment_id::text, jsonb_build_object('from_status', v_from));

  RETURN v_shipment;
END;
$$;

REVOKE ALL ON FUNCTION public.assert_shipment_transition(public.shipment_status, public.shipment_status) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_shipment(uuid, text, double precision, double precision, timestamptz) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.add_shipment_item(uuid, uuid, uuid, numeric) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.remove_shipment_item(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.mark_shipment_ready(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.assign_vehicle(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.dispatch_shipment(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.transition_shipment_status(uuid, public.shipment_status, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.mark_in_transit(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.mark_delivery_failed(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.retry_delivery(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.deliver_shipment(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_shipment(uuid, text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.assert_shipment_transition(public.shipment_status, public.shipment_status) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_shipment(uuid, text, double precision, double precision, timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_shipment_item(uuid, uuid, uuid, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_shipment_item(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_shipment_ready(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.assign_vehicle(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_shipment(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_in_transit(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_delivery_failed(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.retry_delivery(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.deliver_shipment(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_shipment(uuid, text) TO authenticated;

-- 5. RLS & Privileges
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipment_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipment_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipment_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipment_allowed_transitions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.vehicles, public.shipments, public.shipment_items, public.shipment_allocations, public.shipment_status_history, public.shipment_allowed_transitions FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.shipments, public.shipment_items, public.shipment_allocations, public.shipment_status_history, public.shipment_allowed_transitions FROM authenticated;

CREATE POLICY vehicles_select_member ON public.vehicles
  FOR SELECT TO authenticated USING (public.is_org_member(organization_id));
CREATE POLICY vehicles_write_logistics ON public.vehicles
  FOR ALL TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['admin', 'warehouse_manager', 'logistics_staff']::public.app_role[]))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['admin', 'warehouse_manager', 'logistics_staff']::public.app_role[]));

CREATE POLICY shipments_select_member ON public.shipments
  FOR SELECT TO authenticated USING (public.is_org_member(organization_id));

CREATE POLICY shipment_items_select_member ON public.shipment_items
  FOR SELECT TO authenticated USING (public.is_org_member(organization_id));

CREATE POLICY shipment_allocations_select_member ON public.shipment_allocations
  FOR SELECT TO authenticated USING (public.is_org_member(organization_id));

CREATE POLICY shipment_history_select_member ON public.shipment_status_history
  FOR SELECT TO authenticated USING (public.is_org_member(organization_id));

CREATE POLICY shipment_transitions_select_auth ON public.shipment_allowed_transitions
  FOR SELECT TO authenticated USING (true);
