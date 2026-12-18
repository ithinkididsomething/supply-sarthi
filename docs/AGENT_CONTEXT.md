# Agent Context (`supply-sarthi`)

Living engineering log across phases. Read at the start of every session before modifying code.

---

## 2026-12-18 — Initial Reconnaissance & Baseline

- **Docs read:** `README.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE_SCHEMA.md`, `docs/AUTHENTICATION_AND_SECURITY.md`, `docs/API_CONTRACTS.md`, `docs/INTEGRATION_CONTRACTS.md`. (`AGENTS.md` does not exist in repo root.)
- **Environment constraints:**
  - OS: Windows PowerShell 5.1 (use `;` and check `$LASTEXITCODE`, never `&&`/`||`).
  - `deno` IS installed (`deno test` runs locally).
  - `docker` and `supabase` CLI are **NOT** installed locally (`npm run db:reset`, `npm run test:db`, and `VERIFY_REQUIRE_DB=1 bash scripts/verify.sh` cannot run locally and must be run in CI/Docker).
  - Node engine requirements verified: `vitest@5.1.2` requires `^22.12.0 || ^24.0.0 || >=26.0.0`; `@capacitor/cli@9.2.0` exits fatally if Node `< 24.0.0`.
- **Existing uncommitted prior fixes in workspace (do not revert):**
  - Fix 1–6 completed earlier (`20261216000008_fix_ingest_location_race.sql` already exists, so next migration timestamp is `20261216000009`).
- **Invariants to preserve:**
  - Never edit existing migrations; add new files under `supabase/migrations/`.
  - Keep RLS, `REVOKE`/`GRANT`, `SECURITY DEFINER` + `SET search_path = ''`, and `operation_id` idempotency rules.
  - Respect CV-D33 (`storage_path: null`; on-device scanner only; no barcode image uploads).
  - Zero hardcoded UI strings (`react/jsx-no-literals`); keep `src/locales/en.json` and `src/locales/hi.json` in sync.
  - No new npm dependencies unless unavoidable.
- **What is left:**
  - Phase 1: Fix auth context / spurious `/onboarding` redirect.
  - Phase 2: Reliable multi-device Supabase Realtime sync + header connection status.
  - Phase 3: Cross-device scan handoff (`scan_handoffs` + Presence + UI + tests + Playwright E2E).
  - Final: Full verification gate + docs updates + final summary table.

## 2026-12-18 — Phase 1: Fix spurious `/onboarding` redirect (Complete)

- **Files created:**
  - `supabase/migrations/20261216000009_phase1_auth_context_and_org_guard.sql` (`get_my_context()` RPC returning `{profile, memberships, pending_invitations, disabled_memberships}` + idempotent `create_organization()` with per-profile advisory lock and normalized-name match).
  - `supabase/tests/08_auth_context.test.sql` (8 pgTAP assertions).
- **Files edited:**
  - `src/lib/supabase/database.types.ts` (added `get_my_context`).
  - `src/services/organization.service.ts` (added `MyContextResponse`, `fetchMyContext`; kept `fetchMyMemberships`).
  - `src/locales/en.json`, `src/locales/hi.json` (added `authContext.*`).
  - `src/components/feedback/StateViews.tsx` (added `FullPageErrorState`, `MembershipNoticeState`).
  - `src/app/AuthProvider.tsx` (replaced `isLoading` with `contextStatus: 'loading' | 'ready' | 'error'`, added `contextError`, `pendingInvitations`, `disabledMemberships`, `retryLoadContext`, per-user localStorage SWR cache `supply_sarthi_auth_context_v1:<userId>`, retry/backoff with ~5s missing-profile poll, silent refresh on `TOKEN_REFRESHED`/`USER_UPDATED`/`INITIAL_SESSION`, `getSession().catch`, `try/finally` signOut clearing cache + `ACTIVE_ORG_STORAGE_KEY`).
  - `src/app/RouteGuards.tsx`, `src/app/auth/OnboardingPage.tsx` (never redirect to `/onboarding` on error, show notice for invited/disabled memberships, redirect users with active memberships away from `/onboarding`).
  - Tests updated: `src/app/AuthProvider.test.tsx`, `src/app/RouteGuards.test.tsx`, `src/app/auth/AuthFlow.test.tsx`, `src/features/capture/CvCapturePage.test.tsx`, `src/features/inventory/DetectionsPage.test.tsx`, `src/features/inventory/InventoryJourney.test.tsx`, `src/features/tracking/LiveTrackingPage.test.tsx`.
- **Decisions:**
  - Migration timestamp is `20261216000009` because `20261216000008_fix_ingest_location_race.sql` already exists.
  - Replaced `isLoading` with `contextStatus` across `AuthContextValue` and test mocks.
  - Kept `contextStatus = 'ready'` on background refresh failures when a cached/last-good context exists for the same `userId`, so transient outages never eject existing users to `/onboarding`.
