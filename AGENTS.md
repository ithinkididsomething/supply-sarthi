# SUPPLY SARTHI — Agent Operating Rules
Read this file at the START of every session and after every phase. It overrides conversational drift.

## 1. Source of truth
- `docs/BLUEPRINT.md` is the product/architecture spec. Phase prompts in `docs/prompts/` say what to build now.
- `docs/PROGRESS.md` is the state machine (which phase is done, gates, handoff notes). Never rely on chat memory; rely on files.
- `docs/DECISIONS.md` logs every judgment call (date, phase, decision, reason). Append-only.

## 2. Fixed stack (do not substitute or add major dependencies without logging a decision)
React + TypeScript (strict) + Vite + Tailwind + shadcn/ui · TanStack Query · react-router · i18next ·
Supabase (Postgres, Auth, Realtime, Storage, Edge Functions, RLS) · Leaflet/react-leaflet · Recharts ·
Vitest + Testing Library · pgTAP (`supabase test db`) · Playwright (E2E) · Deno tests for Edge Functions.
Architecture: modular monolith, feature-based `src/` layout from blueprint §4.4.
Use the LOCAL Supabase stack (Docker) OR a dedicated free-tier dev/test Supabase project (never a production project or real customer data). Keep CV model compute on the local PC CPU/GPU. Never commit `.env` or secret keys.

## 3. Non-negotiable engineering rules
1. Frontend is never the authority for stock quantities, permissions or shipment transitions. Enforce in Postgres (constraints, RLS, transactional functions) or Edge Functions.
2. Every stock-changing operation = ONE transaction + a `stock_movements` row. Clients cannot write `stock_balances` or `stock_movements` directly (revoke privileges). Posted movements are immutable (trigger blocks UPDATE/DELETE); fixes are reversal/adjustment movements.
3. Quantities never negative (CHECK). `reserved <= on_hand`. Concurrent operations on the same stock must be safe (deterministic lock order, `FOR UPDATE`). Idempotency via unique `operation_id`.
4. RLS enabled on EVERY table in `public`, scoped by organization membership. Policy helpers are `SECURITY DEFINER` with `set search_path = ''` to avoid recursion. Every SECURITY DEFINER function re-checks the caller's org and role explicitly.
5. Service-role key never in frontend code, repo, or logs. `.env` never committed; `.env.example` always current.
6. Shipment transitions are table-driven and validated server-side: Draft→Ready→Assigned→Dispatched→In Transit→(Delivery Failed→In Transit)→Delivered; cancel only from eligible states.
7. CV events never touch stock directly: validate → dedupe by `event_id` → pending → human approval → posted movement.
8. Simulated GPS is ALWAYS labeled simulated (`source='simulated'` + visible UI badge). Never present as real tracking.
9. Tracking: current location and history are separate tables. Reject duplicate and out-of-order events from overwriting current location. Freshness states: Live / Delayed / Stale / Offline. ETA labelled "estimate".
10. Realtime subscriptions are scoped (org/warehouse/shipment). On events, invalidate/update only affected query keys.
11. All UI text via i18n keys. No hardcoded user-facing strings. Dates/numbers via locale formatters.
12. One generic `DataTable` serves products, vehicles, shipments, movements. All lists server-side paginated. Dashboard/report numbers come from SQL views/RPC, never from downloading tables.
13. Schema changes ONLY via versioned migrations in `supabase/migrations/`. Never hand-edit the schema. Every migration includes RLS policies, constraints and indexes it needs.
14. Error taxonomy (blueprint §15.4): validation / auth / permission / database / network / external. User-facing messages never leak secrets or SQL details.

15. The GitHub repo is PUBLIC. Never commit secrets, real credentials, personal data, production URLs/keys or real customer data. Seed/demo data is fake. `scripts/secret-scan.sh` runs on every checkpoint; a value may be allowed only with a `secretscan:allow` marker plus a comment proving it is fake/local-only.

## 4. Design direction
Modern enterprise dashboard. Deep navy primary, light slate background, white surfaces. Semantic colors: green=healthy/active, amber=pending/attention, red=critical/failed, grey=inactive. Compact tables, clear hierarchy, minimal animation, desktop-first and fully responsive. Customize shadcn defaults to this system. Every screen has loading, error and empty states.

