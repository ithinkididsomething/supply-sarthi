# SUPPLY SARTHI — Testing Strategy

> Reference: `docs/BLUEPRINT.md` §16, `AGENTS.md` §5–§6

## Test Layers
1. **Unit & Component Tests**: Vitest + Testing Library + `jsdom` (`npm run test`).
2. **Database & RLS Tests**: pgTAP against local Docker Supabase (`npm run test:db`). Never mock the database for DB behavior checks.
3. **Edge Function Tests**: Deno tests (`supabase/functions/`).
4. **End-to-End Tests**: Playwright (`VERIFY_E2E=1 bash scripts/verify.sh`).
5. **Quality Gate**: `bash scripts/verify.sh` runs typecheck, lint, unit tests, build, DB reset/tests/RLS audit, and secret hygiene checks.
