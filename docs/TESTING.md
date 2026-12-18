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

## Additional Test Suites Added
- **Auth Context & Guards**: `src/app/AuthProvider.test.tsx`, `src/app/RouteGuards.test.tsx`, `supabase/tests/08_auth_context.test.sql` (8 pgTAP assertions).
- **Realtime Multi-Device Sync**: `src/hooks/useOrgRealtimeSync.test.tsx`, `supabase/tests/09_realtime_publication.test.sql` (15 pgTAP assertions).
- **Cross-Device Scan Handoff**: `src/features/capture/handoff/handoff.test.tsx`, `supabase/tests/10_scan_handoffs.test.sql` (10 pgTAP assertions), `e2e/handoff.spec.ts` (two-context Playwright E2E with shared mocked Supabase routes).
- **Location Race Hardening**: `supabase/tests/07_ingest_location_race.test.sql` (5 pgTAP assertions).
- **Edge Functions (Deno)**: `supabase/functions/*/index_test.ts` (13 Deno tests).
