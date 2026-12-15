-- Phase 4: Maps & Live Tracking
-- Blueprint §6.2 (M, N), §8, §13 & AGENTS.md §3.8–3.10

CREATE TYPE public.tracking_source AS ENUM (
  'gps_device',
  'driver_mobile',
  'simulated',
  'manual'
);

CREATE TABLE public.device_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  vehicle_id uuid NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  label text NOT NULL DEFAULT '',
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_device_tokens_vehicle ON public.device_tokens (vehicle_id);

CREATE TABLE public.vehicle_current_locations (
  vehicle_id uuid PRIMARY KEY REFERENCES public.vehicles(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  shipment_id uuid REFERENCES public.shipments(id) ON DELETE SET NULL,
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  accuracy double precision CHECK (accuracy IS NULL OR accuracy >= 0),
  source public.tracking_source NOT NULL DEFAULT 'simulated',
  recorded_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_vcl_org ON public.vehicle_current_locations (organization_id);

CREATE TABLE public.tracking_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  vehicle_id uuid NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  shipment_id uuid REFERENCES public.shipments(id) ON DELETE SET NULL,
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  accuracy double precision CHECK (accuracy IS NULL OR accuracy >= 0),
  source public.tracking_source NOT NULL DEFAULT 'simulated',
  event_identifier text NOT NULL CHECK (char_length(trim(event_identifier)) BETWEEN 1 AND 120),
  recorded_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (vehicle_id, event_identifier)
);

CREATE INDEX idx_tracking_events_veh_time ON public.tracking_events (vehicle_id, recorded_at DESC);
CREATE INDEX idx_tracking_events_org ON public.tracking_events (organization_id);

CREATE OR REPLACE FUNCTION public.ingest_location_event(
  p_vehicle_id uuid,
  p_latitude double precision,
  p_longitude double precision,
  p_recorded_at timestamptz,
  p_source public.tracking_source,
  p_event_identifier text,
  p_shipment_id uuid DEFAULT NULL,
  p_accuracy double precision DEFAULT NULL,
  p_device_token_hash text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_org_id uuid;
  v_token_id uuid;
  v_shp_org uuid;
  v_shp_veh uuid;
  v_existing_id uuid;
  v_current_recorded_at timestamptz;
BEGIN
  IF p_latitude IS NULL OR p_latitude < -90 OR p_latitude > 90 THEN
    RAISE EXCEPTION 'validation_error: latitude out of range [-90, 90]' USING ERRCODE = '22023';
  END IF;
  IF p_longitude IS NULL OR p_longitude < -180 OR p_longitude > 180 THEN
    RAISE EXCEPTION 'validation_error: longitude out of range [-180, 180]' USING ERRCODE = '22023';
  END IF;
  IF p_accuracy IS NOT NULL AND p_accuracy < 0 THEN
    RAISE EXCEPTION 'validation_error: accuracy must be non-negative' USING ERRCODE = '22023';
  END IF;
  IF p_recorded_at IS NULL OR p_recorded_at > (now() + interval '5 minutes') OR p_recorded_at < (now() - interval '30 days') THEN
    RAISE EXCEPTION 'validation_error: recorded_at outside allowed window' USING ERRCODE = '22023';
  END IF;

  SELECT organization_id INTO v_org_id FROM public.vehicles WHERE id = p_vehicle_id;
  IF v_org_id IS NULL THEN
    RAISE EXCEPTION 'not_found: vehicle not found' USING ERRCODE = 'P0002';
  END IF;

  IF p_device_token_hash IS NOT NULL THEN
    SELECT id INTO v_token_id
    FROM public.device_tokens
    WHERE vehicle_id = p_vehicle_id
      AND token_hash = p_device_token_hash
      AND revoked_at IS NULL;

    IF v_token_id IS NULL THEN
      RAISE EXCEPTION 'permission_denied: invalid or revoked device token' USING ERRCODE = '42501';
    END IF;

    UPDATE public.device_tokens SET last_used_at = now() WHERE id = v_token_id;
  ELSE
    IF NOT public.has_org_role(v_org_id, ARRAY['admin', 'warehouse_manager', 'logistics_staff']::public.app_role[]) THEN
      RAISE EXCEPTION 'permission_denied: insufficient role to ingest location' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF p_shipment_id IS NOT NULL THEN
    SELECT organization_id, vehicle_id INTO v_shp_org, v_shp_veh
    FROM public.shipments WHERE id = p_shipment_id;

    IF v_shp_org IS DISTINCT FROM v_org_id OR v_shp_veh IS DISTINCT FROM p_vehicle_id THEN
      RAISE EXCEPTION 'validation_error: shipment does not match vehicle/organization' USING ERRCODE = '22023';
    END IF;
  END IF;

  SELECT id INTO v_existing_id
  FROM public.tracking_events
  WHERE vehicle_id = p_vehicle_id AND event_identifier = p_event_identifier;

  IF v_existing_id IS NOT NULL THEN
    RETURN jsonb_build_object('status', 'duplicate', 'applied', false, 'event_id', v_existing_id);
  END IF;

  INSERT INTO public.tracking_events (
    organization_id, vehicle_id, shipment_id, latitude, longitude, accuracy, source, event_identifier, recorded_at
  )
  VALUES (
    v_org_id, p_vehicle_id, p_shipment_id, p_latitude, p_longitude, p_accuracy, p_source, trim(p_event_identifier), p_recorded_at
  )
  RETURNING id INTO v_existing_id;

  SELECT recorded_at INTO v_current_recorded_at
  FROM public.vehicle_current_locations
  WHERE vehicle_id = p_vehicle_id
  FOR UPDATE;

  IF v_current_recorded_at IS NULL OR p_recorded_at > v_current_recorded_at THEN
    INSERT INTO public.vehicle_current_locations (
      vehicle_id, organization_id, shipment_id, latitude, longitude, accuracy, source, recorded_at, received_at
    )
    VALUES (
      p_vehicle_id, v_org_id, p_shipment_id, p_latitude, p_longitude, p_accuracy, p_source, p_recorded_at, now()
    )
    ON CONFLICT (vehicle_id) DO UPDATE SET
      shipment_id = EXCLUDED.shipment_id,
      latitude = EXCLUDED.latitude,
      longitude = EXCLUDED.longitude,
      accuracy = EXCLUDED.accuracy,
      source = EXCLUDED.source,
      recorded_at = EXCLUDED.recorded_at,
      received_at = now();

    RETURN jsonb_build_object('status', 'applied', 'applied', true, 'event_id', v_existing_id);
  END IF;

  RETURN jsonb_build_object('status', 'out_of_order', 'applied', false, 'event_id', v_existing_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.purge_tracking_events(p_older_than_days integer DEFAULT 90)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_deleted integer;
BEGIN
  IF p_older_than_days < 1 THEN
    RAISE EXCEPTION 'validation_error: older_than_days must be >= 1' USING ERRCODE = '22023';
  END IF;

  DELETE FROM public.tracking_events
  WHERE recorded_at < now() - make_interval(days => p_older_than_days);

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.ingest_location_event(uuid, double precision, double precision, timestamptz, public.tracking_source, text, uuid, double precision, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.purge_tracking_events(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ingest_location_event(uuid, double precision, double precision, timestamptz, public.tracking_source, text, uuid, double precision, text) TO authenticated;

ALTER TABLE public.device_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicle_current_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tracking_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.device_tokens, public.vehicle_current_locations, public.tracking_events FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.vehicle_current_locations, public.tracking_events FROM authenticated;

CREATE POLICY device_tokens_admin_only ON public.device_tokens
  FOR ALL TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['admin']::public.app_role[]))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['admin']::public.app_role[]));

CREATE POLICY vcl_select_member ON public.vehicle_current_locations
  FOR SELECT TO authenticated USING (public.is_org_member(organization_id));

CREATE POLICY tracking_events_select_member ON public.tracking_events
  FOR SELECT TO authenticated USING (public.is_org_member(organization_id));

-- Realtime publication (RLS-enforced)
ALTER PUBLICATION supabase_realtime ADD TABLE public.vehicle_current_locations;
ALTER PUBLICATION supabase_realtime ADD TABLE public.shipments;
