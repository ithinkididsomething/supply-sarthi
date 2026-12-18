-- Phase 2: Multi-device Supabase Realtime sync publication and replica identity.
-- Never publishes sensitive tables (device_tokens, audit_logs, memberships).
-- All listed tables already have SELECT RLS policies scoped via public.is_org_member(organization_id).

DO $$
DECLARE
  v_table text;
  v_tables text[] := ARRAY[
    'products',
    'batches',
    'stock_balances',
    'stock_movements',
    'warehouses',
    'locations',
    'vehicles',
    'expected_receipts',
    'cv_scans',
    'cv_events'
  ];
BEGIN
  FOREACH v_table IN ARRAY v_tables LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = v_table
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_table);
    END IF;

    EXECUTE format('ALTER TABLE public.%I REPLICA IDENTITY FULL', v_table);
  END LOOP;
END;
$$;
