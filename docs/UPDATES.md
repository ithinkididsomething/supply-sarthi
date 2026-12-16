# UPDATES — record of every update

Append-only. One entry per checkpoint, written automatically by `scripts/log-update.sh` (called by `scripts/checkpoint.sh`).
Each entry: ID, UTC time, phase, type, summary, commit link, verification result, files changed.
Never edit or delete past entries. (The tiny `docs(log)` commits that save these entries are not themselves logged.)

## U-0001 · 2026-12-15 20:17 UTC · Phase 0 · chore
- **Summary:** Repository created (public) at https://github.com/ithinkididsomething/supply-sarthi.git; initial commit pushed
- **Commit:** [`812ccac`](https://github.com/ithinkididsomething/supply-sarthi/commit/812ccac) on `main`
- **Verification:** n/a (repository bootstrap)
- **Change size:** 24 files changed, 3040 insertions(+)
- **Files:**
```
A	.agent/workflows/build-all.md
A	.agent/workflows/debug-loop.md
A	.agent/workflows/final-audit.md
A	.agent/workflows/next-phase.md
A	.gitattributes
A	.gitignore
A	AGENTS.md
A	README.md
A	docs/BLUEPRINT.md
A	docs/PROGRESS.md
A	docs/UPDATES.md
A	docs/prompts/phase-0.md
A	docs/prompts/phase-1.md
A	docs/prompts/phase-2.md
A	docs/prompts/phase-3.md
A	docs/prompts/phase-4.md
A	docs/prompts/phase-5.md
A	docs/prompts/phase-6.md
A	scripts/checkpoint.sh
A	scripts/finish-phase.sh
A	scripts/log-update.sh
A	scripts/repo-init.sh
A	scripts/secret-scan.sh
A	scripts/verify.sh
```

## U-0002 · 2026-12-15 20:25 UTC · Phase 0 · feat(foundation)
- **Summary:** Phase 0 slices 1-3: Vite + React 19 + TS 5.9 + Tailwind v4 + i18next + TanStack Query + AppLayout/AuthLayout + smoke tests
- **Commit:** [`036982c`](https://github.com/ithinkididsomething/supply-sarthi/commit/036982c) on `phase-0`
- **Verification:** GREEN
- **Change size:** 56 files changed, 8174 insertions(+), 1 deletion(-)
- **Files:**
```
A	.env.example
A	.prettierrc
A	docs/DECISIONS.md
M	docs/PROGRESS.md
A	docs/plans/phase-0.md
A	eslint.config.js
A	index.html
A	package-lock.json
A	package.json
A	src/app/App.tsx
A	src/app/layouts/AppLayout.test.tsx
A	src/app/layouts/AppLayout.tsx
A	src/app/layouts/AuthLayout.tsx
A	src/app/providers.tsx
A	src/app/router.tsx
A	src/components/charts/.gitkeep
A	src/components/feedback/ErrorBoundary.tsx
A	src/components/feedback/StatusBadge.test.tsx
A	src/components/feedback/StatusBadge.tsx
A	src/components/forms/.gitkeep
A	src/components/maps/.gitkeep
A	src/components/navigation/.gitkeep
A	src/components/tables/.gitkeep
A	src/components/ui/.gitkeep
A	src/features/alerts/.gitkeep
… and 31 more
```

## U-0003 · 2026-12-15 21:02 UTC · Phase 0 · chore(supabase-ci-docs)
- **Summary:** Phase 0 slices 4-5: supabase init/config.toml, CI workflow, and Blueprint §21 documentation
- **Commit:** [`7bcfc69`](https://github.com/ithinkididsomething/supply-sarthi/commit/7bcfc69) on `phase-0`
- **Verification:** GREEN
- **Change size:** 17 files changed, 689 insertions(+)
- **Files:**
```
A	.github/workflows/ci.yml
M	README.md
A	docs/API_CONTRACTS.md
A	docs/ARCHITECTURE.md
A	docs/AUTHENTICATION_AND_SECURITY.md
A	docs/CHANGELOG.md
A	docs/DATABASE_SCHEMA.md
A	docs/IMPLEMENTATION_PLAN.md
A	docs/INTEGRATION_CONTRACTS.md
A	docs/TESTING.md
A	docs/TRACKING_ARCHITECTURE.md
A	supabase/.gitignore
A	supabase/README.md
A	supabase/config.jsonc
A	supabase/migrations/.gitkeep
A	supabase/seed.sql
A	supabase/tests/.gitkeep
```

## U-0004 · 2026-12-15 21:04 UTC · Phase 0 · docs(evidence)
- **Summary:** Phase 0 evidence, hostile review, and config.jsonc decision
- **Commit:** [`07882c6`](https://github.com/ithinkididsomething/supply-sarthi/commit/07882c6) on `phase-0`
- **Verification:** skipped (docs-only change)
- **Change size:** 3 files changed, 53 insertions(+)
- **Files:**
```
M	docs/DECISIONS.md
A	docs/evidence/phase-0-review.md
A	docs/evidence/phase-0.md
```

## U-0005 · 2026-12-15 21:05 UTC · Phase 0 · release
- **Summary:** Phase 0 (Foundation) merged to main, tagged phase-0-done, GitHub release published
- **Commit:** [`e8b44b1`](https://github.com/ithinkididsomething/supply-sarthi/commit/e8b44b1) on `main`
- **Verification:** GREEN
- **Change size:** 76 files changed, 8989 insertions(+), 1 deletion(-)
- **Files:**
```

```

## U-0006 · 2026-12-15 21:05 UTC · Phase 0 · docs(progress)
- **Summary:** Phase 0 marked DONE in PROGRESS.md with handoff notes
- **Commit:** [`8d5b463`](https://github.com/ithinkididsomething/supply-sarthi/commit/8d5b463) on `main`
- **Verification:** skipped (docs-only change)
- **Change size:** 1 file changed, 8 insertions(+), 1 deletion(-)
- **Files:**
```
M	docs/PROGRESS.md
```

## U-0007 · 2026-12-15 21:18 UTC · Phase 1 · feat(auth-rls)
- **Summary:** Phase 1: auth/org/membership/audit schema, non-recursive RLS, pgTAP, audit-rls, AuthProvider, route guards, DataTable, UserManagement, OrgSettings
- **Commit:** [`70056ff`](https://github.com/ithinkididsomething/supply-sarthi/commit/70056ff) on `phase-1`
- **Verification:** GREEN
- **Change size:** 41 files changed, 3548 insertions(+), 143 deletions(-)
- **Files:**
```
M	docs/AUTHENTICATION_AND_SECURITY.md
M	docs/CHANGELOG.md
M	docs/PROGRESS.md
M	docs/TESTING.md
A	docs/evidence/phase-1-review.md
A	docs/evidence/phase-1.md
A	docs/plans/phase-1.md
A	scripts/audit-rls.sql
A	src/app/AuthProvider.tsx
A	src/app/RouteGuards.test.tsx
A	src/app/RouteGuards.tsx
A	src/app/auth/AuthFlow.test.tsx
A	src/app/auth/LoginPage.tsx
A	src/app/auth/OnboardingPage.tsx
A	src/app/auth/ResetPasswordPage.tsx
A	src/app/auth/SignupPage.tsx
A	src/app/auth/UnauthorizedPage.tsx
M	src/app/layouts/AppLayout.tsx
M	src/app/providers.tsx
M	src/app/router.tsx
A	src/components/feedback/ConfirmDialog.tsx
A	src/components/feedback/StateViews.tsx
A	src/components/forms/FormField.tsx
A	src/components/navigation/PageHeader.tsx
A	src/components/tables/DataTable.test.tsx
… and 16 more
```

## U-0008 · 2026-12-15 21:20 UTC · Phase 1 · release
- **Summary:** Phase 1 (Auth, RLS and App Shell) merged to main, tagged phase-1-done, GitHub release published
- **Commit:** [`4b66545`](https://github.com/ithinkididsomething/supply-sarthi/commit/4b66545) on `main`
- **Verification:** GREEN
- **Change size:** 42 files changed, 3583 insertions(+), 143 deletions(-)
- **Files:**
```

```

## U-0009 · 2026-12-15 21:20 UTC · Phase 1 · docs(progress)
- **Summary:** Phase 1 marked DONE in PROGRESS.md with handoff notes
- **Commit:** [`7f4ad8e`](https://github.com/ithinkididsomething/supply-sarthi/commit/7f4ad8e) on `main`
- **Verification:** skipped (docs-only change)
- **Change size:** 1 file changed, 8 insertions(+), 1 deletion(-)
- **Files:**
```
M	docs/PROGRESS.md
```

## U-0010 · 2026-12-15 21:34 UTC · Phase 2 · feat(inventory)
- **Summary:** Phase 2: warehouses, locations, products, batches, stock_balances, immutable stock_movements, expected_receipts, transactional RPCs, concurrency tests, and UI pages
- **Commit:** [`864df61`](https://github.com/ithinkididsomething/supply-sarthi/commit/864df61) on `phase-2`
- **Verification:** GREEN
- **Change size:** 28 files changed, 4087 insertions(+), 41 deletions(-)
- **Files:**
```
M	docs/API_CONTRACTS.md
M	docs/CHANGELOG.md
M	docs/DATABASE_SCHEMA.md
M	docs/DECISIONS.md
M	docs/PROGRESS.md
A	docs/evidence/phase-2-review.md
A	docs/evidence/phase-2.md
A	docs/plans/phase-2.md
A	scripts/concurrency/invariant_check.sql
A	scripts/concurrency/transfer_race.sh
M	src/app/router.tsx
A	src/features/inventory/InventoryJourney.test.tsx
A	src/features/inventory/StockOverviewPage.tsx
A	src/features/locations/LocationOccupancyPage.tsx
A	src/features/locations/LocationsPage.tsx
A	src/features/movements/StockMovementsPage.tsx
A	src/features/products/ProductDetailPage.tsx
A	src/features/products/ProductsPage.tsx
A	src/features/warehouse/WarehousesPage.tsx
M	src/lib/supabase/database.types.ts
A	src/lib/validation/inventory.test.ts
A	src/lib/validation/inventory.ts
M	src/locales/en.json
M	src/locales/hi.json
A	src/services/inventory.service.ts
… and 3 more
```

## U-0011 · 2026-12-15 21:35 UTC · Phase 2 · release
- **Summary:** Phase 2 (Database and Inventory Foundation) merged to main, tagged phase-2-done, GitHub release published
- **Commit:** [`511c15a`](https://github.com/ithinkididsomething/supply-sarthi/commit/511c15a) on `main`
- **Verification:** GREEN
- **Change size:** 29 files changed, 4122 insertions(+), 41 deletions(-)
- **Files:**
```

```

## U-0012 · 2026-12-15 21:36 UTC · Phase 2 · docs(progress)
- **Summary:** Phase 2 marked AWAITING_REVIEW in PROGRESS.md for Human Gate
- **Commit:** [`a593cd9`](https://github.com/ithinkididsomething/supply-sarthi/commit/a593cd9) on `main`
- **Verification:** skipped (docs-only change)
- **Change size:** 1 file changed, 8 insertions(+), 1 deletion(-)
- **Files:**
```
M	docs/PROGRESS.md
```

## U-0013 · 2026-12-15 21:38 UTC · Phase 2 · docs(readme-progress)
- **Summary:** Updated README.md for SUPPLY SARTHI web application and marked Phase 2 DONE in PROGRESS.md
- **Commit:** [`dbf31e5`](https://github.com/ithinkididsomething/supply-sarthi/commit/dbf31e5) on `main`
- **Verification:** skipped (docs-only change)
- **Change size:** 2 files changed, 79 insertions(+), 38 deletions(-)
- **Files:**
```
M	README.md
M	docs/PROGRESS.md
```

## U-0014 · 2026-12-15 21:48 UTC · Phase 3 · feat(logistics)
- **Summary:** Phase 3: vehicles, shipments, shipment_items, shipment_allocations, transition engine, dispatch RPCs, concurrency tests, and UI pages
- **Commit:** [`3f3b6b2`](https://github.com/ithinkididsomething/supply-sarthi/commit/3f3b6b2) on `phase-3`
- **Verification:** GREEN
- **Change size:** 22 files changed, 2577 insertions(+), 7 deletions(-)
- **Files:**
```
M	docs/API_CONTRACTS.md
M	docs/CHANGELOG.md
M	docs/DATABASE_SCHEMA.md
M	docs/DECISIONS.md
M	docs/PROGRESS.md
A	docs/evidence/phase-3-review.md
A	docs/evidence/phase-3.md
A	docs/plans/phase-3.md
A	scripts/concurrency/dispatch_race.sh
M	src/app/router.tsx
M	src/features/products/ProductDetailPage.tsx
A	src/features/shipments/ShipmentDetailPage.tsx
A	src/features/shipments/ShipmentsPage.tsx
A	src/features/vehicles/VehiclesPage.tsx
A	src/lib/validation/logistics.test.ts
A	src/lib/validation/logistics.ts
M	src/locales/en.json
M	src/locales/hi.json
A	src/services/shipment.service.ts
A	src/services/vehicle.service.ts
A	supabase/migrations/20261216000003_phase3_logistics.sql
A	supabase/tests/03_logistics.test.sql
```

## U-0015 · 2026-12-15 21:49 UTC · Phase 3 · release
- **Summary:** Phase 3 (Logistics and Dispatch) merged to main, tagged phase-3-done, GitHub release published
- **Commit:** [`fc46cd5`](https://github.com/ithinkididsomething/supply-sarthi/commit/fc46cd5) on `main`
- **Verification:** GREEN
- **Change size:** 23 files changed, 2608 insertions(+), 7 deletions(-)
- **Files:**
```

```

## U-0016 · 2026-12-15 21:49 UTC · Phase 3 · docs(progress)
- **Summary:** Phase 3 marked AWAITING_REVIEW in PROGRESS.md for Human Gate
- **Commit:** [`a77a617`](https://github.com/ithinkididsomething/supply-sarthi/commit/a77a617) on `main`
- **Verification:** skipped (docs-only change)
- **Change size:** 1 file changed, 8 insertions(+), 1 deletion(-)
- **Files:**
```
M	docs/PROGRESS.md
```

## U-0017 · 2026-12-15 21:59 UTC · Phase 3 · docs(progress)
- **Summary:** Phase 3 approved and marked DONE in PROGRESS.md
- **Commit:** [`8f5260c`](https://github.com/ithinkididsomething/supply-sarthi/commit/8f5260c) on `main`
- **Verification:** skipped (docs-only change)
- **Change size:** 1 file changed, 1 insertion(+), 1 deletion(-)
- **Files:**
```
M	docs/PROGRESS.md
```

## U-0018 · 2026-12-15 22:05 UTC · Phase 4 · feat(tracking)
- **Summary:** Phase 4: tracking tables, ingest_location_event, Edge Function, simulator, Leaflet components, freshness/geocoding/routing, LiveTrackingPage
- **Commit:** [`8a5e27d`](https://github.com/ithinkididsomething/supply-sarthi/commit/8a5e27d) on `phase-4`
- **Verification:** GREEN
- **Change size:** 27 files changed, 1845 insertions(+), 493 deletions(-)
- **Files:**
```
M	docs/API_CONTRACTS.md
M	docs/CHANGELOG.md
M	docs/DATABASE_SCHEMA.md
M	docs/PROGRESS.md
M	docs/TRACKING_ARCHITECTURE.md
A	docs/evidence/phase-4-review.md
A	docs/evidence/phase-4.md
A	docs/plans/phase-4.md
M	package-lock.json
M	package.json
A	scripts/simulate-vehicle.ts
M	src/app/router.tsx
A	src/components/maps/BaseMap.tsx
A	src/components/maps/MapLayers.tsx
A	src/features/tracking/LiveTrackingPage.test.tsx
A	src/features/tracking/LiveTrackingPage.tsx
A	src/lib/tracking/freshness.test.ts
A	src/lib/tracking/freshness.ts
A	src/lib/tracking/geocoding.ts
A	src/lib/tracking/routing.ts
M	src/locales/en.json
M	src/locales/hi.json
A	src/services/tracking.service.ts
A	supabase/functions/ingest-location/index.ts
A	supabase/functions/ingest-location/index_test.ts
… and 2 more
```

## U-0019 · 2026-12-15 22:06 UTC · Phase 4 · release
- **Summary:** Phase 4 (Maps and Live Tracking) merged to main, tagged phase-4-done, GitHub release published
- **Commit:** [`3d6be05`](https://github.com/ithinkididsomething/supply-sarthi/commit/3d6be05) on `main`
- **Verification:** GREEN
- **Change size:** 28 files changed, 1880 insertions(+), 493 deletions(-)
- **Files:**
```

```

## U-0020 · 2026-12-15 22:06 UTC · Phase 4 · docs(progress)
- **Summary:** Phase 4 marked DONE in PROGRESS.md with handoff notes
- **Commit:** [`df43371`](https://github.com/ithinkididsomething/supply-sarthi/commit/df43371) on `main`
- **Verification:** skipped (docs-only change)
- **Change size:** 1 file changed, 8 insertions(+), 1 deletion(-)
- **Files:**
```
M	docs/PROGRESS.md
```

## U-0021 · 2026-12-15 22:16 UTC · Phase 5 · feat(analytics)
- **Summary:** Phase 5: pg_trgm indexes, analytics/search RPCs, DashboardPage, AlertsPage, ReportsPage, en/hi parity, and 50k-row performance optimization
- **Commit:** [`fd1df88`](https://github.com/ithinkididsomething/supply-sarthi/commit/fd1df88) on `phase-5`
- **Verification:** GREEN
- **Change size:** 22 files changed, 1743 insertions(+), 6 deletions(-)
- **Files:**
```
M	docs/API_CONTRACTS.md
M	docs/CHANGELOG.md
A	docs/PERFORMANCE.md
M	docs/PROGRESS.md
A	docs/evidence/phase-5-review.md
A	docs/evidence/phase-5.md
A	docs/plans/phase-5.md
M	package-lock.json
M	package.json
A	scripts/seed-large.sql
M	src/app/router.tsx
A	src/features/alerts/AlertsPage.tsx
A	src/features/dashboard/DashboardPage.tsx
A	src/features/reports/ReportsPage.tsx
A	src/lib/i18n.test.ts
M	src/lib/i18n.ts
A	src/lib/utils/formatters.ts
M	src/locales/en.json
M	src/locales/hi.json
A	src/services/analytics.service.ts
A	supabase/migrations/20261216000005_phase5_analytics.sql
A	supabase/tests/05_analytics.test.sql
```

## U-0022 · 2026-12-15 22:17 UTC · Phase 5 · release
- **Summary:** Phase 5 (Dashboard, Reports and Localization) merged to main, tagged phase-5-done, GitHub release published
- **Commit:** [`f1aae7f`](https://github.com/ithinkididsomething/supply-sarthi/commit/f1aae7f) on `main`
- **Verification:** GREEN
- **Change size:** 23 files changed, 1774 insertions(+), 6 deletions(-)
- **Files:**
```

```

## U-0023 · 2026-12-15 22:18 UTC · Phase 5 · docs(progress)
- **Summary:** Phase 5 marked DONE in PROGRESS.md with handoff notes
- **Commit:** [`6652b88`](https://github.com/ithinkididsomething/supply-sarthi/commit/6652b88) on `main`
- **Verification:** skipped (docs-only change)
- **Change size:** 1 file changed, 8 insertions(+), 1 deletion(-)
- **Files:**
```
M	docs/PROGRESS.md
```

## U-0024 · 2026-12-15 22:30 UTC · Phase 6 · feat(phase-6)
- **Summary:** Implement Phase 6 integration, detections queue, and hardening
- **Commit:** [`1947a48`](https://github.com/ithinkididsomething/supply-sarthi/commit/1947a48) on `phase-6`
- **Verification:** GREEN
- **Change size:** 31 files changed, 1635 insertions(+), 15 deletions(-)
- **Files:**
```
M	docs/API_CONTRACTS.md
M	docs/CHANGELOG.md
M	docs/DATABASE_SCHEMA.md
M	docs/DECISIONS.md
A	docs/DEMO.md
A	docs/DEPLOYMENT.md
M	docs/INTEGRATION_CONTRACTS.md
M	docs/PROGRESS.md
A	docs/evidence/phase-6-review.md
A	docs/evidence/phase-6.md
A	docs/plans/phase-6.md
A	e2e/main.spec.ts
M	package-lock.json
M	package.json
A	playwright.config.ts
A	scripts/mock-cv-client.ts
A	scripts/mock-expiry-client.ts
M	src/app/layouts/AppLayout.tsx
M	src/app/router.tsx
A	src/features/inventory/DetectionsPage.test.tsx
A	src/features/inventory/DetectionsPage.tsx
M	src/features/products/ProductDetailPage.tsx
M	src/locales/en.json
M	src/locales/hi.json
A	src/services/integrations.service.ts
… and 6 more
```

## U-0025 · 2026-12-15 22:31 UTC · Phase 6 · release
- **Summary:** Phase 6 (Integration and Hardening) merged to main, tagged phase-6-done, GitHub release published
- **Commit:** [`1727375`](https://github.com/ithinkididsomething/supply-sarthi/commit/1727375) on `main`
- **Verification:** GREEN
- **Change size:** 32 files changed, 1670 insertions(+), 15 deletions(-)
- **Files:**
```

```

## U-0026 · 2026-12-15 22:33 UTC · Phase 6 · docs(audit)
- **Summary:** Complete Phase 6 progress and publish FINAL_REPORT.md
- **Commit:** [`e07e860`](https://github.com/ithinkididsomething/supply-sarthi/commit/e07e860) on `main`
- **Verification:** skipped (docs-only change)
- **Change size:** 2 files changed, 85 insertions(+), 1 deletion(-)
- **Files:**
```
A	docs/FINAL_REPORT.md
M	docs/PROGRESS.md
```

## U-0027 · 2026-12-16 09:05 UTC · Phase cv-7 · feat(cv)
- **Summary:** Added FastAPI CV service (barcode, packaging OCR, confidence gate/eval, expiry engine, scale reader, fruit ripeness heuristic), React CvCapturePage + DetectionsPage Edit & Approve drawer, Vite /cv-api proxy, hardened email auth UX, updated .env.example templates, and CV plans/evidence docs (ci.yml saved as docs/CV_CI_PROPOSAL.patch pending workflow token scope).
- **Commit:** [`34c2aea`](https://github.com/ithinkididsomething/supply-sarthi/commit/34c2aea) on `backend-added`
- **Verification:** GREEN
- **Change size:** 84 files changed, 8709 insertions(+), 42 deletions(-)
- **Files:**
```
M	.env.example
M	AGENTS.md
A	cv_service/.env.example
A	cv_service/.gitignore
A	cv_service/README.md
A	cv_service/app/__init__.py
A	cv_service/app/auth.py
A	cv_service/app/barcode.py
A	cv_service/app/confidence.py
A	cv_service/app/config.py
A	cv_service/app/contracts.py
A	cv_service/app/errors.py
A	cv_service/app/evaluation.py
A	cv_service/app/expiry.py
A	cv_service/app/fruit_ripeness.py
A	cv_service/app/logging_config.py
A	cv_service/app/main.py
A	cv_service/app/packaging_ocr.py
A	cv_service/app/scale_reader.py
A	cv_service/app/supabase_client.py
A	cv_service/app/web_lookup.py
A	cv_service/pyproject.toml
A	cv_service/requirements.txt
A	cv_service/scripts/evaluate_cv.py
A	cv_service/tests/__init__.py
… and 59 more
```
