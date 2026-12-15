-- Phase 2: Database & Inventory Foundation
-- Blueprint §6.2 (D–I), §6.4 & AGENTS.md §3.1–3.4

-- 1. Enums
CREATE TYPE public.warehouse_status AS ENUM ('active', 'inactive');
CREATE TYPE public.location_type AS ENUM ('zone', 'aisle', 'rack', 'shelf', 'bin');
CREATE TYPE public.location_status AS ENUM ('active', 'inactive', 'full');
CREATE TYPE public.movement_type AS ENUM (
  'receipt',
  'putaway',
  'transfer',
  'dispatch',
  'return',
  'adjustment',
  'damage',
  'correction'
);
CREATE TYPE public.expected_receipt_status AS ENUM ('expected', 'received', 'cancelled');

-- 2. Tables
CREATE TABLE public.warehouses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 120),
  warehouse_code text NOT NULL CHECK (warehouse_code ~ '^[A-Za-z0-9_-]{2,40}$'),
  address text NOT NULL DEFAULT '',
  latitude double precision,
  longitude double precision,
  status public.warehouse_status NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, warehouse_code)
);

CREATE INDEX idx_warehouses_org ON public.warehouses (organization_id);

CREATE TRIGGER trg_warehouses_updated_at
  BEFORE UPDATE ON public.warehouses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  warehouse_id uuid NOT NULL REFERENCES public.warehouses(id) ON DELETE CASCADE,
  parent_location_id uuid REFERENCES public.locations(id) ON DELETE RESTRICT,
  location_code text NOT NULL CHECK (location_code ~ '^[A-Za-z0-9_.-]{1,60}$'),
  location_name text NOT NULL CHECK (char_length(trim(location_name)) BETWEEN 1 AND 120),
  location_type public.location_type NOT NULL DEFAULT 'bin',
  capacity numeric(12, 2) CHECK (capacity IS NULL OR capacity >= 0),
  status public.location_status NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (warehouse_id, location_code),
  CHECK (parent_location_id IS NULL OR parent_location_id <> id)
);

CREATE INDEX idx_locations_org ON public.locations (organization_id);
CREATE INDEX idx_locations_wh_code ON public.locations (warehouse_id, location_code);
CREATE INDEX idx_locations_parent ON public.locations (parent_location_id);

CREATE TRIGGER trg_locations_updated_at
  BEFORE UPDATE ON public.locations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Enforce organization_id from warehouse + same-warehouse parent + no hierarchy cycles
CREATE OR REPLACE FUNCTION public.validate_location_hierarchy()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_wh_org uuid;
  v_parent_wh uuid;
  v_cursor uuid;
  v_depth integer := 0;
BEGIN
  SELECT organization_id INTO v_wh_org
  FROM public.warehouses
  WHERE id = NEW.warehouse_id;

  IF v_wh_org IS NULL THEN
    RAISE EXCEPTION 'not_found: warehouse not found' USING ERRCODE = 'P0002';
  END IF;

  NEW.organization_id := v_wh_org;

  IF NEW.parent_location_id IS NOT NULL THEN
    SELECT warehouse_id INTO v_parent_wh
    FROM public.locations
    WHERE id = NEW.parent_location_id;

    IF v_parent_wh IS NULL OR v_parent_wh <> NEW.warehouse_id THEN
      RAISE EXCEPTION 'validation_error: parent location must belong to the same warehouse'
        USING ERRCODE = '22023';
    END IF;

    v_cursor := NEW.parent_location_id;
    WHILE v_cursor IS NOT NULL LOOP
      IF v_cursor = NEW.id THEN
        RAISE EXCEPTION 'validation_error: location hierarchy cycle detected'
          USING ERRCODE = '22023';
      END IF;
      v_depth := v_depth + 1;
      IF v_depth > 20 THEN
        RAISE EXCEPTION 'validation_error: location hierarchy depth exceeded'
          USING ERRCODE = '22023';
      END IF;
      SELECT parent_location_id INTO v_cursor
      FROM public.locations
      WHERE id = v_cursor;
    END LOOP;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_locations_validate_hierarchy
  BEFORE INSERT OR UPDATE ON public.locations
  FOR EACH ROW EXECUTE FUNCTION public.validate_location_hierarchy();

CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  sku text NOT NULL CHECK (char_length(trim(sku)) BETWEEN 1 AND 64),
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 160),
  category text NOT NULL DEFAULT 'General',
  description text NOT NULL DEFAULT '',
  unit_of_measurement text NOT NULL DEFAULT 'unit',
  barcode text,
  image_url text,
  reorder_level numeric(12, 2) CHECK (reorder_level IS NULL OR reorder_level >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, sku)
);

CREATE INDEX idx_products_org_sku ON public.products (organization_id, sku);
CREATE INDEX idx_products_org_barcode ON public.products (organization_id, barcode) WHERE barcode IS NOT NULL;

CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  batch_number text NOT NULL CHECK (char_length(trim(batch_number)) BETWEEN 1 AND 80),
  manufacturing_date date,
  expiry_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, batch_number),
  CHECK (expiry_date IS NULL OR manufacturing_date IS NULL OR expiry_date >= manufacturing_date)
);

CREATE INDEX idx_batches_org_number ON public.batches (organization_id, batch_number);
CREATE INDEX idx_batches_product ON public.batches (product_id);

CREATE TRIGGER trg_batches_updated_at
  BEFORE UPDATE ON public.batches
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.derive_batch_org()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_prod_org uuid;
BEGIN
  SELECT organization_id INTO v_prod_org FROM public.products WHERE id = NEW.product_id;
  IF v_prod_org IS NULL THEN
    RAISE EXCEPTION 'not_found: product not found' USING ERRCODE = 'P0002';
  END IF;
  NEW.organization_id := v_prod_org;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_batches_derive_org
  BEFORE INSERT OR UPDATE ON public.batches
  FOR EACH ROW EXECUTE FUNCTION public.derive_batch_org();

CREATE TABLE public.stock_balances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  warehouse_id uuid NOT NULL REFERENCES public.warehouses(id) ON DELETE CASCADE,
  location_id uuid NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  batch_id uuid NOT NULL REFERENCES public.batches(id) ON DELETE CASCADE,
  quantity_on_hand numeric(14, 3) NOT NULL DEFAULT 0 CHECK (quantity_on_hand >= 0),
  quantity_reserved numeric(14, 3) NOT NULL DEFAULT 0 CHECK (quantity_reserved >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (quantity_reserved <= quantity_on_hand),
  UNIQUE (location_id, batch_id)
);

CREATE INDEX idx_stock_balances_org_prod ON public.stock_balances (organization_id, product_id);
CREATE INDEX idx_stock_balances_wh_loc ON public.stock_balances (warehouse_id, location_id);

CREATE TRIGGER trg_stock_balances_updated_at
  BEFORE UPDATE ON public.stock_balances
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  operation_id uuid NOT NULL,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  batch_id uuid NOT NULL REFERENCES public.batches(id) ON DELETE RESTRICT,
  quantity numeric(14, 3) NOT NULL CHECK (quantity <> 0),
  movement_type public.movement_type NOT NULL,
  source_location_id uuid REFERENCES public.locations(id) ON DELETE RESTRICT,
  destination_location_id uuid REFERENCES public.locations(id) ON DELETE RESTRICT,
  reference_type text,
  reference_id text,
  reversed_movement_id uuid REFERENCES public.stock_movements(id) ON DELETE RESTRICT,
  performed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, operation_id),
  CHECK (
    (movement_type IN ('receipt', 'putaway', 'return') AND quantity > 0 AND destination_location_id IS NOT NULL)
    OR (movement_type = 'transfer' AND quantity > 0 AND source_location_id IS NOT NULL AND destination_location_id IS NOT NULL AND source_location_id <> destination_location_id)
    OR (movement_type IN ('dispatch', 'damage') AND quantity > 0 AND source_location_id IS NOT NULL)
    OR (movement_type IN ('adjustment', 'correction') AND (source_location_id IS NOT NULL OR destination_location_id IS NOT NULL))
  )
);

