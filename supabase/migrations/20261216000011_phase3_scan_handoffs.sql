-- Phase 3: Durable cross-device scan handoffs (Presence carries online devices only).
-- Respects CV-D33 (zero images stored), RLS, SECURITY DEFINER + SET search_path = ''.

CREATE TABLE public.scan_handoffs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  source_device_id text NOT NULL CHECK (char_length(trim(source_device_id)) BETWEEN 1 AND 120),
  target_device_ids text[] NOT NULL DEFAULT ARRAY[]::text[],
  barcode text NOT NULL CHECK (char_length(trim(barcode)) BETWEEN 1 AND 256),
  format text NOT NULL DEFAULT 'manual',
  gs1 jsonb,
  matched_product_ids uuid[] NOT NULL DEFAULT ARRAY[]::uuid[],
  draft jsonb NOT NULL DEFAULT '{}'::jsonb,
  draft_version integer NOT NULL DEFAULT 0 CHECK (draft_version >= 0),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'claimed', 'completed', 'cancelled', 'expired')),
  claimed_by_device text,
  completed_by_device text,
  resulting_scan_id uuid REFERENCES public.cv_scans(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '10 minutes'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_scan_handoffs_creator_status ON public.scan_handoffs (created_by, status);
CREATE INDEX idx_scan_handoffs_org_status ON public.scan_handoffs (organization_id, status);

CREATE TRIGGER trg_scan_handoffs_updated_at
  BEFORE UPDATE ON public.scan_handoffs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Lazy expiry helper called from create_scan_handoff (and optionally pg_cron if installed).
CREATE OR REPLACE FUNCTION public.expire_stale_scan_handoffs()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_updated integer;
BEGIN
  UPDATE public.scan_handoffs
  SET status = 'expired'
  WHERE status IN ('pending', 'claimed')
    AND expires_at <= now();

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_scan_handoff(
  p_org_id uuid,
  p_barcode text,
  p_format text,
  p_gs1 jsonb,
  p_source_device text,
  p_target_devices text[],
  p_matched_product_ids uuid[] DEFAULT ARRAY[]::uuid[]
)
RETURNS public.scan_handoffs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile_id uuid;
  v_row public.scan_handoffs;
BEGIN
  v_profile_id := public.current_profile_id();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'auth_required: authenticated user profile not found'
      USING ERRCODE = '42501';
  END IF;

  IF NOT public.has_org_role(
    p_org_id,
    ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]
  ) THEN
    RAISE EXCEPTION 'permission_denied: insufficient role to create scan handoff'
      USING ERRCODE = '42501';
  END IF;

  IF p_barcode IS NULL OR char_length(trim(p_barcode)) < 1 THEN
    RAISE EXCEPTION 'validation_error: barcode is required'
      USING ERRCODE = '22023';
  END IF;

  PERFORM public.expire_stale_scan_handoffs();

  INSERT INTO public.scan_handoffs (
    organization_id,
    created_by,
    source_device_id,
    target_device_ids,
    barcode,
    format,
    gs1,
    matched_product_ids
  )
  VALUES (
    p_org_id,
    v_profile_id,
    trim(p_source_device),
    COALESCE(p_target_devices, ARRAY[]::text[]),
    trim(p_barcode),
    COALESCE(NULLIF(trim(p_format), ''), 'manual'),
    p_gs1,
    COALESCE(p_matched_product_ids, ARRAY[]::uuid[])
  )
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_scan_handoff_draft(
  p_handoff_id uuid,
  p_draft jsonb,
  p_expected_version integer
)
RETURNS public.scan_handoffs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile_id uuid;
  v_existing public.scan_handoffs;
  v_updated public.scan_handoffs;
BEGIN
  v_profile_id := public.current_profile_id();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'auth_required: authenticated user profile not found'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_existing
  FROM public.scan_handoffs
  WHERE id = p_handoff_id;

  IF v_existing.id IS NULL THEN
    RAISE EXCEPTION 'not_found: handoff not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_existing.created_by <> v_profile_id OR NOT public.has_org_role(
    v_existing.organization_id,
    ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]
  ) THEN
    RAISE EXCEPTION 'permission_denied: not allowed to update this handoff'
      USING ERRCODE = '42501';
  END IF;

  IF v_existing.expires_at <= now() AND v_existing.status IN ('pending', 'claimed') THEN
    UPDATE public.scan_handoffs SET status = 'expired' WHERE id = p_handoff_id;
    RAISE EXCEPTION 'handoff_expired: handoff has expired'
      USING ERRCODE = '22023';
  END IF;

  IF v_existing.status NOT IN ('pending', 'claimed') THEN
    RAISE EXCEPTION 'already_completed: handoff is no longer editable'
      USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.scan_handoffs
  SET draft = COALESCE(p_draft, '{}'::jsonb),
      draft_version = draft_version + 1
  WHERE id = p_handoff_id
    AND draft_version = p_expected_version
    AND status IN ('pending', 'claimed')
  RETURNING * INTO v_updated;

  IF v_updated.id IS NULL THEN
    RAISE EXCEPTION 'version_conflict: draft was updated on another device'
      USING ERRCODE = '40001';
  END IF;

  RETURN v_updated;
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_scan_handoff(
  p_handoff_id uuid,
  p_device_id text
)
RETURNS public.scan_handoffs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile_id uuid;
  v_existing public.scan_handoffs;
  v_row public.scan_handoffs;
