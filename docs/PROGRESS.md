# PROGRESS — machine-read state. Keep this format exactly.

## Config
- HUMAN_GATES: [2, 3]        # agent must stop for human review after these phases
- MAX_FIX_ATTEMPTS: 5        # per distinct failure before BLOCKED
- DB_MODE: local-supabase-docker
- REPO_NAME: supply-sarthi
- REPO_VISIBILITY: public
- VERIFY_REQUIRE_DB_FROM_PHASE: 1

## Phases
| Phase | Name                              | Status | Completed |
|-------|-----------------------------------|--------|-----------|
| 0     | Foundation                        | IN_PROGRESS |           |
| 1     | Auth, RLS & App Shell             | TODO   |           |
| 2     | Database & Inventory              | TODO   |           |
| 3     | Logistics & Dispatch              | TODO   |           |
| 4     | Maps & Live Tracking              | TODO   |           |
| 5     | Dashboard, Reports & Localization | TODO   |           |
| 6     | Integration & Hardening           | TODO   |           |

Status values: TODO | IN_PROGRESS | DONE | BLOCKED | AWAITING_REVIEW
(A human sets AWAITING_REVIEW → DONE to release a gate.)

## Handoff notes (append newest at bottom)
