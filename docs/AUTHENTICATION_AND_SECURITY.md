# SUPPLY SARTHI — Authentication & Security

> Reference: `AGENTS.md` §3, `docs/BLUEPRINT.md` §7, §15

## Role Permission Matrix
Mirrored in `src/lib/permissions.ts` (for UI gating only; Postgres RLS and RPCs are the sole authority).

| Permission | admin | warehouse_manager | inventory_staff | logistics_staff | viewer |
|---|---|---|---|---|---|
| `dashboard:read` | Yes | Yes | Yes | Yes | Yes |
| `inventory:read` | Yes | Yes | Yes | Yes | Yes |
| `inventory:write` | Yes | Yes | Yes | No | No |
| `warehouse:read` | Yes | Yes | Yes | Yes | Yes |
| `warehouse:write` | Yes | Yes | No | No | No |
| `logistics:read` | Yes | Yes | No | Yes | Yes |
| `logistics:write` | Yes | Yes | No | Yes | No |
| `alerts:read` | Yes | Yes | Yes | Yes | Yes |
| `reports:read` | Yes | Yes | No | No | Yes |
| `settings:org:write` | Yes | No | No | No | No |
| `settings:users:read` | Yes | Yes | No | No | No |
| `settings:users:write` | Yes | No | No | No | No |
| `audit:read` | Yes | Yes | No | No | No |

## RLS Design & Helper Functions (`20261216000001_phase1_auth_rls.sql`)
- Every `public` table (`organizations`, `profiles`, `memberships`, `audit_logs`) has RLS enabled and verified by `scripts/audit-rls.sql`.
- `anon` has zero `SELECT`/`INSERT`/`UPDATE`/`DELETE` privileges on `public` tables and zero `EXECUTE` on RPCs.
- Non-recursive `SECURITY DEFINER`, `STABLE`, `set search_path = ''` helpers:
  - `public.current_profile_id()`
  - `public.is_org_member(p_org_id uuid)`
  - `public.has_org_role(p_org_id uuid, p_roles app_role[])`
  - `public.shares_org_with_profile(p_target_profile_id uuid)`
- Direct client writes to `organizations`, `memberships`, and `audit_logs` are revoked; all mutations run through `SECURITY DEFINER` RPCs (`create_organization`, `update_organization`, `set_member_role`, `set_member_status`, `log_audit`) that re-check caller org and role and enforce last-admin protection.
