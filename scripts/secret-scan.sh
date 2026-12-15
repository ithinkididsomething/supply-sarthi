#!/usr/bin/env bash
# Scans STAGED additions for secrets (the repo is PUBLIC). Exit 1 if anything suspicious OR if the scan itself errors (fails closed).
# A verified-fake value may be allowed by adding the marker "secretscan:allow" on the same line.
cd "$(dirname "$0")/.." || exit 1
PAT='-----BEGIN [A-Z ]*PRIVATE KEY-----|AKIA[0-9A-Z]{16}|sk-[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{35}|gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|eyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}|(SERVICE_ROLE|SECRET|PASSWORD|PRIVATE_KEY|API_KEY)[A-Z_]*[[:space:]]*[=:][[:space:]]*["'"'"']?[A-Za-z0-9/+_-]{16,}'

ADDED=$(mktemp) || exit 1
git diff --cached -U0 --no-color -- . ':!.env.example' ':!package-lock.json' ':!*.lock' ':!docs/prompts' ':!AGENTS.md' ':!scripts/secret-scan.sh' > "$ADDED" 2>/dev/null \
  || { echo "✘ secret scan could not read the staged diff"; rm -f "$ADDED"; exit 1; }

# Only added lines, minus explicitly allowed fake values
grep -E '^\+[^+]' "$ADDED" | grep -v 'secretscan:allow' > "$ADDED.lines"
grep -E -i -e "$PAT" "$ADDED.lines" > "$ADDED.hits"
rc=$?
if [ "$rc" -eq 2 ]; then echo "✘ secret scan failed to run (grep error) — refusing to continue"; rm -f "$ADDED"*; exit 1; fi
if [ "$rc" -eq 0 ]; then
  echo "✘ Possible secrets in staged changes (values redacted):"
  head -20 "$ADDED.hits" | sed 's/\(.\{14\}\).*/\1… [redacted]/'
  rm -f "$ADDED"*; exit 1
fi
rm -f "$ADDED"*
echo "✔ secret scan clean"