## 5. Autonomous loop protocol
Phase cycle: PLAN → BUILD (in slices) → VERIFY → DEBUG (loop) → ACCEPT → REVIEW → DOCUMENT → COMMIT → HANDOFF.
- VERIFY = `bash scripts/verify.sh`. Exit 0 required to proceed. Exit 2 = environment problem (see Hard stops).
- Run verify after every slice (migration set, function set, page set), not just at the end.
- Self-approve your own plan ONLY if it satisfies sections 3–4; write it to `docs/plans/phase-N.md` first.
- Do not ask the user questions during a run unless a Hard stop applies. For ambiguity: choose the most conservative/secure option, log it in `docs/DECISIONS.md`, continue.
- Definition of Done for a phase: all acceptance criteria in the phase prompt proven with evidence in `docs/evidence/phase-N.md` (command + real output summary), verify green, docs updated, committed, PROGRESS updated.

## 6. Anti-cheating rules (violations invalidate the phase)
- Never delete, skip (`.skip`, `xit`), loosen or comment out a test to make it pass. Fix the code. A test may be changed only if it is provably wrong; log why in DECISIONS.md.
- Never silence the compiler/linter (`@ts-ignore`, `any`, `eslint-disable`) except with a one-line justification comment, and never in security- or stock-related code.
- Never mock the database in tests that claim to verify DB behavior. DB behavior is verified with pgTAP/real local Postgres.
- Never use `--no-verify`, never disable RLS "temporarily", never grant broad privileges to make something work.
- Never claim something works without running it. Evidence files contain real command output.

## 7. Hard stops (write `docs/BLOCKERS.md`, set phase BLOCKED, STOP and report)
- The same failure persists after MAX_FIX_ATTEMPTS (see PROGRESS.md) distinct fix attempts.
- `verify.sh` exits 2 (Docker/Supabase CLI/Node unavailable) — do not fake or skip DB verification.
- A real credential, paid account, or external service is required.
- A required change would contradict the blueprint or a non-negotiable rule.
- A destructive action outside the repo/local DB would be needed.
- `repo-init.sh` or a push fails for authentication/permission reasons (a human must run `gh auth login`), a push cannot be done without force, or the secret scan flags something you cannot resolve.
- The phase is in `HUMAN_GATES`: finish it, set status AWAITING_REVIEW, summarize, STOP.

## 8. Git, GitHub & the update record
- Repo: created in Phase 0 by `bash scripts/repo-init.sh <name> public` (needs a human's one-time `gh auth login`). The repo is PUBLIC.
- Branch `phase-N` per phase. Never commit directly to `main` except via `finish-phase.sh` and a final `docs(progress)` checkpoint.
- EVERY update goes through `bash scripts/checkpoint.sh <phase> "<type(scope)>" "<message>" "<summary>"`. It secret-scans, runs verify (skipped only for docs-only changes), commits, pushes (never force), then appends an entry to `docs/UPDATES.md` (ID, UTC time, phase, summary, commit link, verification, files) and pushes that record as well. Do NOT run raw `git commit` / `git push`.
- Checkpoint after every green slice, every fix from `/debug-loop`, and every docs update. Small, conventional commits (`feat(inventory): …`, `fix(db): …`, `test: …`, `docs: …`).
- Phase completion: `bash scripts/finish-phase.sh N "Name"` (clean tree + green verify → merge to main, push, tag `phase-N-done`, GitHub Release whose notes are that phase's update entries). Then update PROGRESS.md and checkpoint it on `main`; start the next phase from `main` on branch `phase-(N+1)`.
- `docs/UPDATES.md` is append-only and automatic (every checkpoint). `docs/CHANGELOG.md` is the curated per-phase summary. Never edit or delete past UPDATES entries.
- Handoff note (append to PROGRESS.md): what exists, deviations, known debt, pitfalls for the next phase, exact commands to run the app.
- Shell is bash (Git Bash or WSL on Windows). Never force-push, rewrite history, or change the remote.

## 9. Out of scope (amended)
The CV model and expiry-calculation logic belong to Taha and live in `cv_service/`
(Python/FastAPI, separate from the web app). They are governed by
`docs/CV_CONTEXT.md` (and `.agent/skills/supply-sarthi-cv/SKILL.md` if present).
The web-app side remains integration endpoints, contracts, mock clients and UI that
consume CV outputs. Rule 3.7 is unchanged: CV events never touch stock directly.
Section 2 (fixed stack) applies to the web app; `cv_service/` dependencies are pinned
and logged in `docs/CV_CONTEXT.md`.
