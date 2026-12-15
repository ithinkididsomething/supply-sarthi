# Phase 0 Hostile Code Review

Reviewed `git diff main...HEAD` against `AGENTS.md` §3–§4, `docs/BLUEPRINT.md` §2/§3/§4/§19/§21, and `docs/prompts/phase-0.md`.

## Findings
1. **No hardcoded UI strings**: `eslint.config.js` enforces `'react/jsx-no-literals': 'error'` on `src/**/*.{ts,tsx}` (relaxed only in `*.test.*`). Verified `en.json` and `hi.json` have matching top-level sections.
2. **No leaked secrets**: `scripts/secret-scan.sh` clean. `.env.example` contains only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` with a comment directing server-only secrets to Edge Function secrets.
3. **Strict TypeScript & pinned dependencies**: `tsconfig.app.json` has `strict: true` and `noUncheckedIndexedAccess: true`. All dependencies in `package.json` are pinned to exact versions.
4. **Blueprint §4.4 folder layout**: All required directories under `src/` exist with `.gitkeep` in empty placeholders.
5. **Supabase config format**: Supabase CLI 3.6.0 generated `supabase/config.jsonc` (current CLI default). Logged in `docs/DECISIONS.md`; local `supabase start` and `npm run db:reset` work cleanly.
6. **No business tables or premature logic**: `supabase/migrations/` contains only `.gitkeep`.

## Verdict
PASS — no blocking findings.
