# SUPPLY SARTHI — Testing Strategy & Local Credentials

> Reference: `docs/BLUEPRINT.md` §16, `AGENTS.md` §5–§6

## Test Layers
1. **Unit & Component Tests**: Vitest + Testing Library + `jsdom` (`npm run test`).
2. **Database & RLS Tests**: pgTAP against local Docker Supabase (`npm run test:db`).
3. **RLS Audit**: `scripts/audit-rls.sql` verifies every `public` table has RLS enabled and >=1 policy.
4. **Quality Gate**: `VERIFY_REQUIRE_DB=1 bash scripts/verify.sh`.

## Local Seed Credentials (`supabase/seed.sql` — local Docker only)
Password for all local demo accounts: `DemoPass123!`

| Email | Organization | Role |
|---|---|---|
| `admin@alpha.local` | Supply Sarthi Alpha (`org-alpha`) | `admin` |
| `manager@alpha.local` | Supply Sarthi Alpha (`org-alpha`) | `warehouse_manager` |
| `inventory@alpha.local` | Supply Sarthi Alpha (`org-alpha`) | `inventory_staff` |
| `logistics@alpha.local` | Supply Sarthi Alpha (`org-alpha`) | `logistics_staff` |
| `viewer@alpha.local` | Supply Sarthi Alpha (`org-alpha`) | `viewer` |
| `admin@beta.local` | Supply Sarthi Beta (`org-beta`) | `admin` |
