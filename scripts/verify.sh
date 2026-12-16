#!/usr/bin/env bash
# Quality gate. Exit 0 = green. Exit 1 = failures. Exit 2 = environment problem (cannot verify).
# Env: VERIFY_REQUIRE_DB=1 (fail with exit 2 if DB checks cannot run), VERIFY_E2E=1 (run Playwright)
set -uo pipefail
cd "$(dirname "$0")/.."
mkdir -p docs
LOG="docs/.verify.log"; : > "$LOG"
FAILED=(); SKIPPED=()

has_script() { [ -f package.json ] && node -e "process.exit((require('./package.json').scripts||{})['$1']?0:1)" 2>/dev/null; }
stage() {
  local name="$1"; shift
  echo "▶ $name"; echo "=== $name ===" >> "$LOG"
  if "$@" >> "$LOG" 2>&1; then echo "  ✔ $name"
  else echo "  ✘ $name"; FAILED+=("$name"); tail -n 30 "$LOG" | sed 's/^/    | /'; fi
}

if [ ! -f package.json ]; then echo "No package.json yet — nothing to verify."; exit 0; fi

[ -d node_modules ] || stage install npm install

if has_script typecheck; then stage typecheck npm run typecheck --silent
elif [ -f tsconfig.json ]; then stage typecheck npx tsc --noEmit; else SKIPPED+=("typecheck"); fi

if has_script lint;  then stage lint npm run lint --silent;  else SKIPPED+=("lint"); fi
if has_script test;  then CI=true stage unit-tests npm run test --silent; else SKIPPED+=("unit-tests"); fi
if has_script build; then stage build npm run build --silent; else SKIPPED+=("build"); fi

# Database checks
if ls supabase/migrations/*.sql >/dev/null 2>&1; then
  if command -v supabase >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
    stage db-reset supabase db reset
    if [ -d supabase/tests ]; then stage db-tests supabase test db; else SKIPPED+=("db-tests(no supabase/tests yet)"); fi
    if [ -f scripts/audit-rls.sql ]; then
      stage rls-audit bash -c 'out=$(supabase db query -f scripts/audit-rls.sql 2>&1 || psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -At -f scripts/audit-rls.sql 2>&1); echo "$out"; ! echo "$out" | grep -q "MISSING_RLS"'
    fi
  else
    if [ "${VERIFY_REQUIRE_DB:-0}" = "1" ]; then
      echo "✘ ENVIRONMENT: Docker and/or Supabase CLI unavailable, but DB verification is required."; exit 2
    fi
    SKIPPED+=("db (docker/supabase CLI unavailable)")
  fi
fi

# Security hygiene
stage no-service-role-in-frontend bash -c '! grep -rIniE "service_role|SERVICE_ROLE" src 2>/dev/null'
stage no-committed-env bash -c '! git ls-files 2>/dev/null | grep -E "(^|/)\.env($|\.)" | grep -v "\.env\.example$"'

# CV service (Python/FastAPI) checks
if [ -f cv_service/pyproject.toml ]; then
  CV_RUFF=""; CV_PYTEST=""
  for cand in cv_service/.venv/Scripts/ruff.exe cv_service/.venv/bin/ruff; do
    [ -x "$cand" ] && CV_RUFF="$cand" && break
  done
  [ -z "$CV_RUFF" ] && command -v ruff >/dev/null 2>&1 && CV_RUFF="ruff"

  for cand in cv_service/.venv/Scripts/pytest.exe cv_service/.venv/bin/pytest; do
    [ -x "$cand" ] && CV_PYTEST="$cand" && break
  done
  [ -z "$CV_PYTEST" ] && command -v pytest >/dev/null 2>&1 && CV_PYTEST="pytest"

  if [ -n "$CV_RUFF" ] && [ -n "$CV_PYTEST" ]; then
    abs_cmd() {
      if [ -f "$1" ]; then
        printf '%s/%s' "$(cd "$(dirname "$1")" && pwd)" "$(basename "$1")"
      else
        command -v "$1"
      fi
    }
    CV_RUFF_ABS="$(abs_cmd "$CV_RUFF")"
    CV_PYTEST_ABS="$(abs_cmd "$CV_PYTEST")"
    stage cv-ruff-lint bash -c "cd cv_service && \"$CV_RUFF_ABS\" check ."
    stage cv-ruff-format bash -c "cd cv_service && \"$CV_RUFF_ABS\" format --check ."
    stage cv-pytest bash -c "cd cv_service && \"$CV_PYTEST_ABS\" -v"
  else
    if [ "${VERIFY_REQUIRE_CV:-0}" = "1" ]; then
      echo "✘ ENVIRONMENT: cv_service ruff/pytest unavailable, but CV verification is required."; exit 2
    fi
    SKIPPED+=("cv-service (ruff/pytest unavailable)")
  fi
  stage no-service-role-in-cv bash -c '! grep -rIniE "service_role|SERVICE_ROLE" cv_service/app cv_service/tests 2>/dev/null'
fi

if [ "${VERIFY_E2E:-0}" = "1" ]; then
  if has_script test:e2e; then stage e2e npm run test:e2e --silent; else SKIPPED+=("e2e(no script)"); fi
fi

echo "-----"
[ ${#SKIPPED[@]} -gt 0 ] && echo "Skipped: ${SKIPPED[*]}"
if [ ${#FAILED[@]} -gt 0 ]; then echo "RESULT: FAIL → ${FAILED[*]} (full log: $LOG)"; exit 1; fi
echo "RESULT: GREEN"; exit 0
