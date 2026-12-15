# SUPPLY SARTHI — Antigravity Agent Pack

Autonomous build loop: **plan → build → verify → debug → accept → review → document → push → record → next phase.**
Includes the blueprint (`docs/BLUEPRINT.md`), the rules (`AGENTS.md`), one prompt per phase (`docs/prompts/`), loop workflows (`.agent/workflows/`) and helper scripts (`scripts/`).

## Setup (one time)
1. Unzip into an empty project folder (keep the hidden `.agent/` folder).
2. Install: Node 20+, Docker Desktop (running), Supabase CLI, Git, **GitHub CLI (`gh`)**. On Windows use **Git Bash or WSL** as the agent's shell (the scripts are bash).
3. **Log in to GitHub once, yourself:** `gh auth login` (HTTPS, grant the `repo` scope). The agent never sees your password; it uses your logged-in `gh`.
4. Optional: edit `docs/PROGRESS.md` → `REPO_NAME` (default `supply-sarthi`), `REPO_VISIBILITY` (default `public`), `HUMAN_GATES`.
5. Antigravity settings: allow terminal auto-run (Auto/Turbo) with a DENY list: `rm -rf /`, `rm -rf ~`, `supabase db push`, `supabase link`, `git push --force`, `git push -f`, `gh repo delete`. Put NO production keys in the environment.
6. Open the Agent Manager, create an agent on the folder, send: `/build-all`

The agent's first act (Phase 0, step 0) is `scripts/repo-init.sh`: it creates a **new public GitHub repo**, pushes the pack + blueprint, and records it. Folder names / `// turbo-all` behaviour can change between Antigravity releases; if `/build-all` doesn't appear, check the app's current Workflows docs.

## The update record (every update is logged)
All commits go through `scripts/checkpoint.sh`, which: secret-scans → runs `verify.sh` → commits → pushes (never force) → appends an entry to **`docs/UPDATES.md`** → pushes that entry. Each entry has an ID (U-0001…), UTC time, phase, type, summary, commit link, verification result and files changed. It runs after every green slice, every bug fix and every docs update. Each phase ends with `scripts/finish-phase.sh`: merge to `main`, tag `phase-N-done`, and a **GitHub Release** whose notes are that phase's entries. `docs/CHANGELOG.md` is the curated per-phase summary.

## Commands
- `/build-all` run every remaining phase, stop at human gates or blockers
- `/next-phase` run one phase (safer the first time)
- `/debug-loop` fix a red `verify.sh` (max 5 attempts, then `docs/BLOCKERS.md`)
- `/final-audit` whole-system audit → `docs/FINAL_REPORT.md`
- Resume after any stop, crash or quota limit: run `/build-all` again (state lives in `docs/PROGRESS.md`).
- Gates: the agent stops after Phases 2 and 3 (stock + dispatch integrity). Review `docs/evidence/`, then change that phase's status from AWAITING_REVIEW to DONE and re-run `/build-all`. `HUMAN_GATES: []` = fully autonomous.
- BLOCKED: read `docs/BLOCKERS.md`, decide/fix, set the phase back to IN_PROGRESS, re-run.

## Public-repo safety
The repo is public, so `scripts/secret-scan.sh` blocks any checkpoint containing key/token/password patterns (it fails closed). Use only local Supabase and fake seed data. `.env` is git-ignored; only `.env.example` is committed. Before the first push, skim `docs/BLUEPRINT.md` and remove anything you don't want public (it names teammate Taha), or set `REPO_VISIBILITY: private`.

## Limits
- The loop proves what the tests prove. Review plans, the Phase 2/3 SQL functions and the RLS policies yourself.
- It cannot create your hosted Supabase project, deploy, or provide real GPS hardware; Taha's CV/expiry systems are stood in for by mock clients and a versioned contract.
- Long runs can hit quotas/context limits, so each phase starts with a context reset from files.

---

## Running the App Locally (Development)

### Prerequisites
- Node.js 20+
- Docker Desktop (running)
- Supabase CLI

### Commands
```bash
# 1. Install dependencies
npm install

# 2. Start local Supabase (Postgres, Auth, Realtime, Storage)
npm run db:start

# 3. Copy .env.example to .env and paste the local anon key printed by `supabase status`
cp .env.example .env

# 4. Run frontend dev server
npm run dev

# 5. Run full quality gate (typecheck, lint, unit tests, build, DB reset/tests, secret scan)
bash scripts/verify.sh
```
