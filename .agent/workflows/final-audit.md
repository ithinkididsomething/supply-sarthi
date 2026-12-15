---
description: Whole-system audit after Phase 6. Produces docs/FINAL_REPORT.md.
---
// turbo-all
1. Run `VERIFY_REQUIRE_DB=1 VERIFY_E2E=1 bash scripts/verify.sh`. Must be green.
2. Run `scripts/audit-rls.sql`: every `public` table must have RLS enabled and at least one policy.
3. Confirm the GitHub repo is PUBLIC, every phase has a tag and release, `docs/UPDATES.md` has an entry for every non-log commit, and `git log` contains no secrets (scan history with `git log -p | grep -Ei` for key patterns). Grep for: `service_role` in src, committed `.env`, hardcoded UI strings (JSX text literals outside i18n), `console.log` of sensitive data, `@ts-ignore`, skipped tests.
4. Walk blueprint §16.5 failure scenarios one by one; each must map to an automated test or a documented manual test with evidence. List any gap.
5. Confirm all /docs files from blueprint §21 exist and match reality (spot-check 5 claims against the code).
6. Confirm every blueprint §20 MVP item is implemented; list partial/missing items honestly.
7. Write `docs/FINAL_REPORT.md`: status per MVP item, evidence links, known issues, security posture, manual steps remaining (deployment, credentials, Taha's integration), demo script pointer. Then STOP.
