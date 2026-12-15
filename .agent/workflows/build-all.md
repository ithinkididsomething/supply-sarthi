---
description: Autonomous orchestrator. Runs every remaining phase in order (build, verify, debug, review, commit), then the final audit.
---
// turbo-all
1. Read `AGENTS.md` and `docs/PROGRESS.md`. Note HUMAN_GATES.
2. LOOP: while any phase is TODO or IN_PROGRESS:
   a. Run the `/next-phase` workflow for the next phase.
   b. CONTEXT RESET between phases: discard working assumptions. Re-read `AGENTS.md`, `docs/PROGRESS.md`, the newest handoff note and `docs/DECISIONS.md` from disk. Run `git status` (must be clean), confirm nothing is unpushed (`git log origin/main..HEAD` empty on main) and run `bash scripts/verify.sh` (must be green) before starting the next phase. If not, fix via `/debug-loop` first.
   c. If the phase just finished is in HUMAN_GATES (status AWAITING_REVIEW), BLOCKED, or a Hard stop occurred: STOP and give the report below.
3. When all phases are DONE, run `/final-audit`.
4. Final report: repo URL, phase table, GitHub release links, UPDATES.md ID range, evidence index, all decisions from DECISIONS.md, open debt, anything needing a human (credentials, deployment steps, Taha's integration).
To resume after a stop or crash: re-run `/build-all`. State lives in PROGRESS.md, so it continues where it left off.
