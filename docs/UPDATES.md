# UPDATES — record of every update

Append-only. One entry per checkpoint, written automatically by `scripts/log-update.sh` (called by `scripts/checkpoint.sh`).
Each entry: ID, UTC time, phase, type, summary, commit link, verification result, files changed.
Never edit or delete past entries. (The tiny `docs(log)` commits that save these entries are not themselves logged.)
