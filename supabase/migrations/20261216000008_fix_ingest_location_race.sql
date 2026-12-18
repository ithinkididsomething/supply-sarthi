-- Fix 4: Make public.ingest_location_event idempotency and current-location upsert atomic.
-- Verified: public.tracking_events already enforces UNIQUE (vehicle_id, event_identifier)
-- in 20261216000004_phase4_tracking.sql, so ON CONFLICT (vehicle_id, event_identifier) uses it.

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
  v_rows integer;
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

  INSERT INTO public.tracking_events (
    organization_id, vehicle_id, shipment_id, latitude, longitude, accuracy, source, event_identifier, recorded_at
  )
  VALUES (
    v_org_id, p_vehicle_id, p_shipment_id, p_latitude, p_longitude, p_accuracy, p_source, trim(p_event_identifier), p_recorded_at
  )
  ON CONFLICT (vehicle_id, event_identifier) DO NOTHING
  RETURNING id INTO v_existing_id;

  IF v_existing_id IS NULL THEN
    SELECT id INTO v_existing_id
    FROM public.tracking_events
    WHERE vehicle_id = p_vehicle_id AND event_identifier = trim(p_event_identifier);

    RETURN jsonb_build_object('status', 'duplicate', 'applied', false, 'event_id', v_existing_id);
  END IF;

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
    received_at = now()
  WHERE public.vehicle_current_locations.recorded_at < EXCLUDED.recorded_at;

  GET DIAGNOSTICS v_rows = ROW_COUNT;

  IF v_rows > 0 THEN
    RETURN jsonb_build_object('status', 'applied', 'applied', true, 'event_id', v_existing_id);
  END IF;

  RETURN jsonb_build_object('status', 'out_of_order', 'applied', false, 'event_id', v_existing_id);
END;
$$;

REVOKE ALL ON FUNCTION public.ingest_location_event(uuid, double precision, double precision, timestamptz, public.tracking_source, text, uuid, double precision, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ingest_location_event(uuid, double precision, double precision, timestamptz, public.tracking_source, text, uuid, double precision, text) TO authenticated;