CREATE INDEX idx_stock_movements_org_created ON public.stock_movements (organization_id, created_at DESC);
CREATE INDEX idx_stock_movements_prod_created ON public.stock_movements (product_id, created_at DESC);
CREATE INDEX idx_stock_movements_reversed ON public.stock_movements (reversed_movement_id) WHERE reversed_movement_id IS NOT NULL;

-- Immutability trigger on stock_movements
CREATE OR REPLACE FUNCTION public.prevent_stock_movement_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'permission_denied: stock_movements rows are immutable'
    USING ERRCODE = '42501';
END;
$$;

CREATE TRIGGER trg_stock_movements_immutable
  BEFORE UPDATE OR DELETE ON public.stock_movements
  FOR EACH ROW EXECUTE FUNCTION public.prevent_stock_movement_mutation();

CREATE TABLE public.expected_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  warehouse_id uuid NOT NULL REFERENCES public.warehouses(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  batch_id uuid REFERENCES public.batches(id) ON DELETE SET NULL,
  quantity numeric(14, 3) NOT NULL CHECK (quantity > 0),
  status public.expected_receipt_status NOT NULL DEFAULT 'expected',
  expected_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_expected_receipts_org_status ON public.expected_receipts (organization_id, status);

CREATE TRIGGER trg_expected_receipts_updated_at
  BEFORE UPDATE ON public.expected_receipts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Transactional Stock RPCs (SECURITY DEFINER, deterministic lock order, idempotent by operation_id)
CREATE OR REPLACE FUNCTION public.receive_stock(
  p_product_id uuid,
  p_batch_id uuid,
  p_location_id uuid,
  p_quantity numeric,
  p_operation_id uuid,
  p_reason text DEFAULT '',
  p_reference_type text DEFAULT NULL,
  p_reference_id text DEFAULT NULL
)
RETURNS public.stock_movements
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile_id uuid;
  v_org_id uuid;
  v_wh_id uuid;
  v_prod_org uuid;
  v_batch_prod uuid;
  v_existing public.stock_movements;
  v_movement public.stock_movements;
BEGIN
  v_profile_id := public.current_profile_id();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'auth_required: authenticated user profile not found' USING ERRCODE = '42501';
  END IF;

  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'validation_error: quantity must be positive' USING ERRCODE = '22023';
  END IF;

  SELECT organization_id, warehouse_id INTO v_org_id, v_wh_id
  FROM public.locations
  WHERE id = p_location_id;

  IF v_org_id IS NULL THEN
    RAISE EXCEPTION 'not_found: destination location not found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.has_org_role(v_org_id, ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]) THEN
    RAISE EXCEPTION 'permission_denied: insufficient role for stock receipt' USING ERRCODE = '42501';
  END IF;

  SELECT organization_id INTO v_prod_org FROM public.products WHERE id = p_product_id;
  SELECT product_id INTO v_batch_prod FROM public.batches WHERE id = p_batch_id;
  IF v_prod_org IS DISTINCT FROM v_org_id OR v_batch_prod IS DISTINCT FROM p_product_id THEN
    RAISE EXCEPTION 'validation_error: product, batch, and location must belong to the same organization'
      USING ERRCODE = '22023';
  END IF;

  -- Idempotency check
  SELECT * INTO v_existing
  FROM public.stock_movements
  WHERE organization_id = v_org_id AND operation_id = p_operation_id;

  IF v_existing.id IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  INSERT INTO public.stock_balances (
    organization_id, warehouse_id, location_id, product_id, batch_id, quantity_on_hand, quantity_reserved
  )
  VALUES (v_org_id, v_wh_id, p_location_id, p_product_id, p_batch_id, p_quantity, 0)
  ON CONFLICT (location_id, batch_id)
  DO UPDATE SET quantity_on_hand = public.stock_balances.quantity_on_hand + EXCLUDED.quantity_on_hand;

  INSERT INTO public.stock_movements (
    organization_id, operation_id, product_id, batch_id, quantity, movement_type,
    destination_location_id, reference_type, reference_id, performed_by, reason
  )
  VALUES (
    v_org_id, p_operation_id, p_product_id, p_batch_id, p_quantity, 'receipt',
    p_location_id, p_reference_type, p_reference_id, v_profile_id, COALESCE(p_reason, '')
  )
  RETURNING * INTO v_movement;

  RETURN v_movement;
END;
$$;

CREATE OR REPLACE FUNCTION public.transfer_stock(
  p_source_location_id uuid,
  p_destination_location_id uuid,
  p_batch_id uuid,
  p_quantity numeric,
  p_operation_id uuid,
  p_reason text DEFAULT ''
)
RETURNS public.stock_movements
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile_id uuid;
  v_src_org uuid;
  v_dst_org uuid;
  v_dst_wh uuid;
  v_product_id uuid;
  v_existing public.stock_movements;
  v_first_loc uuid;
  v_second_loc uuid;
  v_src_balance public.stock_balances;
  v_movement public.stock_movements;
BEGIN
  v_profile_id := public.current_profile_id();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'auth_required: authenticated user profile not found' USING ERRCODE = '42501';
  END IF;

  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'validation_error: quantity must be positive' USING ERRCODE = '22023';
  END IF;

  IF p_source_location_id = p_destination_location_id THEN
    RAISE EXCEPTION 'validation_error: source and destination locations must differ' USING ERRCODE = '22023';
  END IF;

  SELECT organization_id INTO v_src_org FROM public.locations WHERE id = p_source_location_id;
  SELECT organization_id, warehouse_id INTO v_dst_org, v_dst_wh FROM public.locations WHERE id = p_destination_location_id;

  IF v_src_org IS NULL OR v_dst_org IS NULL OR v_src_org <> v_dst_org THEN
    RAISE EXCEPTION 'validation_error: locations must belong to the same organization' USING ERRCODE = '22023';
  END IF;

  IF NOT public.has_org_role(v_src_org, ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]) THEN
    RAISE EXCEPTION 'permission_denied: insufficient role for stock transfer' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_existing
  FROM public.stock_movements
  WHERE organization_id = v_src_org AND operation_id = p_operation_id;

  IF v_existing.id IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  SELECT product_id INTO v_product_id FROM public.batches WHERE id = p_batch_id AND organization_id = v_src_org;
  IF v_product_id IS NULL THEN
    RAISE EXCEPTION 'not_found: batch not found in organization' USING ERRCODE = 'P0002';
  END IF;

  -- Deterministic lock order to prevent deadlocks
  v_first_loc := LEAST(p_source_location_id, p_destination_location_id);
  v_second_loc := GREATEST(p_source_location_id, p_destination_location_id);

  PERFORM 1 FROM public.stock_balances WHERE location_id = v_first_loc AND batch_id = p_batch_id FOR UPDATE;
  PERFORM 1 FROM public.stock_balances WHERE location_id = v_second_loc AND batch_id = p_batch_id FOR UPDATE;

  SELECT * INTO v_src_balance
  FROM public.stock_balances
  WHERE location_id = p_source_location_id AND batch_id = p_batch_id
  FOR UPDATE;

  IF v_src_balance.id IS NULL OR (v_src_balance.quantity_on_hand - v_src_balance.quantity_reserved) < p_quantity THEN
    RAISE EXCEPTION 'validation_error: insufficient available stock at source location' USING ERRCODE = '22023';
  END IF;

  UPDATE public.stock_balances
  SET quantity_on_hand = quantity_on_hand - p_quantity
  WHERE id = v_src_balance.id;

  INSERT INTO public.stock_balances (
    organization_id, warehouse_id, location_id, product_id, batch_id, quantity_on_hand, quantity_reserved
  )
  VALUES (v_src_org, v_dst_wh, p_destination_location_id, v_product_id, p_batch_id, p_quantity, 0)
  ON CONFLICT (location_id, batch_id)
  DO UPDATE SET quantity_on_hand = public.stock_balances.quantity_on_hand + EXCLUDED.quantity_on_hand;

  INSERT INTO public.stock_movements (
    organization_id, operation_id, product_id, batch_id, quantity, movement_type,
    source_location_id, destination_location_id, performed_by, reason
  )
  VALUES (
    v_src_org, p_operation_id, v_product_id, p_batch_id, p_quantity, 'transfer',
    p_source_location_id, p_destination_location_id, v_profile_id, COALESCE(p_reason, '')
  )
  RETURNING * INTO v_movement;

  RETURN v_movement;
