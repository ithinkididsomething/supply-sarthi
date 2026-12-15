# SUPPLY SARTHI — Authentication & Security

> Reference: `AGENTS.md` §3, `docs/BLUEPRINT.md` §7, §15

## Core Security Invariants
- **RLS everywhere**: Every table in `public` has Row Level Security enabled, scoped by organization membership.
- **No recursion**: Policy helper functions use `SECURITY DEFINER` with `set search_path = ''` and explicitly re-verify caller organization & role.
- **Zero client secrets**: `SUPABASE_SERVICE_ROLE_KEY` and external API keys never appear in `VITE_*` variables, frontend code, logs, or git.
- **Least privilege**: Direct `INSERT`/`UPDATE`/`DELETE` on `stock_balances` and `stock_movements` is revoked from client roles.
