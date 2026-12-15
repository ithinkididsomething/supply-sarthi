#!/usr/bin/env bash
# Appends one entry to docs/UPDATES.md. Usage: log-update.sh <phase> <type> "<summary>" <commit-hash> "<verification>"
set -euo pipefail
cd "$(dirname "$0")/.."
PHASE="$1"; TYPE="$2"; SUMMARY="$3"; HASH="$4"; VERIFY="$5"
F=docs/UPDATES.md
mkdir -p docs
[ -f "$F" ] || printf '# UPDATES — record of every update\n\nAppend-only. One entry per checkpoint, written automatically by scripts/log-update.sh. Never edit past entries.\n' > "$F"
N=$(( $(grep -c '^## U-' "$F" || true) + 1 ))
ID=$(printf 'U-%04d' "$N")
NOW=$(date -u +"%Y-%m-%d %H:%M UTC")
BRANCH=$(git branch --show-current)
REMOTE=$(git remote get-url origin 2>/dev/null | sed -E 's#\.git$##; s#^git@github.com:#https://github.com/#' || true)
STAT=$(git show --shortstat --format= "$HASH" | sed 's/^ *//')
FILES=$(git show --name-status --format= "$HASH" | head -25)
TOTAL=$(git show --name-only --format= "$HASH" | wc -l | tr -d ' ')
{
  echo
  echo "## $ID · $NOW · Phase $PHASE · $TYPE"
  echo "- **Summary:** $SUMMARY"
  echo "- **Commit:** [\`$HASH\`]($REMOTE/commit/$HASH) on \`$BRANCH\`"
  echo "- **Verification:** $VERIFY"
  echo "- **Change size:** $STAT"
  echo "- **Files:**"
  echo '```'
  echo "$FILES"
  if [ "$TOTAL" -gt 25 ]; then echo "… and $((TOTAL-25)) more"; fi
  echo '```'
} >> "$F"
echo "Recorded $ID"
