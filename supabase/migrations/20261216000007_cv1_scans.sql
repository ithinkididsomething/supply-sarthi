-- CV-1: CV scan metadata, confidence scores, human corrections, and private image bucket.
-- Decisions CV-D4, CV-D11, CV-D14 & AGENTS.md §3.4, §3.7, §3.15
-- `public.products` remains unchanged (brand and printed net weight stay in cv_scans JSON).

CREATE TABLE public.cv_scans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  scan_type text NOT NULL CHECK (
    scan_type IN ('barcode', 'packaging', 'scale', 'fruit', 'loose_assisted')
  ),
  storage_path text CHECK (storage_path IS NULL OR char_length(trim(storage_path)) BETWEEN 1 AND 500),
  raw_fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  field_confidences jsonb NOT NULL DEFAULT '{}'::jsonb,
  user_corrections jsonb NOT NULL DEFAULT '{}'::jsonb,
  low_confidence_flag boolean NOT NULL DEFAULT false,
  linked_cv_event_id uuid REFERENCES public.cv_events(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_cv_scans_org_created ON public.cv_scans (organization_id, created_at DESC);
CREATE INDEX idx_cv_scans_org_type ON public.cv_scans (organization_id, scan_type);
CREATE INDEX idx_cv_scans_event ON public.cv_scans (linked_cv_event_id)
  WHERE linked_cv_event_id IS NOT NULL;

CREATE TRIGGER trg_cv_scans_updated_at
  BEFORE UPDATE ON public.cv_scans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.cv_scans ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.cv_scans FROM anon;
REVOKE DELETE ON public.cv_scans FROM authenticated;

CREATE POLICY cv_scans_select_member
  ON public.cv_scans FOR SELECT TO authenticated
  USING (public.is_org_member(organization_id));

CREATE POLICY cv_scans_insert_staff
  ON public.cv_scans FOR INSERT TO authenticated
  WITH CHECK (
    public.has_org_role(
      organization_id,
      ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]
    )
    AND (uploaded_by IS NULL OR uploaded_by = public.current_profile_id())
  );

CREATE POLICY cv_scans_update_staff
  ON public.cv_scans FOR UPDATE TO authenticated
  USING (
    public.has_org_role(
      organization_id,
      ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]
    )
  )
  WITH CHECK (
    public.has_org_role(
      organization_id,
      ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]
    )
  );

-- Private Storage bucket for CV capture images (path format: <organization_id>/<scan_id>/<file>)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'cv-scans',
  'cv-scans',
  false,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY cv_scans_objects_select_member
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'cv-scans'
    AND name ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/'
    AND public.is_org_member(((storage.foldername(name))[1])::uuid)
  );

CREATE POLICY cv_scans_objects_insert_staff
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'cv-scans'
    AND name ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/'
    AND public.has_org_role(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]
    )
  );

CREATE POLICY cv_scans_objects_update_staff
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'cv-scans'
    AND name ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/'
    AND public.has_org_role(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]
    )
  )
  WITH CHECK (
    bucket_id = 'cv-scans'
    AND name ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/'
    AND public.has_org_role(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['admin', 'warehouse_manager', 'inventory_staff']::public.app_role[]
    )
  );
