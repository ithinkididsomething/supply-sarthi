# CV-0 Evidence — Setup and Alignment

**Date:** 2026-12-16  
**Branch:** `cv-phase-0` (local, uncommitted — see `scripts/checkpoint.sh` note below)  
**HEAD commit:** `110f98b502b53ce612124fec331e0b9174a8d9f3` (`docs(log): record update` by `saxenaparth`)

## 1. CV-0 Checklist Results

| # | Item | Result | Evidence |
|---|---|---|---|
| 1 | Re-verify repo facts (`CV_CONTEXT.md` §5, `SKILL.md` §1, `git log -1`, `INTEGRATION_CONTRACTS.md`, Phase 6 migration, `ingest-cv-event`) | **PASS (with drift logged)** | All repo files verified directly; **drift:** `.agent/skills/supply-sarthi-cv/SKILL.md` is missing from the repo; minor contract/UI/function drifts recorded in `docs/CV_CONTEXT.md` §5. |
| 2 | Read `scripts/checkpoint.sh`, `scripts/finish-phase.sh`, `scripts/verify.sh` without editing | **PASS** | Findings recorded in `docs/CV_CONTEXT.md` §5 & §11 (`checkpoint.sh` uses `git add -A` and no Python checks; `finish-phase.sh` hard-codes `phase-$N`; `verify.sh` has no Python checks). |
| 3 | Build `cv_service/` skeleton (`GET /health`, env config, logging, pytest, ruff, pinned `requirements.txt`, `README.md`, proposed `.env.example` snippet) | **PASS** | Files created under `cv_service/`; Python `3.13.17` venv created; all dependencies pinned in `cv_service/requirements.txt`; root `.env.example` left untouched (proposal in `cv_service/README.md` and `docs/plans/cv-0.md`). |
| 4 | Fill `docs/CV_CONTEXT.md` (stack versions, file registry, API section) | **PASS** | Updated sections 2, 3, 4, 5, 6, 7, 9, 10, 11. |
| 5 | Run `bash scripts/secret-scan.sh` and CV checks | **PASS** | Real outputs below. |
| 6 | Write SHARED proposals under Open Questions without applying them | **PASS** | Recorded in `docs/CV_CONTEXT.md` §11 and `docs/plans/cv-0.md`; zero SHARED files modified. |
| 7 | Ask CV-1 blocking Open Questions in one message & set CV-0 `AWAITING_REVIEW` | **PASS** | Status set to `AWAITING_REVIEW` in `docs/CV_CONTEXT.md` §2 & §3. |

## 2. Real Command Outputs

### Ruff Lint & Format (`cv_service/`)
```text
$ .\.venv\Scripts\ruff.exe check .
All checks passed!
ruff check exit=0

$ .\.venv\Scripts\ruff.exe format --check .
7 files already formatted
ruff format exit=0
```

### Pytest (`cv_service/`)
```text
$ .\.venv\Scripts\pytest.exe -v
platform win32 -- Python 3.13.17, pytest-9.2.0, pluggy-1.7.0
rootdir: C:\Users\shkal\ansel\supply-sarthi\cv_service
configfile: pyproject.toml
testpaths: tests
plugins: anyio-4.16.0
collected 6 items

tests\test_health.py ......                                              [100%]

============================== warnings summary ===============================
.venv\Lib\site-packages\fastapi\testclient.py:1
  C:\Users\shkal\ansel\supply-sarthi\cv_service\.venv\Lib\site-packages\fastapi\testclient.py:1: StarletteDeprecationWarning: Using `httpx` with `starlette.testclient` is deprecated; install `httpx2` instead.
    from starlette.testclient import TestClient as TestClient  # noqa

-- Docs: https://docs.pytest.org/en/stable/how-to/capture-warnings.html
======================== 6 passed, 1 warning in 0.31s =========================
pytest exit=0
```

### Live Uvicorn Smoke Test (`GET /health`)
```text
uvicorn app.main:app --host 127.0.0.1 --port 8019
GET http://127.0.0.1:8019/health -> HTTP 200:
{"status":"ok","service":"supply-sarthi-cv-service","version":"0.1.0","environment":"local","confidence_threshold":0.85,"auto_approve":false,"vlm_fallback_enabled":false}
```

### Secret Scan (`scripts/secret-scan.sh` via Git Bash)
```text
$ git add cv_service docs/CV_CONTEXT.md docs/plans/cv-0.md
$ & 'C:\Program Files\Git\bin\bash.exe' scripts/secret-scan.sh
✔ secret scan clean
secret-scan exit=0
$ git reset -q
```
(Staged list verified 13 files; `cv_service/.venv/`, `__pycache__/`, `.pytest_cache/`, `.ruff_cache/` were ignored by `cv_service/.gitignore`.)

### Environment Limitations Observed
- `docker` and `supabase` CLI were not found on `PATH` (nor at the default paths noted in `docs/PROGRESS.md` Phase 0 handoff), so `scripts/verify.sh` DB checks were **not** run in CV-0 (and CV-0 introduces no migrations).
- `scripts/checkpoint.sh` was **not** run because its `git add -A` would commit pre-existing deleted `.agent/workflows/*.md` files and untracked `.gravitas/`, and push directly to the public GitHub remote before CV-D17 / checkpoint workflow approval.
- `.agent/skills/supply-sarthi-cv/SKILL.md` is missing from the repo, so its §1 and §8 checklists could not be verified.
