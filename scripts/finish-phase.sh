#!/usr/bin/env bash
# Completes a phase: merge to main, push, tag, GitHub release (notes = that phase's update records), record.
# Usage: scripts/finish-phase.sh <N|cv-N> "<Phase name>"
set -euo pipefail
cd "$(dirname "$0")/.."
N="${1:?phase id (e.g. 6 or cv-1)}"; NAME="${2:?phase name}"
if [[ "$N" == cv-* ]]; then
  CV_NUM="${N#cv-}"
  BR="cv-phase-$CV_NUM"; TAG="cv-phase-$CV_NUM-done"; LABEL="CV Phase $CV_NUM"
else
  BR="phase-$N"; TAG="phase-$N-done"; LABEL="Phase $N"
fi
[ -z "$(git status --porcelain)" ] || { echo "✘ working tree not clean — run scripts/checkpoint.sh first"; exit 1; }
bash scripts/verify.sh || { echo "✘ verify not green — fix before finishing the phase"; exit 1; }
git push -u origin "$BR"
git checkout main
git pull --ff-only origin main 2>/dev/null || true
git merge --no-ff "$BR" -m "merge: $BR - $NAME"
git push origin main
git tag -a "$TAG" -m "$LABEL - $NAME complete"
git push origin "$TAG"
NOTES=$(mktemp)
{ echo "## $LABEL — $NAME"; echo; awk -v n="$N" '/^## U-/{keep=(index($0,"· Phase " n " ·")>0)} keep' docs/UPDATES.md; } > "$NOTES"
gh release create "$TAG" --title "$LABEL — $NAME" --notes-file "$NOTES" --target main
HASH=$(git rev-parse --short HEAD)
bash scripts/log-update.sh "$N" release "$LABEL ($NAME) merged to main, tagged $TAG, GitHub release published" "$HASH" "GREEN"
git add docs/UPDATES.md
git commit -q -m "docs(log): record phase $N release"
git push origin main
echo "✔ $LABEL released as $TAG"