BEGIN
  v_profile_id := public.current_profile_id();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'auth_required: authenticated user profile not found'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_existing
  FROM public.scan_handoffs
  WHERE id = p_handoff_id;

  IF v_existing.id IS NULL THEN
    RAISE EXCEPTION 'not_found: handoff not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_existing.created_by <> v_profile_id OR NOT public.has_org_role(
    v_existing.organization_id,
    ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]
  ) THEN
    RAISE EXCEPTION 'permission_denied: not allowed to claim this handoff'
      USING ERRCODE = '42501';
  END IF;

  IF v_existing.expires_at <= now() AND v_existing.status IN ('pending', 'claimed') THEN
    UPDATE public.scan_handoffs SET status = 'expired' WHERE id = p_handoff_id;
    RAISE EXCEPTION 'handoff_expired: handoff has expired'
      USING ERRCODE = '22023';
  END IF;

  IF v_existing.status = 'completed' THEN
    RAISE EXCEPTION 'already_completed: handoff was already completed'
      USING ERRCODE = 'P0001';
  END IF;

  IF v_existing.status IN ('cancelled', 'expired') THEN
    RAISE EXCEPTION 'handoff_closed: handoff is no longer open'
      USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.scan_handoffs
  SET status = 'claimed',
      claimed_by_device = trim(p_device_id)
  WHERE id = p_handoff_id
    AND (
      status = 'pending'
      OR (status = 'claimed' AND (claimed_by_device IS NULL OR claimed_by_device = trim(p_device_id)))
    )
    AND expires_at > now()
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'already_completed: another device claimed this handoff'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_scan_handoff(
  p_handoff_id uuid,
  p_device_id text,
  p_resulting_scan_id uuid DEFAULT NULL
)
RETURNS public.scan_handoffs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile_id uuid;
  v_existing public.scan_handoffs;
  v_row public.scan_handoffs;
BEGIN
  v_profile_id := public.current_profile_id();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'auth_required: authenticated user profile not found'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_existing
  FROM public.scan_handoffs
  WHERE id = p_handoff_id;

  IF v_existing.id IS NULL THEN
    RAISE EXCEPTION 'not_found: handoff not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_existing.created_by <> v_profile_id OR NOT public.has_org_role(
    v_existing.organization_id,
    ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]
  ) THEN
    RAISE EXCEPTION 'permission_denied: not allowed to complete this handoff'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.scan_handoffs
  SET status = 'completed',
      completed_by_device = trim(p_device_id),
      resulting_scan_id = COALESCE(p_resulting_scan_id, resulting_scan_id)
  WHERE id = p_handoff_id
    AND status IN ('pending', 'claimed')
    AND (claimed_by_device IS NULL OR claimed_by_device = trim(p_device_id))
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'already_completed: handoff was already completed'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_scan_handoff(
  p_handoff_id uuid
)
RETURNS public.scan_handoffs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile_id uuid;
  v_existing public.scan_handoffs;
  v_row public.scan_handoffs;
BEGIN
  v_profile_id := public.current_profile_id();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'auth_required: authenticated user profile not found'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_existing
  FROM public.scan_handoffs
  WHERE id = p_handoff_id;

  IF v_existing.id IS NULL THEN
    RAISE EXCEPTION 'not_found: handoff not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_existing.created_by <> v_profile_id OR NOT public.has_org_role(
    v_existing.organization_id,
    ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]
  ) THEN
    RAISE EXCEPTION 'permission_denied: not allowed to cancel this handoff'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.scan_handoffs
  SET status = 'cancelled'
  WHERE id = p_handoff_id
    AND status IN ('pending', 'claimed')
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'already_completed: handoff cannot be cancelled'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.expire_stale_scan_handoffs() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_scan_handoff(uuid, text, text, jsonb, text, text[], uuid[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_scan_handoff_draft(uuid, jsonb, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.claim_scan_handoff(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.complete_scan_handoff(uuid, text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_scan_handoff(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.create_scan_handoff(uuid, text, text, jsonb, text, text[], uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_scan_handoff_draft(uuid, jsonb, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_scan_handoff(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_scan_handoff(uuid, text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_scan_handoff(uuid) TO authenticated;

ALTER TABLE public.scan_handoffs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.scan_handoffs FROM anon;
REVOKE DELETE ON public.scan_handoffs FROM authenticated;

CREATE POLICY scan_handoffs_select_own
  ON public.scan_handoffs FOR SELECT TO authenticated
  USING (
    created_by = public.current_profile_id()
    AND public.is_org_member(organization_id)
    AND public.has_org_role(
      organization_id,
      ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]
    )
  );

CREATE POLICY scan_handoffs_insert_own
  ON public.scan_handoffs FOR INSERT TO authenticated
  WITH CHECK (
    created_by = public.current_profile_id()
    AND public.is_org_member(organization_id)
    AND public.has_org_role(
      organization_id,
      ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]
    )
  );

CREATE POLICY scan_handoffs_update_own
  ON public.scan_handoffs FOR UPDATE TO authenticated
  USING (
    created_by = public.current_profile_id()
    AND public.is_org_member(organization_id)
    AND public.has_org_role(
      organization_id,
      ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]
    )
  )
  WITH CHECK (
    created_by = public.current_profile_id()
    AND public.is_org_member(organization_id)
    AND public.has_org_role(
      organization_id,
      ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]
    )
  );

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'scan_handoffs'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.scan_handoffs;
  END IF;
END;
$$;

ALTER TABLE public.scan_handoffs REPLICA IDENTITY FULL;
