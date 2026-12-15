---
description: Systematic fix loop for a failing verify/test/build. Never weakens tests. Escalates after repeated failure.
---
// turbo-all
1. Run `bash scripts/verify.sh`. Read `docs/.verify.log` for the FIRST failing stage only.
2. Write to `docs/debug-log.md`: failing stage, exact error, 1–3 line root-cause hypothesis (not a symptom), attempt number, error signature.
3. Reproduce with the narrowest command (single test / single SQL file). If you cannot reproduce, say so in the log and gather more evidence before editing.
4. Make the smallest fix that addresses the root cause. If the bug is a logic/DB bug, first add or extend a test that fails for the right reason, then fix.
5. Re-run the narrow command, then `bash scripts/verify.sh` in full (fixes cause regressions).
6. If green: log "resolved: <cause → fix>" in `docs/debug-log.md`, record the fix with `bash scripts/checkpoint.sh <phase> "fix(<scope>)" "<message>" "<cause → fix>"` (pushed + recorded in docs/UPDATES.md), and return to the calling workflow.
7. If still failing: attempt counter +1. SAME error signature 3 times → change approach: re-read the blueprint section and library docs/versions, check for a wrong assumption, consider reverting the last change. 
8. At MAX_FIX_ATTEMPTS (PROGRESS.md) for one failure → write `docs/BLOCKERS.md` (what you tried, evidence, hypotheses, what a human must decide), set the phase BLOCKED, STOP.
Forbidden while debugging: deleting/skipping/loosening tests, disabling RLS, `@ts-ignore`, mocking the DB, `--no-verify`.
