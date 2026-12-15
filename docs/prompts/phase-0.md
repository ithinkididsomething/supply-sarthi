# PHASE 0 — Foundation
Blueprint: §2, §3, §4, §19, §21. Rules: AGENTS.md. Run via `/next-phase`.

## Objective
A running, verifiable project skeleton with the architecture, tooling and docs in place. No business features yet.

## Deliverables
0. FIRST: create the GitHub repository. Run `bash scripts/repo-init.sh <REPO_NAME from PROGRESS.md> <REPO_VISIBILITY>` (default `supply-sarthi`, `public`). It creates the repo, pushes the initial commit (agent pack + `docs/BLUEPRINT.md`) and records it in `docs/UPDATES.md`. Then `git checkout -b phase-0`. If it exits 2 (not logged in to `gh`) or 3 (repo name taken), STOP per AGENTS.md Hard stops.
   From here on, commit/push ONLY via `scripts/checkpoint.sh` so every update is recorded.
1. Vite + React + TypeScript (`strict`, `noUncheckedIndexedAccess`), path alias `@/`.
2. Tailwind + shadcn/ui initialized (use whatever combination the current shadcn CLI supports; log the versions in DECISIONS.md and pin them).
3. ESLint + Prettier, Vitest + Testing Library + jest-dom.
4. Providers: TanStack Query (sane defaults: staleTime, retry policy distinguishing 4xx from network errors), react-router, i18next (`en` full, `hi` stub), ErrorBoundary.
5. Folder structure exactly per blueprint §4.4 (`.gitkeep` where empty).
6. Design tokens as CSS variables per AGENTS.md §4 (navy/slate/semantic colors, spacing, radius, type scale), `StatusBadge` component using semantic colors.
7. `AppLayout` (sidebar per §4.1, top bar, content area) and `AuthLayout` shells; sidebar labels via i18n keys; responsive (sidebar collapses to a sheet on small screens).
8. Supabase local setup: `supabase init`, `config.toml`, empty `migrations/`, `seed.sql`, `supabase/tests/`, typed client in `src/lib/supabase/`, `.env.example` (only `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`; comment where server-only secrets will live as Edge Function secrets).
9. npm scripts: `dev, build, typecheck, lint, test, db:start, db:stop, db:reset, db:types, test:db`.
10. `.github/workflows/ci.yml` running install, typecheck, lint, test, build, and (with `supabase start`) DB tests.
11. Docs: `docs/ARCHITECTURE.md`, `DATABASE_SCHEMA.md` (empty skeleton), `IMPLEMENTATION_PLAN.md`, `API_CONTRACTS.md`, `INTEGRATION_CONTRACTS.md`, `AUTHENTICATION_AND_SECURITY.md`, `TRACKING_ARCHITECTURE.md`, `TESTING.md`, `CHANGELOG.md`, `DECISIONS.md`. README with run instructions.
12. Extend `.gitignore` as needed (repo-init already created the baseline). Make a checkpoint after every slice of this phase (project init, tooling, providers, layouts, Supabase setup, docs, CI).

## Required tests
- Smoke test: `AppLayout` renders sidebar sections and switches language key.
- Test that a hardcoded-string lint rule or script (`scripts/check-i18n.ts` or an ESLint rule such as `react/jsx-no-literals`) is active and passes.

## Acceptance criteria (prove each, record evidence)
- [ ] `gh repo view --json visibility,url` shows the repo exists and visibility is PUBLIC; `git ls-remote origin` shows `main` and `phase-0`.
- [ ] `docs/UPDATES.md` has one entry per checkpoint with working commit links; no unrecorded commits (`git log --oneline` vs UPDATES IDs, ignoring `docs(log)` commits).
- [ ] `bash scripts/secret-scan.sh` clean; `.env` untracked.
- [ ] `bash scripts/verify.sh` is GREEN.
- [ ] `npm run dev` serves the shell; screenshot or DOM text proves sidebar + top bar render.
- [ ] `supabase start` works locally and `npm run db:reset` succeeds with an empty migration set.
- [ ] No hardcoded UI strings; `hi` locale file exists.
- [ ] All docs listed above exist and are non-empty.

## Pitfalls
Pin dependency versions. Do not add libraries beyond the stack. Do not create business tables yet.
