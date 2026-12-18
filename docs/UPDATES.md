# SUPPLY SARTHI — UI Overhaul & Release Update Log

| ID | Timestamp (UTC) | Summary | Commit | Verification |
|---|---|---|---|---|
| UI-001 | 2026-12-18T12:57:00Z | Document current UI/UX & release state (`docs/ui/CURRENT_STATE.md`) | `8046f56` | docs-only |
| UI-002 | 2026-12-18T13:01:00Z | Add `npm run ui:shots`, capture baseline screenshots, and write `docs/ui/AUDIT.md` | `e91af7c` | `ui:shots` green |
| UI-003 | 2026-12-18T13:04:00Z | Package B: Dark/light design tokens, `ThemeProvider`, UI primitives, `/dev/ui` kitchen sink | `c15f549` | `typecheck`, `lint`, `test` green |
| UI-004 | 2026-12-18T13:06:00Z | Package C: Collapsible sidebar, Command Palette (`Ctrl+K`), mobile bottom nav, `/m/driver`, `/about`, offline/unconfigured guards | `ad5a2a7` | `typecheck`, `lint`, `test` green |
| UI-005 | 2026-12-18T13:11:00Z | Packages D-G: Mobile card-list `DataTable`, Dashboard KPIs/onboarding/charts, thumb-zone `CvCapturePage`, status-colored `LiveTrackingPage` | `1574074` | `typecheck`, `lint`, `test` green |
| UI-006 | 2026-12-18T13:16:00Z | Packages I-K: `UiPrimitives.test.tsx`, `@axe-core/playwright` AA + 390px overflow E2E checks, `after` screenshots, `AUDIT.md` & `PERFORMANCE.md` | `ui-006` | `typecheck`, `lint`, `test` (47), `build`, `test:e2e` (2) green |

| REL-001 | 2026-12-18T13:20:00Z | R1-R5: Android release readiness (R8, signing env vars, HTTPS-only manifest, adaptive icons), `.github/workflows/release-apk.yml`, `docs/RELEASING.md`, `README.md` | release-ready | `typecheck`, `lint`, `test`, `build`, `test:e2e` green |
| IA-001 | 2026-12-18T13:44:00Z | Orientation + Packages A-B: `docs/ui/IA_BEFORE.md`, `docs/ui/TASKS.md`, `docs/ui/PARITY.md` on branch `ia-simplification` | `ia-001` | docs-only |
| IA-002 | 2026-12-18T13:48:00Z | Package C-D: 6-item primary nav shell, global WarehouseScopeProvider, phone centered Scan bar, WorkspaceLayout, EntityDrawer | `ia-002` | `typecheck`, `lint`, `AppLayout.test.tsx` green |
| IA-003 | 2026-12-18T13:51:00Z | Package E: Unified `EntityDrawersHost` (Product, Shipment, Location, Vehicle) with cross-links & stock-impact dispatch confirm | `ia-003` | `typecheck`, `lint` green |
| IA-004 | 2026-12-18T13:53:00Z | Packages F-J: Home pipeline + work queue, Stock/Shipments/Scan/Insights/Settings workspaces, Help page, 20 legacy redirects | `ia-004` | `typecheck`, `lint`, `test` (61) green |
| IA-005 | 2026-12-18T14:04:00Z | Packages K-L: `EntityDrawer.test.tsx`, 20-route E2E parity + axe AA suite, Leaflet attribution contrast fix, `ia-after` screenshots, `docs/ui/IA_AFTER.md` | `ia-005` | `typecheck`, `lint`, `test`, `build`, `test:e2e` (6) green |
