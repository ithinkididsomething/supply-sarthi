# SUPPLY SARTHI — UI/UX Baseline Audit

Baseline screenshots captured via `npm run ui:shots -- --tag before` across `phone` (`390×844`), `tablet` (`768×1024`), and `desktop` (`1440×900`) in `light` and `dark` themes (`docs/ui/screenshots/before/`).

## Ranked Findings

### Critical
1. **Dark Mode Missing (`dark/desktop/dashboard.png`):** Toggling `.dark` or `prefers-color-scheme: dark` has zero effect; `tokens.css` only defines `:root` light variables.
2. **Mobile Table Cramping & Missing Card View (`light/phone/products.png`):** On `390px` viewports, `DataTable` forces multi-column HTML tables, wrapping SKUs (`SKU-APPL-01` across 3 lines) with poor scannability, no column hiding, and no mobile card-list presentation.
3. **No Mobile Navigation Bar or Thumb-Zone Flows (`light/phone/scan.png`, `light/phone/tracking.png`):** Phones rely solely on a top-left hamburger button; `/inventory/scan` places primary actions mid-card instead of a sticky bottom thumb-zone bar (`>= 48px` targets); there is no dedicated `/m/*` mobile/driver workflow.

### High
4. **Inconsistent Component Primitives:** No standardized `Button`, `Input`, `Select`, `Card`, `Tabs`, `Sheet`, `Toast`, `Tooltip`, or `Skeleton` components exist in `src/components/ui/`; pages use ad-hoc Tailwind classes and spinners instead of skeletons.
5. **Shell Navigation & Discoverability (`light/desktop/dashboard.png`):** Fixed `w-64` sidebar clips lower settings items on shorter screens with no collapsed icon-rail mode, no breadcrumbs, no `Ctrl/Cmd+K` command palette, and a truncated top-bar search input (`Search products, shipments, veh`).
6. **DataTable & Form Ergonomics (`light/tablet/shipments.png`):** Tables lack sticky headers, density toggle, column visibility, sorting, URL-persisted filter chips with "Clear all", and row quick-actions. Forms lack unsaved-changes guards and mobile `inputMode` numeric keypads.
7. **Dashboard Hierarchy & Chart Polish (`light/desktop/dashboard.png`):** 8 identical KPI cards lack icons/trend context; "Stock by Warehouse" hides the middle warehouse label on X-axis; "Low Stock Alerts" lacks clickable links to affected products; widgets do not fail independently with per-widget retry.

### Medium
8. **Maps & Tracking Controls (`light/phone/tracking.png`):** Vehicle markers all look identical regardless of freshness/status; on phones, vehicle details stack above the map pushing the map below the fold instead of using a bottom sheet; dense markers are not clustered.
9. **Onboarding, Offline & About Screens:** No first-run onboarding checklist when an organization has empty data, no offline/slow-network banner, no "not connected to server" fallback when `VITE_SUPABASE_*` env vars are absent, and no `/about` version screen.
10. **Accessibility & Focus Rings:** Focus-visible outlines, keyboard shortcut help (`?`), and automated `axe` Playwright assertions are missing.

## After Verification (`docs/ui/screenshots/after/`)

After completing Packages B–K, `npm run ui:shots -- --tag after` captured updated screenshots across `phone` (`390×844`), `tablet` (`768×1024`), and `desktop` (`1440×900`) in `light` and `dark` themes:

- **Dark Mode (`after/dark/desktop/dashboard.png` vs `before/dark/desktop/dashboard.png`):** Full dark surface/text/border token system active; all 8 KPI cards display icons, semantic tones, and sparklines; all 3 warehouse X-axis labels render cleanly; collapsible sidebar and `Ctrl+K` command palette trigger in top bar.
- **Phone Table Cards & Bottom Nav (`after/light/phone/products.png` vs `before/light/phone/products.png`):** `DataTable` renders scannable single-column cards (`SKU-APPL-01`, `Product name`, `Category`, `Unit`, `Disable` button) with sticky 5-item mobile bottom navigation (`Overview`, `CV Scanner`, `Shipments`, `Live Tracking`, `More`) and `0` horizontal overflow.
- **Phone Thumb-Zone Scanner (`after/light/phone/scan.png` vs `before/light/phone/scan.png`):** `CV service online` badge, large mode pills, and `>= 48px` full-width `Analyze image` action bar above the mobile bottom nav.
- **Phone Live Tracking (`after/light/phone/tracking.png` vs `before/light/phone/tracking.png`):** Map renders first above the fold with status-colored vehicle markers, `SIMULATED` badge, and `Live` freshness badge.
- **Accessibility (`e2e/main.spec.ts`):** `@axe-core/playwright` WCAG 2.0/2.2 AA scan passes with `0` critical/serious violations and `0` horizontal overflow at `390px`.
