# PHASE 1 — Authentication, RLS & Application Shell
Blueprint: §6.2 (A–D, O), §10, §4.1, §4.3, §15. Run via `/next-phase`. Requires VERIFY_REQUIRE_DB=1 from here on.

## Objective
Users can sign up, log in, create/join an organization and see only what their role and organization permit. Security is enforced in the database.

## Database (migrations + pgTAP)
- Tables: `organizations`, `profiles` (linked to `auth.users`, auto-created by trigger), `memberships` (role enum: admin | warehouse_manager | inventory_staff | logistics_staff | viewer; status enum: active | invited | disabled; unique (organization_id, user_id)), `audit_logs`.
- Helpers (`SECURITY DEFINER`, `STABLE`, `set search_path = ''`): `current_profile_id()`, `is_org_member(org)`, `has_org_role(org, roles[])`. Policies must not recurse through memberships.
- RPCs: `create_organization(name)` (atomic: org + admin membership + audit), `set_member_role(org, user, role)` and `set_member_status(org, user, status)` (admin only; cannot remove the last admin), `log_audit(...)`.
- RLS on every table. Users read only their own profile and members of orgs they belong to. Writes only through RPCs where integrity matters.
- Permission matrix documented in `docs/AUTHENTICATION_AND_SECURITY.md` and mirrored in `src/lib/permissions.ts` (UI gating only, never authority).
- Seed (local only): 2 organizations, one user per role in org A, one admin in org B. Document credentials in `docs/TESTING.md`.

## Frontend
- Login, signup, logout, password reset request; `AuthProvider`; protected routes; onboarding flow ("create your organization" when the user has no membership); org context.
- Role-aware sidebar and routes (unauthorized route → clear "no access" page).
- Top bar: page title, global search (UI stub), notifications (UI stub), profile menu.
- Settings → User Management: list members, change role, disable member (admin only via RPCs). Settings → Organization.
- Generic reusable `DataTable` (columns, server-side sort/filter/pagination props, row actions, loading/empty/error states, search) + `ConfirmDialog`, `EmptyState`, `ErrorState`, `LoadingState`, `PageHeader`, `FormField` helpers.
- Typed error mapping layer (validation/auth/permission/database/network/external) with i18n messages.

## Required tests
- pgTAP: user A cannot select/insert/update anything in org B on every table; each role's allowed/denied RPC calls; profile trigger; last-admin protection; no policy recursion; anon role has no access.
- Vitest: permissions mapping, route guard, error mapper, DataTable states.

## Acceptance criteria
- [ ] `VERIFY_REQUIRE_DB=1 bash scripts/verify.sh` GREEN including pgTAP.
- [ ] Script `scripts/audit-rls.sql` exists: lists every `public` table without RLS or without policies as `MISSING_RLS <table>`; verify.sh runs it; output is empty of MISSING_RLS.
- [ ] Demonstrate with real queries that a viewer-role JWT cannot call admin RPCs and org B data is invisible to org A users.
- [ ] Login → onboarding → dashboard placeholder works end to end (component or Playwright test).
- [ ] `docs/AUTHENTICATION_AND_SECURITY.md` has the matrix, RLS design and helper functions.

## Pitfalls
RLS recursion on memberships; `auth.uid()` returning null for anon; forgetting `search_path` on definer functions; granting `EXECUTE` on RPCs to `anon`.
