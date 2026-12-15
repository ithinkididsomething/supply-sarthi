# PROGRESS — machine-read state. Keep this format exactly.

## Config
- HUMAN_GATES: [2, 3]        # agent must stop for human review after these phases
- MAX_FIX_ATTEMPTS: 5        # per distinct failure before BLOCKED
- DB_MODE: local-supabase-docker
- REPO_NAME: supply-sarthi
- REPO_VISIBILITY: public
- VERIFY_REQUIRE_DB_FROM_PHASE: 1

## Phases
| Phase | Name                              | Status | Completed |
|-------|-----------------------------------|--------|-----------|
| 0     | Foundation                        | DONE   | 2026-12-16 |
| 1     | Auth, RLS & App Shell             | IN_PROGRESS |           |
| 2     | Database & Inventory              | TODO   |           |
| 3     | Logistics & Dispatch              | TODO   |           |
| 4     | Maps & Live Tracking              | TODO   |           |
| 5     | Dashboard, Reports & Localization | TODO   |           |
| 6     | Integration & Hardening           | TODO   |           |

Status values: TODO | IN_PROGRESS | DONE | BLOCKED | AWAITING_REVIEW
(A human sets AWAITING_REVIEW → DONE to release a gate.)

## Handoff notes (append newest at bottom)

### Phase 0 — Foundation (2026-12-16)
- **Exists**: Public GitHub repo `ithinkididsomething/supply-sarthi` (`main` + `phase-0-done` release), Vite + React 19 + TS 5.9 (`strict`, `noUncheckedIndexedAccess`), Tailwind v4 + CSS design tokens, TanStack Query, React Router, i18next (`en`/`hi`), `AppLayout` (Blueprint §4.1 sidebar + responsive mobile drawer + top bar) & `AuthLayout`, `StatusBadge`, `ErrorBoundary`, ESLint (`react/jsx-no-literals`) + Prettier, Vitest + Testing Library (4/4 passing), local Supabase (`supabase/config.jsonc`, empty `migrations/`, `seed.sql`, `tests/`), `.github/workflows/ci.yml`, and all Blueprint §21 docs.
- **Deviations**: Pinned TS 5.9.3 and ESLint 9.39.5 (for `typescript-eslint` and `eslint-plugin-react` peer compatibility); Supabase CLI 3.6.0 uses `supabase/config.jsonc`.
- **Known debt**: None.
- **Pitfalls for Phase 1**: Always put `C:\Program Files\Docker\Docker\resources\bin` and `%LOCALAPPDATA%\Programs\supabase` on `PATH` when running `verify.sh` or `supabase` commands in subshells. Never put `service_role` in frontend code.
- **Run commands**: `npm run db:start` -> copy `.env.example` to `.env` with local anon key -> `npm run dev`. Verify: `bash scripts/verify.sh`.
