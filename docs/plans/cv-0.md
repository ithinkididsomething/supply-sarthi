# CV-0 Plan — Setup and Alignment

## Policy Record (Gravitas)
```json
{
  "planning": "compact",
  "context_depth": "dependency",
  "verification_depth": "impact",
  "delegation": "none",
  "reason_codes": ["multiple-files", "new-service-skeleton", "shared-proposals-only"]
}
```

## Goal
Align the CV service work with the existing SUPPLY SARTHI repo without modifying any SHARED files, verify all repo facts/scripts for drift, build the minimal `cv_service/` FastAPI skeleton, record SHARED proposals and CV-1 blockers as Open Questions, run CV checks + secret scan, and stop at `AWAITING_REVIEW`.

## Slices
1. **Recon & Drift Check (read-only):** Re-verify `git log -1`, `docs/INTEGRATION_CONTRACTS.md`, `20261216000002_phase2_inventory.sql`, `20261216000006_phase6_integrations.sql`, `ingest-cv-event`, `ingest-expiry-status`, `DetectionsPage.tsx`, `integrations.service.ts`, mock clients, `docs/PROGRESS.md`, `docs/DECISIONS.md`, `docs/UPDATES.md`, and `.agent/skills/supply-sarthi-cv/SKILL.md`.
2. **Script Compatibility Check (read-only):** Inspect `scripts/checkpoint.sh`, `scripts/finish-phase.sh`, `scripts/verify.sh`, `scripts/log-update.sh`, `scripts/secret-scan.sh`, and `.github/workflows/ci.yml`.
3. **Service Skeleton (`cv_service/**`, CV-owned):**
   - `cv_service/.gitignore`
   - `cv_service/pyproject.toml`
   - `cv_service/requirements.txt` (exact pinned versions from local Python 3.13 venv)
   - `cv_service/.env.example` (public/non-secret placeholders only)
   - `cv_service/app/__init__.py`, `config.py`, `logging_config.py`, `main.py` (`GET /health`)
   - `cv_service/tests/__init__.py`, `test_health.py`
   - `cv_service/README.md`
4. **Verify:** Run `ruff check .`, `pytest`, and `bash scripts/secret-scan.sh` (staged CV-owned files only, without committing). Confirm zero edits to SHARED paths.
5. **Document & Hand off:** Update `docs/CV_CONTEXT.md`, write `docs/evidence/cv-0.md` and `docs/evidence/cv-0-review.md`, set CV-0 to `AWAITING_REVIEW`, and stop.

## SHARED Changes (PROPOSED ONLY — NOT APPLIED)
| Path | Proposed Change | Status |
|---|---|---|
| `AGENTS.md` | Apply §9 addendum documenting `cv_service/` (Python/FastAPI) under Taha's ownership | PROPOSED (awaiting Taha + Parth approval) |
| `.env.example` | Add public/non-secret CV variables (`VITE_CV_SERVICE_URL=http://127.0.0.1:8000`, `CV_CONFIDENCE_THRESHOLD=0.85`, `CV_VLM_FALLBACK_ENABLED=false`) | PROPOSED |
| `scripts/verify.sh` | Add optional/required `cv_service/` `ruff check .` + `pytest` stages and extend secret/service-role grep to cover `cv_service/` | PROPOSED |
| `.github/workflows/ci.yml` | Add a Python 3.13 job running `ruff check .` and `pytest` in `cv_service/` | PROPOSED |
| `scripts/checkpoint.sh` | Support optional scoped file list (or avoid `git add -A` sweeping unrelated workspace changes) and clarify `cv-N` phase IDs | PROPOSED |
| `scripts/finish-phase.sh` | Support `cv-N` → branch `cv-phase-N` / tag `cv-phase-N-done` (currently hard-coded to `phase-$N` / `phase-$N-done`) | PROPOSED |

## Risks & Mitigations
- **Missing `.agent/skills/supply-sarthi-cv/SKILL.md`:** Cannot verify SKILL.md §1 or §8 acceptance checklist directly; explicitly logged as drift/blocker in `CV_CONTEXT.md` and evidence.
- **Pre-existing dirty workspace on `main`:** `.agent/workflows/{build-all,debug-loop,final-audit,next-phase}.md` are deleted and `.gravitas/` is untracked. Do NOT run `scripts/checkpoint.sh` (its `git add -A` would commit and push those unrelated files to the public repo). Keep CV-0 on local branch `cv-phase-0` without raw `git commit`/`git push`.
- **Python 3.15 vs 3.13:** Host default is Python 3.15.2, while 3.13.17 is also installed; use Python 3.13 for `cv_service/.venv` for better wheel compatibility with future CV/ML libraries.
- **Docker / Supabase CLI absent on this host's PATH:** Cannot run `verify.sh` DB checks locally right now (documented honestly in evidence).
