# Phase 1 Plan — Authentication, RLS & Application Shell

Blueprint: §6.2 (A–C, O), §4.1, §4.3, §15.4
Rules: `AGENTS.md` §3–§4

## Slices (in build order)

1. **Database Migrations & RLS Audit**
   - `supabase/migrations/20261216000001_phase1_auth_rls.sql`: enums (`app_role`, `membership_status`), `organizations`, `profiles`, `memberships`, `audit_logs`, `handle_new_user()` trigger, `SECURITY DEFINER` non-recursive helpers (`current_profile_id`, `is_org_member`, `has_org_role`, `shares_org_with_profile`), RPCs (`create_organization`, `update_organization`, `set_member_role`, `set_member_status`, `log_audit`), strict RLS on every `public` table, `REVOKE` from `anon`/`PUBLIC`.
   - `scripts/audit-rls.sql`: audits every `public` table for RLS enabled + >=1 policy.
   - `supabase/seed.sql`: local-only seed with 2 organizations (Org A with all 5 roles, Org B with 1 admin).

2. **pgTAP Database Tests**
   - `supabase/tests/01_auth_rls.test.sql`: verifies RLS isolation (Org A vs Org B on every table), `anon` zero access, profile trigger on `auth.users`, `create_organization`, role-checked RPCs (viewer denied admin RPCs), last-admin protection, no policy recursion.
   - Verify with `VERIFY_REQUIRE_DB=1 bash scripts/verify.sh`.

3. **Permissions, Error Taxonomy & Auth Services**
   - `src/lib/permissions.ts`: role permission matrix mirroring `docs/AUTHENTICATION_AND_SECURITY.md`.
   - `src/lib/errors.ts`: typed error mapper (`validation | auth | permission | database | network | external`) with i18n keys (never leaks SQL/secrets).
   - `src/services/auth.service.ts` & `src/services/organization.service.ts`: Supabase Auth + RPC wrappers.
   - `src/app/AuthProvider.tsx`: session, profile, memberships, active organization context, onboarding detection.

4. **Shared UI Components & Auth/Settings Pages**
   - Reusable components: `DataTable` (`src/components/tables/DataTable.tsx`), `ConfirmDialog`, `EmptyState`, `ErrorState`, `LoadingState`, `PageHeader`, `FormField`.
   - Auth pages: Login, Signup, Password Reset Request, Onboarding ("Create your organization"), Unauthorized ("No access") page.
   - Role-aware `AppLayout` sidebar + route guards + Settings → User Management (list members, change role, disable member via RPCs) & Settings → Organization.

5. **Unit/Component Tests, Docs & Acceptance**
   - Vitest tests: `permissions.test.ts`, `errors.test.ts`, `DataTable.test.tsx`, `AuthGuard.test.tsx`, Login → Onboarding → Dashboard flow test.
   - Update `docs/AUTHENTICATION_AND_SECURITY.md`, `docs/DATABASE_SCHEMA.md`, `docs/TESTING.md`, `docs/API_CONTRACTS.md`, `docs/CHANGELOG.md`.
