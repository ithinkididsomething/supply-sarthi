# Phase 0 Plan — Foundation

Blueprint: §2, §3, §4, §19, §21
Rules: `AGENTS.md` §3–§4

## Slices (in build order)

1. **Project Init & Tooling**
   - Initialize Vite + React + TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`, `@/*` path alias).
   - Install and pin Tailwind CSS, shadcn/ui, TanStack Query, `react-router-dom`, `i18next`, `react-i18next`, `lucide-react`, `@supabase/supabase-js`.
   - Configure ESLint (`eslint-plugin-react` with `react/jsx-no-literals` on UI code + `eslint-config-prettier`), Prettier, Vitest + `@testing-library/react` + `@testing-library/jest-dom` + `jsdom`.
   - Add npm scripts: `dev`, `build`, `typecheck`, `lint`, `test`, `db:start`, `db:stop`, `db:reset`, `db:types`, `test:db`.
   - Checkpoint after green `verify.sh`.

2. **Folder Structure, Design Tokens & Providers**
   - Create exact `src/` tree from Blueprint §4.4 with `.gitkeep` in empty directories.
   - Define CSS custom properties in `src/styles/tokens.css` & `src/index.css` per `AGENTS.md` §4 (deep navy primary, light slate background, white surface, semantic green/amber/red/grey).
   - Build `StatusBadge` in `src/components/feedback/StatusBadge.tsx` using semantic colors.
   - Build `ErrorBoundary` in `src/components/feedback/ErrorBoundary.tsx` and `src/app/providers.tsx` (TanStack Query with `staleTime` and 4xx vs network retry policy, react-router, i18next with `en` full + `hi` stub).
   - Checkpoint after green `verify.sh`.

3. **Layouts, Navigation & Smoke Tests**
   - Build `AppLayout` (`src/app/layouts/AppLayout.tsx`) with persistent sidebar matching Blueprint §4.1 (Overview, Inventory, Warehouse, Logistics, Alerts, Reports, Settings), responsive mobile drawer/sheet, and top bar (page title, search, notifications, user menu, language switcher, logout).
   - Build `AuthLayout` (`src/app/layouts/AuthLayout.tsx`) and placeholder routes in `src/app/router.tsx` (no hardcoded UI strings; all via i18n keys).
   - Add smoke tests verifying `AppLayout` renders all sidebar sections and switches language key (`en` <-> `hi`), plus `scripts/check-i18n.ts` / lint verification.
   - Checkpoint after green `verify.sh`.

4. **Local Supabase Setup**
   - Run `supabase init`, configure `supabase/config.toml`, empty `supabase/migrations/`, `supabase/seed.sql`, `supabase/tests/`.
   - Create typed Supabase client in `src/lib/supabase/client.ts` and `src/lib/supabase/database.types.ts` (initial placeholder until Phase 1/2 migrations).
   - Create `.env.example` with only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` plus comments for Edge Function secrets.
   - Verify `supabase start` and `npm run db:reset` succeed locally.
   - Checkpoint after green `verify.sh`.

5. **CI & Documentation**
   - Add `.github/workflows/ci.yml` (install, typecheck, lint, test, build, `supabase start` + DB tests).
   - Create all required docs per Blueprint §21 and `phase-0.md`: `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `IMPLEMENTATION_PLAN.md`, `API_CONTRACTS.md`, `INTEGRATION_CONTRACTS.md`, `AUTHENTICATION_AND_SECURITY.md`, `TRACKING_ARCHITECTURE.md`, `TESTING.md`, `CHANGELOG.md`, and update `README.md` with run instructions.
   - Checkpoint after green `verify.sh`.

## Compliance Check (`AGENTS.md` §3–§4)
- No business tables or unauthenticated business logic in Phase 0.
- No service-role key anywhere in frontend/repo; `.env` gitignored.
- All UI text via i18n keys (`react/jsx-no-literals` enforced).
- Design tokens follow deep navy / slate / white / semantic palette.
- All dependencies pinned to exact versions in `package.json` and logged in `docs/DECISIONS.md`.

## Risks & Mitigations
- Windows Git Bash + Supabase/Docker PATH: ensure `scripts/verify.sh` and npm scripts work cleanly under Git Bash and PowerShell.
- Tailwind v4 vs v3 with `shadcn`: verify compatible versions and pin exact versions in `package.json`.