END;
$$;

CREATE OR REPLACE FUNCTION public.adjust_stock(
  p_location_id uuid,
  p_batch_id uuid,
  p_delta numeric,
  p_operation_id uuid,
  p_reason text
)
RETURNS public.stock_movements
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile_id uuid;
  v_org_id uuid;
  v_wh_id uuid;
  v_product_id uuid;
  v_existing public.stock_movements;
  v_balance public.stock_balances;
  v_movement public.stock_movements;
BEGIN
  v_profile_id := public.current_profile_id();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'auth_required: authenticated user profile not found' USING ERRCODE = '42501';
  END IF;

  IF p_delta IS NULL OR p_delta = 0 THEN
    RAISE EXCEPTION 'validation_error: adjustment delta must be non-zero' USING ERRCODE = '22023';
  END IF;

  IF char_length(trim(COALESCE(p_reason, ''))) < 3 THEN
    RAISE EXCEPTION 'validation_error: reason is mandatory for stock adjustments' USING ERRCODE = '22023';
  END IF;

  SELECT organization_id, warehouse_id INTO v_org_id, v_wh_id FROM public.locations WHERE id = p_location_id;
  IF v_org_id IS NULL THEN
    RAISE EXCEPTION 'not_found: location not found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.has_org_role(v_org_id, ARRAY['admin', 'warehouse_manager']::public.app_role[]) THEN
    RAISE EXCEPTION 'permission_denied: only admin or warehouse_manager can adjust stock' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_existing
  FROM public.stock_movements
  WHERE organization_id = v_org_id AND operation_id = p_operation_id;

  IF v_existing.id IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  SELECT product_id INTO v_product_id FROM public.batches WHERE id = p_batch_id AND organization_id = v_org_id;
  IF v_product_id IS NULL THEN
    RAISE EXCEPTION 'not_found: batch not found in organization' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_balance
  FROM public.stock_balances
  WHERE location_id = p_location_id AND batch_id = p_batch_id
  FOR UPDATE;

  IF v_balance.id IS NULL THEN
    IF p_delta < 0 THEN
      RAISE EXCEPTION 'validation_error: cannot adjust non-existent balance below zero' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.stock_balances (
      organization_id, warehouse_id, location_id, product_id, batch_id, quantity_on_hand, quantity_reserved
    )
    VALUES (v_org_id, v_wh_id, p_location_id, v_product_id, p_batch_id, p_delta, 0);
  ELSE
    IF (v_balance.quantity_on_hand + p_delta) < v_balance.quantity_reserved THEN
      RAISE EXCEPTION 'validation_error: adjustment would reduce on_hand below reserved' USING ERRCODE = '22023';
    END IF;
    UPDATE public.stock_balances
    SET quantity_on_hand = quantity_on_hand + p_delta
    WHERE id = v_balance.id;
  END IF;

  INSERT INTO public.stock_movements (
    organization_id, operation_id, product_id, batch_id, quantity, movement_type,
    source_location_id, destination_location_id, performed_by, reason
  )
  VALUES (
    v_org_id, p_operation_id, v_product_id, p_batch_id, p_delta, 'adjustment',
    CASE WHEN p_delta < 0 THEN p_location_id ELSE NULL END,
    CASE WHEN p_delta > 0 THEN p_location_id ELSE NULL END,
    v_profile_id, trim(p_reason)
  )
  RETURNING * INTO v_movement;

  RETURN v_movement;
