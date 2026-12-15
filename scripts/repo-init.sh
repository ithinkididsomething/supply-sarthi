#!/usr/bin/env bash
# Creates the GitHub repo (default: PUBLIC), pushes the first commit, records it.
# Usage: scripts/repo-init.sh [repo-name] [public|private]
# Needs a one-time human login:  gh auth login
set -euo pipefail
cd "$(dirname "$0")/.."
NAME="${1:-supply-sarthi}"; VIS="${2:-public}"

command -v git >/dev/null || { echo "ENV: git not installed"; exit 2; }
command -v gh  >/dev/null || { echo "ENV: GitHub CLI 'gh' not installed (https://cli.github.com)"; exit 2; }
gh auth status >/dev/null 2>&1 || { echo "ENV: not logged in to GitHub. A human must run: gh auth login"; exit 2; }

[ -d .git ] || git init -q -b main

# Protect secrets BEFORE the first commit (the repo is public)
touch .gitignore
for p in "node_modules/" "dist/" ".env" ".env.*" "!.env.example" "supabase/.temp/" "supabase/.branches/" "docs/.verify.log" "*.log" ".DS_Store" "coverage/" "playwright-report/" "test-results/"; do
  grep -qxF "$p" .gitignore || echo "$p" >> .gitignore
done

if git remote get-url origin >/dev/null 2>&1; then
  echo "origin already set: $(git remote get-url origin) — nothing to create."; exit 0
fi

OWNER=$(gh api user -q .login)
if gh repo view "$OWNER/$NAME" >/dev/null 2>&1; then
  echo "STOP: $OWNER/$NAME already exists on GitHub. Pick another name, or add it manually: git remote add origin <url>"; exit 3
fi

git add -A
bash scripts/secret-scan.sh
git commit -q -m "chore: initial commit - SUPPLY SARTHI agent pack and blueprint" || true
git branch -M main
gh repo create "$NAME" "--$VIS" --source=. --remote=origin --push \
  --description "SUPPLY SARTHI - Smart Warehouse and Inventory Management System"

HASH=$(git rev-parse --short HEAD)
bash scripts/log-update.sh 0 chore "Repository created ($VIS) at $(git remote get-url origin); initial commit pushed" "$HASH" "n/a (repository bootstrap)"
git add docs/UPDATES.md
git commit -q -m "docs(log): record repository creation"
git push -q origin main
echo "✔ Repo ready: $(git remote get-url origin)"
