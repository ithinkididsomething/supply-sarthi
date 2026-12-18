# SUPPLY SARTHI — Information Architecture (After)

Redesigned on branch `ia-simplification` to unify **Stock Management** and **Logistics** around user jobs rather than database tables, while maintaining **100% feature parity** and automatic redirects for all 20 legacy routes ([`PARITY.md`](PARITY.md)).

## Before vs. After Metrics

| Metric | Before (`IA_BEFORE.md`) | After (`ia-simplification`) | Change |
|---|---:|---:|---|
| Top-level primary nav items | 7 sections / 22 leaf links | **6 items** (`Home`, `Stock`, `Shipments`, `Scan`, `Insights`, `Settings` admin-only) | **-73% nav links** |
| Max navigation depth | 3 levels | **2 levels** (Primary item → Tab / Entity Drawer) | **Flattened** |
| Max tabs per workspace | Ad-hoc / separate routes | **≤ 4 tabs** (`Items·Locations·Movements`, `Shipments·Vehicles·Live map`, `Scan·Detections`, `Inventory·Shipments·Operations·Alerts`, `Organization·People·Preferences·About`) | **Consistent** |
| Phone bottom-bar coverage | Missing Stock/Products | **Home · Stock · Scan (center) · Shipments · More** | **Complete** |
| Global warehouse scope | Per-page only | **Persistent top-bar switcher (`?warehouse=`)** | **Global** |
| Max clicks / pages across 12 core jobs | Up to 6+ clicks / 2+ pages | **≤ 3 clicks / ≤ 1 full page change** | **Verified** |

## Visual Verification (`docs/ui/screenshots/ia-after/`)

- **Desktop Home (Light & Dark):** [`ia-after/light/desktop/dashboard.png`](screenshots/ia-after/light/desktop/dashboard.png), [`ia-after/dark/desktop/dashboard.png`](screenshots/ia-after/dark/desktop/dashboard.png) — 6-item sidebar, global warehouse switcher, Live Operations Pipeline strip (`Incoming → In stock → Reserved → Dispatched → In transit → Delivered`), and Needs Attention work queue.
- **Phone Home & Stock (`390×844`):** [`ia-after/light/phone/dashboard.png`](screenshots/ia-after/light/phone/dashboard.png), [`ia-after/light/phone/products.png`](screenshots/ia-after/light/phone/products.png) — 5-item bottom bar with centered `Scan` button, `Items · Locations · Movements` tabs, and scannable mobile cards.
- **Desktop Shipments Workspace:** [`ia-after/light/desktop/shipments.png`](screenshots/ia-after/light/desktop/shipments.png) — `Shipments · Vehicles · Live map` tabs with `List` / `Lifecycle board` toggle.

## Connected Stock ↔ Logistics Flows

1. **Shared Entity Drawers (`?drawer=product:ID|shipment:ID|location:ID|vehicle:ID`):** Preserves list filters, scroll, and browser back/Escape while letting users inspect or act in context (`EntityDrawersHost` in `src/components/drawer/EntityDrawers.tsx`).
2. **Stock → Shipments:** `Ship this` in Product Drawer and `Create shipment` in Stock Workspace link directly to `/shipments?tab=shipments&action=new`.
3. **Shipments → Stock:** Shipment Drawer `Items & stock impact` tab shows reserved/deducted quantities per SKU/batch (clicking any item opens its Product Drawer), and the Dispatch confirmation dialog summarizes stock impact.
4. **Embedded Tracking:** Shipment Drawer `Tracking` tab embeds `BaseMap` + `VehicleMarker` with `SIMULATED` and freshness badges.
5. **Command Center (`/`):** Pipeline strip counts link directly to filtered Stock/Shipment views; Needs Attention queue rows open Shipment/Product drawers in 1 click.

## Database Views / RPCs Added

- **None.** All pipeline counts, work-queue items, product→shipment links, and location occupancy views reuse existing Supabase RPCs and RLS-protected queries without altering schema, RLS, or business logic.

## Performance & Verification

- **Bundle (`npm run build`):** Main bundle `1,522.12 kB` (`425.57 kB` gzip); lazy chunks `DriverTripPage` (`1.49 kB` gz), `LiveTrackingPage` (`2.79 kB` gz), `ReportsPage` (`1.08 kB` gz), `CvCapturePage` (`11.23 kB` gz).
- **Unit/Component Tests (`npm test`):** `20` files (`63` tests including `EntityDrawer.test.tsx`).
- **Playwright E2E + Axe AA (`npm run test:e2e`):** `6` tests passed (`16.3s`), verifying all 20 legacy URL redirects, 6-item primary nav, drawer `Escape` & URL state, mobile `390px` zero overflow, on-device scanner flows, and zero critical/serious axe violations across all unified workspaces.