END;
$$;

CREATE OR REPLACE FUNCTION public.reverse_movement(
  p_movement_id uuid,
  p_operation_id uuid,
  p_reason text
)
RETURNS public.stock_movements
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile_id uuid;
  v_orig public.stock_movements;
  v_existing public.stock_movements;
  v_already_reversed uuid;
  v_first_loc uuid;
  v_second_loc uuid;
  v_bal public.stock_balances;
  v_dst_wh uuid;
  v_reversal public.stock_movements;
BEGIN
  v_profile_id := public.current_profile_id();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'auth_required: authenticated user profile not found' USING ERRCODE = '42501';
  END IF;

  IF char_length(trim(COALESCE(p_reason, ''))) < 3 THEN
    RAISE EXCEPTION 'validation_error: reason is mandatory for movement reversal' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_orig FROM public.stock_movements WHERE id = p_movement_id;
  IF v_orig.id IS NULL THEN
    RAISE EXCEPTION 'not_found: movement not found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.has_org_role(v_orig.organization_id, ARRAY['admin', 'warehouse_manager']::public.app_role[]) THEN
    RAISE EXCEPTION 'permission_denied: only admin or warehouse_manager can reverse movements' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_existing
  FROM public.stock_movements
  WHERE organization_id = v_orig.organization_id AND operation_id = p_operation_id;

  IF v_existing.id IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  SELECT id INTO v_already_reversed
  FROM public.stock_movements
  WHERE reversed_movement_id = p_movement_id
  LIMIT 1;

  IF v_already_reversed IS NOT NULL THEN
    RAISE EXCEPTION 'validation_error: movement has already been reversed' USING ERRCODE = '22023';
  END IF;

  -- Deterministic lock order when both locations exist
  IF v_orig.source_location_id IS NOT NULL AND v_orig.destination_location_id IS NOT NULL THEN
    v_first_loc := LEAST(v_orig.source_location_id, v_orig.destination_location_id);
    v_second_loc := GREATEST(v_orig.source_location_id, v_orig.destination_location_id);
    PERFORM 1 FROM public.stock_balances WHERE location_id = v_first_loc AND batch_id = v_orig.batch_id FOR UPDATE;
    PERFORM 1 FROM public.stock_balances WHERE location_id = v_second_loc AND batch_id = v_orig.batch_id FOR UPDATE;
  END IF;

  IF v_orig.destination_location_id IS NOT NULL THEN
    SELECT * INTO v_bal
    FROM public.stock_balances
    WHERE location_id = v_orig.destination_location_id AND batch_id = v_orig.batch_id
    FOR UPDATE;

    IF v_bal.id IS NULL OR (v_bal.quantity_on_hand - abs(v_orig.quantity)) < v_bal.quantity_reserved THEN
      RAISE EXCEPTION 'validation_error: insufficient available stock to reverse destination' USING ERRCODE = '22023';
    END IF;

    UPDATE public.stock_balances
    SET quantity_on_hand = quantity_on_hand - abs(v_orig.quantity)
    WHERE id = v_bal.id;
  END IF;

  IF v_orig.source_location_id IS NOT NULL THEN
    SELECT warehouse_id INTO v_dst_wh FROM public.locations WHERE id = v_orig.source_location_id;
    INSERT INTO public.stock_balances (
      organization_id, warehouse_id, location_id, product_id, batch_id, quantity_on_hand, quantity_reserved
    )
    VALUES (
      v_orig.organization_id, v_dst_wh, v_orig.source_location_id, v_orig.product_id, v_orig.batch_id, abs(v_orig.quantity), 0
    )
    ON CONFLICT (location_id, batch_id)
    DO UPDATE SET quantity_on_hand = public.stock_balances.quantity_on_hand + EXCLUDED.quantity_on_hand;
  END IF;

  INSERT INTO public.stock_movements (
    organization_id, operation_id, product_id, batch_id, quantity, movement_type,
    source_location_id, destination_location_id, reversed_movement_id, performed_by, reason
  )
  VALUES (
    v_orig.organization_id,
    p_operation_id,
    v_orig.product_id,
    v_orig.batch_id,
    CASE
      WHEN v_orig.source_location_id IS NULL AND v_orig.destination_location_id IS NOT NULL THEN -abs(v_orig.quantity)
      ELSE abs(v_orig.quantity)
    END,
    'correction',
    v_orig.destination_location_id,
    v_orig.source_location_id,
    p_movement_id,
    v_profile_id,
    trim(p_reason)
  )
  RETURNING * INTO v_reversal;

  RETURN v_reversal;
