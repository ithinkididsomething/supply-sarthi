-- SUPPLY SARTHI — Delivery Check-in Portal (Consent-Based Driver GPS Sharing)
-- Non-breaking additive migration reusing existing shipments, operational_requests,
-- organizations, profiles, audit_logs, and 4-role RBAC.
--
-- Security guarantees:
--   * Raw check-in tokens and session credentials are NEVER stored at rest (SHA-256 hex only).
--   * anon holds ZERO privileges on all four tables.
--   * Public driver operations go exclusively through the delivery-checkin Edge Function.
--   * Authenticated access is enforced via RLS (admin, warehouse_manager, logistics_staff;
--     inventory_staff has NO access to driver location histories).
--   * Active sessions terminate automatically when a shipment completes or is cancelled.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'checkin_link_status') THEN
    CREATE TYPE public.checkin_link_status AS ENUM ('active', 'revoked', 'expired', 'completed');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'checkin_session_status') THEN
    CREATE TYPE public.checkin_session_status AS ENUM ('active', 'stopped', 'expired', 'revoked', 'completed');
  END IF;
END $$;

-- 1. Check-in Links (one or more participants per delivery; default policy = revoke prior active link on regenerate)
CREATE TABLE IF NOT EXISTS public.delivery_checkin_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  shipment_id uuid NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  delivery_token_id uuid REFERENCES public.operational_requests(id) ON DELETE SET NULL,
  participant_label text NOT NULL DEFAULT 'Primary Driver',
  token_hash text NOT NULL UNIQUE CHECK (char_length(token_hash) = 64),
  default_duration_minutes integer NOT NULL DEFAULT 120 CHECK (default_duration_minutes BETWEEN 15 AND 720),
  max_duration_minutes integer NOT NULL DEFAULT 240 CHECK (max_duration_minutes BETWEEN 30 AND 1440),
  update_interval_seconds integer NOT NULL DEFAULT 300 CHECK (update_interval_seconds IN (60, 300, 600, 900)),
  status public.checkin_link_status NOT NULL DEFAULT 'active',
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  last_opened_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (max_duration_minutes >= default_duration_minutes),
  CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS idx_checkin_links_org_shipment
  ON public.delivery_checkin_links (organization_id, shipment_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_checkin_links_delivery_token
  ON public.delivery_checkin_links (delivery_token_id) WHERE delivery_token_id IS NOT NULL;

CREATE TRIGGER trg_delivery_checkin_links_updated_at
  BEFORE UPDATE ON public.delivery_checkin_links
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Consent-Based Location Sharing Sessions (at most one active session per link)
CREATE TABLE IF NOT EXISTS public.delivery_location_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  shipment_id uuid NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  delivery_token_id uuid REFERENCES public.operational_requests(id) ON DELETE SET NULL,
  link_id uuid NOT NULL REFERENCES public.delivery_checkin_links(id) ON DELETE CASCADE,
  session_token_hash text NOT NULL UNIQUE CHECK (char_length(session_token_hash) = 64),
  duration_minutes integer NOT NULL CHECK (duration_minutes BETWEEN 15 AND 1440),
  update_interval_seconds integer NOT NULL DEFAULT 300 CHECK (update_interval_seconds IN (60, 300, 600, 900)),
  status public.checkin_session_status NOT NULL DEFAULT 'active',
  consent_timestamp timestamptz NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  stopped_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (expires_at > started_at)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_checkin_sessions_one_active_per_link
  ON public.delivery_location_sessions (link_id)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_checkin_sessions_org_shipment
  ON public.delivery_location_sessions (organization_id, shipment_id, started_at DESC);

CREATE TRIGGER trg_delivery_location_sessions_updated_at
  BEFORE UPDATE ON public.delivery_location_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Immutable GPS History Samples
CREATE TABLE IF NOT EXISTS public.delivery_location_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES public.delivery_location_sessions(id) ON DELETE CASCADE,
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  accuracy double precision CHECK (accuracy IS NULL OR accuracy >= 0),
  device_timestamp timestamptz,
  received_at timestamptz NOT NULL DEFAULT now(),
  client_sample_id text
);