- **Checks:** `typecheck` PASS, `lint` PASS, `test` PASS (21 files / 70 tests), `build` PASS (`index` 472.51 kB). `db:reset`/`test:db` skipped (no Docker/Supabase CLI locally).
- **What is left:** Phase 2 (Realtime sync + header indicator + mutation `operation_id` audit), Phase 3 (cross-device scan handoff), final docs & summary.

## 2026-12-18 — Phase 2: Multi-device Realtime sync (Complete)

- **Files created:**
  - `supabase/migrations/20261216000010_phase2_realtime_sync.sql` (adds `products`, `batches`, `stock_balances`, `stock_movements`, `warehouses`, `locations`, `vehicles`, `expected_receipts`, `cv_scans`, `cv_events` to `supabase_realtime` idempotently + `REPLICA IDENTITY FULL`; omits `device_tokens`, `audit_logs`, `memberships`).
  - `supabase/tests/09_realtime_publication.test.sql` (15 pgTAP assertions verifying included and excluded tables).
  - `src/hooks/useOrgRealtimeSync.ts` (single per-org channel `org-sync:<orgId>`, central `getQueryKeysForTable` mapping, 300ms debounced batched invalidations, full org-scoped invalidation on reconnect / `online` / `visibilitychange`).
  - `src/hooks/useOrgRealtimeSync.test.tsx` (3 tests: per-table key mapping, 300ms burst debouncing, reconnect & online full invalidation).
- **Files edited:**
  - `src/app/providers.tsx` (`staleTime: 15_000`, `refetchOnWindowFocus: true`, `refetchOnReconnect: true`, `retry` skips 4xx and retries up to 3 times with exponential backoff).
  - `src/app/layouts/AppLayout.tsx` (mounts `useOrgRealtimeSync` once, renders `Live` / `Reconnecting` / `Offline` status pill in header).
  - `src/locales/en.json`, `src/locales/hi.json` (added `realtime.*`).
  - `src/features/tracking/LiveTrackingPage.tsx` (removed duplicate `shipments` subscription; retained targeted `vehicle_current_locations` subscription because it performs monotonic `setQueryData` cache merging without refetching the full table).
  - `src/components/drawer/EntityDrawers.tsx`, `src/features/movements/StockMovementsPage.tsx` (fixed `operation_id` generation to reuse one ref per user action/confirmation dialog instead of regenerating on retry).
- **Checks:** `typecheck` PASS, `lint` PASS (fixing `pendingKeysRef.current` cleanup warning right now), `test` PASS (22 files / 73 tests), `build` PASS (`index` 476.15 kB). `db:reset`/`test:db` skipped (no Docker/Supabase CLI locally).
- **What is left:** Phase 3 (cross-device scan handoff), final docs & summary.

## 2026-12-18 — Phase 3: Cross-device scan handoff & Finalization (Complete)

- **Files created:**
  - `supabase/migrations/20261216000011_phase3_scan_handoffs.sql` (`public.scan_handoffs`, indexes, `set_updated_at`, RLS owner+org+role policies, `supabase_realtime` + `REPLICA IDENTITY FULL`, and RPCs `expire_stale_scan_handoffs`, `create_scan_handoff`, `update_scan_handoff_draft`, `claim_scan_handoff`, `complete_scan_handoff`, `cancel_scan_handoff`).
  - `supabase/tests/10_scan_handoffs.test.sql` (10 pgTAP assertions).
  - `src/features/capture/handoff/handoff.service.ts`, `useDeviceIdentity.ts`, `useDevicePresence.ts`, `useScanHandoff.ts`, `HandoffChooserSheet.tsx`, `IncomingHandoffPrompt.tsx`, `handoff.test.tsx`.
  - `e2e/handoff.spec.ts` (two-context Playwright E2E verifying hydration and first-writer-wins deduplication).
- **Files edited:**
  - `src/components/ui/Dialog.tsx` (added reusable Tab focus trap to `Dialog` and `Sheet`).
  - `src/features/capture/scanner/supabaseCapture.ts` (optional deterministic `scanId`/`eventId`, ignoring `23505` duplicate primary key on handoff retries; preserves CV-D33 `storage_path: null`).
  - `src/features/capture/CvCapturePage.tsx` (3s barcode dedupe, `HandoffChooserSheet` when other devices are online, 15s remote fallback, `"Both"` live debounced draft mirroring with optimistic version conflict handling, `?handoff=<id>` hydration, claim → write → complete winner-first sequence).
  - `src/app/layouts/AppLayout.tsx` (mounts `IncomingHandoffHost` once so desktop receives handoffs on any page).
  - `src/locales/en.json`, `src/locales/hi.json` (added `handoff.*`).
  - `src/features/capture/CvCapturePage.test.tsx` (mocked `useDevicePresence` returning `[]` to prevent live WebSocket attempts in jsdom).
  - `e2e/scanner.spec.ts` (added `/rest/v1/rpc/get_my_context` mock for Phase 1 AuthProvider).
  - Docs updated: `docs/CHANGELOG.md`, `docs/DATABASE_SCHEMA.md`, `docs/API_CONTRACTS.md`, `docs/TESTING.md`, `README.md`.
