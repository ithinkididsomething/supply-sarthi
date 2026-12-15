# Phase 1 Acceptance Evidence — Auth, RLS & Application Shell

## 1. Quality Gate (`VERIFY_REQUIRE_DB=1 bash scripts/verify.sh`)
- `✔ typecheck`
- `✔ lint` (`react/jsx-no-literals` enforced)
- `✔ unit-tests` (7 test files, 16+ tests passing: `AppLayout.test.tsx`, `StatusBadge.test.tsx`, `permissions.test.ts`, `errors.test.ts`, `DataTable.test.tsx`, `RouteGuards.test.tsx`, `AuthFlow.test.tsx`)
- `✔ build`
- `✔ db-reset` (`20261216000001_phase1_auth_rls.sql` + `supabase/seed.sql`)
- `✔ db-tests` (`supabase/tests/01_auth_rls.test.sql`: 18 pgTAP assertions covering org isolation, `anon` zero access, profile trigger, `create_organization`, viewer RPC denial, last-admin protection)
- `✔ rls-audit` (`scripts/audit-rls.sql` returned zero `MISSING_RLS` tables)
- `✔ no-service-role-in-frontend`
- `✔ no-committed-env`
- `RESULT: GREEN`

## 2. Real JWT Query Proof (Local Supabase REST/Auth API)
- Signed in as `viewer@alpha.local` via `POST /auth/v1/token?grant_type=password`:
  - `GET /rest/v1/organizations?select=name,organization_code`: returned only `{"name":"Supply Sarthi Alpha","organization_code":"org-alpha"}` (`org-beta` is invisible).
  - `POST /rest/v1/rpc/update_organization`: rejected with HTTP `403` (`VIEWER_ADMIN_RPC_DENIED=403`).

## 3. Login → Onboarding → Dashboard Flow
- Verified in `src/app/auth/AuthFlow.test.tsx` (sign-in with 0 memberships routes to `/onboarding`, `createOrganization` creates org + routes to `/`).
