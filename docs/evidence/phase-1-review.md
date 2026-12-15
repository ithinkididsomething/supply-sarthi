# Phase 1 Hostile Code Review

Reviewed Phase 1 implementation against `AGENTS.md` §3–§4 and `docs/prompts/phase-1.md`.

## Checklist
1. **RLS on every `public` table**: `organizations`, `profiles`, `memberships`, `audit_logs` all have RLS enabled and explicit policies; `scripts/audit-rls.sql` returns zero `MISSING_RLS`.
2. **No RLS recursion**: `current_profile_id()`, `is_org_member()`, `has_org_role()`, `shares_org_with_profile()` are `SECURITY DEFINER`, `STABLE`, `set search_path = ''`, querying `memberships`/`profiles` directly without policy recursion.
3. **Zero `anon` access**: `SELECT`/`INSERT`/`UPDATE`/`DELETE` on all 4 tables and `EXECUTE` on all helper/RPC functions are revoked from `PUBLIC` and `anon`.
4. **Last-admin protection**: `set_member_role` and `set_member_status` lock the target membership `FOR UPDATE` and reject demoting or disabling the last active admin (`ERRCODE = '22023'`).
5. **Error taxonomy**: `src/lib/errors.ts` maps errors into `validation | auth | permission | database | network | external` via i18n keys without exposing SQL internals or secrets.
6. **UI & i18n**: All strings via `en.json` / `hi.json`; `DataTable`, `ConfirmDialog`, `StateViews`, `PageHeader`, `FormField`, and role-aware `AppLayout` implemented cleanly.

## Verdict
PASS — no blocking findings.