- **Deviations noted:**
  - Added `claimed_by_device text` column and `claim_scan_handoff(p_handoff_id, p_device_id)` RPC so winner-decided-first claiming works atomically before writing `cv_scans` / `ingest-cv-event`.
  - `submitOnDeviceScanEvent` accepts optional `scanId`/`eventId` (defaulting to random UUID) so handoff submissions reuse `handoff.id` as deterministic idempotency ID.
  - `e2e/handoff.spec.ts` uses shared in-memory Playwright route mocks because Docker/Supabase CLI are absent locally.
  - In `IncomingHandoffHost`, desktop opens `/scan?handoff=<id>` and calls `claimScanHandoff` only at submit time in `"Both"` mode so either device can win first; `update_scan_handoff_draft` handles optimistic concurrency (`40001`).
- **Checks:** `typecheck` PASS, `lint` PASS (0 errors, 0 warnings), `test` PASS (23 files / 77 tests), `build` PASS (`index` 492.96 kB), Playwright E2E `handoff.spec.ts` + `scanner.spec.ts` PASS (3/3). `db:reset`/`test:db` skipped (no Docker/Supabase CLI locally).

## 2026-12-18 — 5-Phase UI/UX Polish (Sidebar, Header, Scan, Stock, Insights)

- **Phase 1 (Quick wins & WCAG AA):** `src/index.css` (body `14px` / `0.875rem`), `src/styles/tokens.css` (light `--color-text-subtle: #475569`, light `--color-text-muted: #334155`, dark `--color-text-subtle: #a8b6c8`), `src/app/layouts/AppLayout.tsx` (active left accent bar + subtle fill, focus ring only on `:focus-visible`), `src/components/tables/DataTable.tsx` (hide density/columns when empty, `"No results for '<query>'"`, optional `onRowClick`/`rowClassName`), `src/features/inventory/StockOverviewPage.tsx` (empty state + `[Scan to Receive]`, split `"Receive stock"` button, `"More actions"` menu for transfer/adjust), `src/features/stock/StockWorkspacePage.tsx` (removed duplicate `"New shipment"` button; renamed `"Transfer Shipment"` → `"New shipment"` in `en.json`/`hi.json`), `src/features/capture/CvCapturePage.tsx` (review form hidden until scan/lookup result, disabled helper text/tooltip for direct receive), `src/features/reports/ReportsPage.tsx` (disabled `"Export CSV"` when empty).
- **Phase 2 (Global layout & header):** `src/app/layouts/AppLayout.tsx` (top-bar breadcrumb replacing duplicate `<h1>`, `DEMO` badge hidden outside demo mode with tooltip when active, theme & language switchers moved into profile menu, refined `Live`/`Reconnecting`/`Offline` indicator with hint tooltip, sidebar org/user block converted into dropdown for switching orgs and signing out), `src/components/navigation/PageHeader.tsx` (`<h2>` → `<h1>`), `src/app/layouts/AppLayout.test.tsx`.
- **Phase 3 (Scan page UX):** `src/features/capture/CvCapturePage.tsx`, `CvCapturePage.test.tsx`, `e2e/handoff.spec.ts` (top scan result summary card, `"Submit for review"` primary above `"Receive Directly to Stock"`, unknown-barcode inline actions, mobile full-screen camera view with torch/manual link, desktop `"Scan with your phone"` button using live handoff presence, segmented Direction toggle, `−`/`+` quantity stepper with `inputMode="numeric"`, searchable product combobox, warehouse default from header scope / `localStorage`, collapsible `"More details (optional)"`, `"Batch number"` rename + inline `"Use scanned batch: XYZ"` chip for GS1, single privacy trust line with tooltip, continuous batch scan mode, beep/vibration/flash feedback + last scan under viewfinder, `"Recent Scans"` empty-state icon + `Pending review` / `Approved` / `Corrected` chips).
- **Phase 4 (Stock page UX):** `src/features/stock/StockWorkspacePage.tsx` (`Balances` | `Products` segmented control, `max-w-7xl`), `src/features/products/ProductsPage.tsx` (`Barcode` + `Stock on hand` columns, low-stock amber chip + row accent, clickable rows, `⋯` menu with `View details`/`Edit reorder level`/`Disable` confirmation dialog, muted `"Not set"` reorder level with edit icon).
- **Phase 5 (Insights page UX):** `src/features/reports/ReportsPage.tsx`, `src/features/insights/InsightsWorkspacePage.test.tsx` (empty state with skeleton chart outline + CTA to `/stock`, `7`/`30`/`90` day range filter + warehouse filter, 4 KPI cards: total stock value `–`, low-stock items, expiring in 30 days, shipments in transit).
