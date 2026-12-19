-- Security Hardening Migration (Supply Sarthi):
-- 1. Explicitly revoke anon privileges on v2 tables introduced in 20261219000014.
-- 2. Re-issue explicit REVOKE/GRANT on list_audit_logs after 20261219000013 replacement.
-- 3. Enforce manager-only workflow transitions and freight/completion protection on operational_requests.
-- 4. Allow org members to post authenticated request comments without author impersonation.

REVOKE ALL ON TABLE
  public.operational_requests,
  public.request_items,
  public.request_comments,
  public.request_activity,
  public.product_storage_requirements,
  public.location_inspections
FROM anon;

REVOKE ALL ON FUNCTION public.list_audit_logs(uuid, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_audit_logs(uuid, integer, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.enforce_operational_request_rbac()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_is_manager boolean;
BEGIN
  v_is_manager := public.has_org_role(
    NEW.organization_id,
    ARRAY['admin', 'warehouse_manager']::public.app_role[]
  );

  IF v_is_manager THEN
    RETURN NEW;
  END IF;

  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
     OR NEW.category IS DISTINCT FROM OLD.category
     OR NEW.token_code IS DISTINCT FROM OLD.token_code
     OR NEW.requested_by IS DISTINCT FROM OLD.requested_by THEN
    RAISE EXCEPTION 'permission_denied: immutable request metadata'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
     AND NEW.status IN ('approved', 'rejected', 'closed') THEN
    RAISE EXCEPTION 'permission_denied: only admin or manager can approve, reject, or close requests'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.freight_cost IS DISTINCT FROM OLD.freight_cost
     OR NEW.resolution_notes IS DISTINCT FROM OLD.resolution_notes
     OR NEW.completed_at IS DISTINCT FROM OLD.completed_at THEN
    RAISE EXCEPTION 'permission_denied: only admin or manager can finalize freight or resolution fields'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_operational_request_rbac ON public.operational_requests;
CREATE TRIGGER trg_enforce_operational_request_rbac
  BEFORE UPDATE ON public.operational_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_operational_request_rbac();

DROP POLICY IF EXISTS req_comments_insert_member ON public.request_comments;
CREATE POLICY req_comments_insert_member ON public.request_comments
  FOR INSERT TO authenticated
  WITH CHECK (
    author_id = public.current_profile_id()
    AND EXISTS (
      SELECT 1
      FROM public.operational_requests r
      WHERE r.id = request_id
        AND public.is_org_member(r.organization_id)
    )
  );