CREATE INDEX IF NOT EXISTS idx_checkin_history_session_time
  ON public.delivery_location_history (session_id, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_checkin_history_org_time
  ON public.delivery_location_history (organization_id, received_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_checkin_history_dedupe
  ON public.delivery_location_history (session_id, client_sample_id)
  WHERE client_sample_id IS NOT NULL;

-- 4. Latest Accepted Location per Session (fast realtime subscription target)
CREATE TABLE IF NOT EXISTS public.delivery_latest_locations (
  session_id uuid PRIMARY KEY REFERENCES public.delivery_location_sessions(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  shipment_id uuid NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  accuracy double precision CHECK (accuracy IS NULL OR accuracy >= 0),
  device_timestamp timestamptz,
  received_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_checkin_latest_org_shipment
  ON public.delivery_latest_locations (organization_id, shipment_id);

-- 5. Strict RLS & Privilege Hardening
ALTER TABLE public.delivery_checkin_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_location_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_location_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_latest_locations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
  public.delivery_checkin_links,
  public.delivery_location_sessions,
  public.delivery_location_history,
  public.delivery_latest_locations
FROM anon;

-- Management roles (admin, warehouse_manager, logistics_staff) ONLY.
-- inventory_staff is intentionally excluded from driver GPS location access.
DROP POLICY IF EXISTS checkin_links_select_mgmt ON public.delivery_checkin_links;
CREATE POLICY checkin_links_select_mgmt ON public.delivery_checkin_links
  FOR SELECT TO authenticated
  USING (
    public.has_org_role(organization_id, ARRAY['admin', 'warehouse_manager', 'logistics_staff']::public.app_role[])
  );

DROP POLICY IF EXISTS checkin_links_insert_mgmt ON public.delivery_checkin_links;
CREATE POLICY checkin_links_insert_mgmt ON public.delivery_checkin_links
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_org_role(organization_id, ARRAY['admin', 'warehouse_manager', 'logistics_staff']::public.app_role[])
  );

DROP POLICY IF EXISTS checkin_links_update_mgmt ON public.delivery_checkin_links;
CREATE POLICY checkin_links_update_mgmt ON public.delivery_checkin_links
  FOR UPDATE TO authenticated
  USING (
    public.has_org_role(organization_id, ARRAY['admin', 'warehouse_manager', 'logistics_staff']::public.app_role[])
  );

DROP POLICY IF EXISTS checkin_sessions_select_mgmt ON public.delivery_location_sessions;
CREATE POLICY checkin_sessions_select_mgmt ON public.delivery_location_sessions
  FOR SELECT TO authenticated
  USING (
    public.has_org_role(organization_id, ARRAY['admin', 'warehouse_manager', 'logistics_staff']::public.app_role[])
  );

DROP POLICY IF EXISTS checkin_sessions_update_mgmt ON public.delivery_location_sessions;
CREATE POLICY checkin_sessions_update_mgmt ON public.delivery_location_sessions
  FOR UPDATE TO authenticated
  USING (
    public.has_org_role(organization_id, ARRAY['admin', 'warehouse_manager', 'logistics_staff']::public.app_role[])
  );

DROP POLICY IF EXISTS checkin_history_select_mgmt ON public.delivery_location_history;
CREATE POLICY checkin_history_select_mgmt ON public.delivery_location_history
  FOR SELECT TO authenticated
  USING (
    public.has_org_role(organization_id, ARRAY['admin', 'warehouse_manager', 'logistics_staff']::public.app_role[])
  );

DROP POLICY IF EXISTS checkin_latest_select_mgmt ON public.delivery_latest_locations;
CREATE POLICY checkin_latest_select_mgmt ON public.delivery_latest_locations
  FOR SELECT TO authenticated
  USING (
    public.has_org_role(organization_id, ARRAY['admin', 'warehouse_manager', 'logistics_staff']::public.app_role[])
  );

-- 6. Auto-terminate active check-in sessions & links when shipment finishes or is cancelled
CREATE OR REPLACE FUNCTION public.close_checkin_on_shipment_complete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.shipment_status IN ('delivered', 'cancelled')
     AND OLD.shipment_status IS DISTINCT FROM NEW.shipment_status THEN
    UPDATE public.delivery_location_sessions
    SET status = CASE WHEN NEW.shipment_status = 'delivered' THEN 'completed'::public.checkin_session_status ELSE 'revoked'::public.checkin_session_status END,
        stopped_at = COALESCE(stopped_at, now())
    WHERE shipment_id = NEW.id AND status = 'active';

    UPDATE public.delivery_checkin_links
    SET status = CASE WHEN NEW.shipment_status = 'delivered' THEN 'completed'::public.checkin_link_status ELSE 'revoked'::public.checkin_link_status END,
        revoked_at = CASE WHEN NEW.shipment_status = 'cancelled' THEN COALESCE(revoked_at, now()) ELSE revoked_at END
    WHERE shipment_id = NEW.id AND status = 'active';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_close_checkin_on_shipment_complete ON public.shipments;
CREATE TRIGGER trg_close_checkin_on_shipment_complete
  AFTER UPDATE OF shipment_status ON public.shipments
  FOR EACH ROW EXECUTE FUNCTION public.close_checkin_on_shipment_complete();

-- 7. Data retention helper (callable by cron / admin only; default 30 days)
CREATE OR REPLACE FUNCTION public.prune_delivery_location_history(p_retention_days integer DEFAULT 30)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_deleted integer;
BEGIN
  IF p_retention_days < 1 THEN
    RAISE EXCEPTION 'validation_error: retention days must be >= 1' USING ERRCODE = '22023';
  END IF;

  DELETE FROM public.delivery_location_history
  WHERE received_at < now() - make_interval(days => p_retention_days);

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.prune_delivery_location_history(integer) FROM PUBLIC, anon, authenticated;

-- 8. Realtime publication for live management map updates
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.delivery_location_sessions;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.delivery_latest_locations;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;
