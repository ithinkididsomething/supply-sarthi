-- Audits every table in schema `public` for RLS enabled and at least one policy.
-- Outputs `MISSING_RLS <table>` for any violation (verify.sh fails if present).
SELECT 'MISSING_RLS ' || c.relname
FROM pg_catalog.pg_class c
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind IN ('r', 'p')
  AND (
    NOT c.relrowsecurity
    OR NOT EXISTS (
      SELECT 1
      FROM pg_catalog.pg_policies p
      WHERE p.schemaname = n.nspname
        AND p.tablename = c.relname
    )
  )
ORDER BY c.relname;