END;
$$;

REVOKE ALL ON FUNCTION public.receive_stock(uuid, uuid, uuid, numeric, uuid, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.transfer_stock(uuid, uuid, uuid, numeric, uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.adjust_stock(uuid, uuid, numeric, uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reverse_movement(uuid, uuid, text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.receive_stock(uuid, uuid, uuid, numeric, uuid, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transfer_stock(uuid, uuid, uuid, numeric, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.adjust_stock(uuid, uuid, numeric, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reverse_movement(uuid, uuid, text) TO authenticated;

-- 4. Views & Paginated Movement RPC
CREATE OR REPLACE VIEW public.inventory_overview
WITH (security_invoker = true) AS
SELECT
  sb.organization_id,
  sb.warehouse_id,
  w.name AS warehouse_name,
  sb.location_id,
  l.location_code,
  sb.product_id,
  p.sku,
  p.name AS product_name,
  p.reorder_level,
  sb.batch_id,
  b.batch_number,
  b.expiry_date,
  sb.quantity_on_hand,
  sb.quantity_reserved,
  (sb.quantity_on_hand - sb.quantity_reserved) AS quantity_available,
  COALESCE(exp.incoming_qty, 0) AS quantity_incoming
FROM public.stock_balances sb
JOIN public.warehouses w ON w.id = sb.warehouse_id
JOIN public.locations l ON l.id = sb.location_id
JOIN public.products p ON p.id = sb.product_id
JOIN public.batches b ON b.id = sb.batch_id
LEFT JOIN (
  SELECT warehouse_id, product_id, SUM(quantity) AS incoming_qty
  FROM public.expected_receipts
  WHERE status = 'expected'
  GROUP BY warehouse_id, product_id
) exp ON exp.warehouse_id = sb.warehouse_id AND exp.product_id = sb.product_id;

CREATE OR REPLACE VIEW public.location_occupancy
WITH (security_invoker = true) AS
SELECT
  l.id AS location_id,
  l.organization_id,
  l.warehouse_id,
  w.name AS warehouse_name,
  l.location_code,
  l.location_name,
  l.location_type,
  l.capacity,
  l.status,
  COALESCE(SUM(sb.quantity_on_hand), 0) AS total_on_hand,
  CASE
    WHEN l.capacity IS NOT NULL AND l.capacity > 0
      THEN ROUND((COALESCE(SUM(sb.quantity_on_hand), 0) / l.capacity) * 100, 2)
    ELSE NULL
  END AS occupancy_pct
FROM public.locations l
JOIN public.warehouses w ON w.id = l.warehouse_id
LEFT JOIN public.stock_balances sb ON sb.location_id = l.id
GROUP BY l.id, l.organization_id, l.warehouse_id, w.name, l.location_code, l.location_name, l.location_type, l.capacity, l.status;

CREATE OR REPLACE FUNCTION public.stock_movements_page(
  p_org_id uuid,
  p_product_id uuid DEFAULT NULL,
  p_movement_type public.movement_type DEFAULT NULL,
  p_limit integer DEFAULT 20,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  operation_id uuid,
  product_id uuid,
  sku text,
  product_name text,
  batch_id uuid,
  batch_number text,
  quantity numeric,
  movement_type public.movement_type,
  source_location_id uuid,
  source_location_code text,
  destination_location_id uuid,
  destination_location_code text,
  reversed_movement_id uuid,
  reason text,
  created_at timestamptz,
  total_count bigint
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT
    sm.id,
    sm.operation_id,
    sm.product_id,
    p.sku,
    p.name AS product_name,
    sm.batch_id,
    b.batch_number,
    sm.quantity,
    sm.movement_type,
    sm.source_location_id,
    sl.location_code AS source_location_code,
    sm.destination_location_id,
    dl.location_code AS destination_location_code,
    sm.reversed_movement_id,
    sm.reason,
    sm.created_at,
    COUNT(*) OVER () AS total_count
  FROM public.stock_movements sm
  JOIN public.products p ON p.id = sm.product_id
  JOIN public.batches b ON b.id = sm.batch_id
  LEFT JOIN public.locations sl ON sl.id = sm.source_location_id
  LEFT JOIN public.locations dl ON dl.id = sm.destination_location_id
  WHERE sm.organization_id = p_org_id
    AND (p_product_id IS NULL OR sm.product_id = p_product_id)
    AND (p_movement_type IS NULL OR sm.movement_type = p_movement_type)
  ORDER BY sm.created_at DESC
  LIMIT GREATEST(1, LEAST(p_limit, 100))
  OFFSET GREATEST(0, p_offset);
$$;

REVOKE ALL ON FUNCTION public.stock_movements_page(uuid, uuid, public.movement_type, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stock_movements_page(uuid, uuid, public.movement_type, integer, integer) TO authenticated;

-- 5. RLS & Privileges
ALTER TABLE public.warehouses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expected_receipts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.warehouses, public.locations, public.products, public.batches, public.stock_balances, public.stock_movements, public.expected_receipts FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.stock_balances, public.stock_movements FROM authenticated;

-- Warehouses
CREATE POLICY warehouses_select_member ON public.warehouses
  FOR SELECT TO authenticated USING (public.is_org_member(organization_id));
CREATE POLICY warehouses_write_manager ON public.warehouses
  FOR ALL TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['admin', 'warehouse_manager']::public.app_role[]))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['admin', 'warehouse_manager']::public.app_role[]));

-- Locations
CREATE POLICY locations_select_member ON public.locations
  FOR SELECT TO authenticated USING (public.is_org_member(organization_id));
CREATE POLICY locations_write_manager ON public.locations
  FOR ALL TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['admin', 'warehouse_manager']::public.app_role[]))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['admin', 'warehouse_manager']::public.app_role[]));

-- Products
CREATE POLICY products_select_member ON public.products
  FOR SELECT TO authenticated USING (public.is_org_member(organization_id));
CREATE POLICY products_write_staff ON public.products
  FOR ALL TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]));

-- Batches
CREATE POLICY batches_select_member ON public.batches
  FOR SELECT TO authenticated USING (public.is_org_member(organization_id));
CREATE POLICY batches_write_staff ON public.batches
  FOR ALL TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]));

-- Stock balances & movements (read-only for org members; writes only via SECURITY DEFINER RPCs)
CREATE POLICY stock_balances_select_member ON public.stock_balances
  FOR SELECT TO authenticated USING (public.is_org_member(organization_id));

CREATE POLICY stock_movements_select_member ON public.stock_movements
  FOR SELECT TO authenticated USING (public.is_org_member(organization_id));

-- Expected receipts
CREATE POLICY expected_receipts_select_member ON public.expected_receipts
  FOR SELECT TO authenticated USING (public.is_org_member(organization_id));
CREATE POLICY expected_receipts_write_staff ON public.expected_receipts
  FOR ALL TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]));
