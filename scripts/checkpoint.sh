#!/usr/bin/env bash
# The ONLY way to commit/push. Usage:
#   scripts/checkpoint.sh <phase> "<type(scope)>" "<commit message>" ["<summary for the record>"]
# Secret-scan → verify (skipped for docs-only changes) → commit → push (never force) → append record to docs/UPDATES.md → push record.
set -uo pipefail
cd "$(dirname "$0")/.."
PHASE="${1:?phase}"; TYPE="${2:?type(scope)}"; MSG="${3:?message}"; SUMMARY="${4:-$3}"

git remote get-url origin >/dev/null 2>&1 || { echo "ENV: no 'origin' remote. Run: bash scripts/repo-init.sh"; exit 2; }
git add -A
if git diff --cached --quiet; then echo "Nothing to checkpoint."; exit 0; fi

bash scripts/secret-scan.sh || { echo "✘ Secret scan failed — nothing committed."; git reset -q; exit 1; }

VERIFY="skipped (docs-only change)"
if git diff --cached --name-only | grep -qvE '^docs/|\.md$'; then
  if bash scripts/verify.sh; then VERIFY="GREEN"
  else rc=$?; echo "✘ verify failed (exit $rc) — nothing committed."; git reset -q; exit "$rc"; fi
fi

git commit -q -m "$TYPE: $MSG" || { echo "✘ commit failed"; exit 1; }

push_it() {
  git push -u origin HEAD && return 0
  echo "push rejected — trying one rebase (never force-pushing)"
  git pull --rebase origin "$(git branch --show-current)" && git push -u origin HEAD
}
push_it || { echo "✘ push failed. Do NOT force-push. Resolve and re-run."; exit 1; }

HASH=$(git rev-parse --short HEAD)
bash scripts/log-update.sh "$PHASE" "$TYPE" "$SUMMARY" "$HASH" "$VERIFY" || exit 1
git add docs/UPDATES.md
git commit -q -m "docs(log): record update" && push_it || { echo "✘ could not push the update record"; exit 1; }
echo "✔ checkpoint $HASH pushed and recorded"
