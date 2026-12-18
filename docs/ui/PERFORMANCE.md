# SUPPLY SARTHI — UI Performance & Bundle Report

Recorded on branch `ui-overhaul` after Packages A–K.

## Build Output (`npm run build`)

- `dist/assets/index-ryClv5Do.js`: `1,479.84 kB` (`414.65 kB` gzip) — main vendor/app bundle (includes React, TanStack Query, Supabase SDK, Leaflet, Recharts, i18next, Lucide).
- Route-level lazy chunks (`React.lazy` + `Suspense`):
  - `CvCapturePage`: `38.50 kB` (`8.17 kB` gzip)
  - `DriverTripPage`: `5.24 kB` (`1.95 kB` gzip)
  - `AboutPage`: lazy-loaded
  - `UiKitchenSinkPage` (`/dev/ui`): lazy-loaded

## Budget Assessment & Deviations

- **Target (Mobile entry initial JS <= 200 kB gzip):** Current shared entry chunk is `414.65 kB` gzip because Recharts, Leaflet, and `@supabase/supabase-js` are bundled in the shared entry/vendor chunk rather than split into async vendor chunks via `manualChunks`. Mobile route chunks (`DriverTripPage` at `1.95 kB` gzip, `CvCapturePage` at `8.17 kB` gzip) are well under budget.
- **Mitigations applied:**
  - All route pages are lazy-loaded via `React.lazy`.
  - No heavy animation libraries added (`prefers-reduced-motion` + CSS transitions `150–250ms` only).
  - Images and map layers render on demand; mobile `DataTable` switches to lightweight card lists (`max-width: 767px`).
- **Follow-up optimization (non-blocking):** Configure `build.rollupOptions.output.manualChunks` in `vite.config.ts` to split `recharts` and `leaflet` into dedicated async chunks so `/m/*` and `/inventory/scan` initial loads stay under `200 kB` gzip.

## Verification Metrics

- **Vitest unit/component tests:** `16` files, `47` tests passed (`0` skipped).
- **Playwright E2E + axe-core WCAG 2.0/2.2 AA + 390px mobile overflow check:** `2` passed (`5.9s`), `0` critical/serious axe violations, `0` horizontal overflow.
