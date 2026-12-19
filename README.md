# Supply Sarthi

**Multi-tenant smart warehouse, inventory, barcode scanning, and fleet logistics platform built with React 19, TypeScript, Supabase, and Capacitor.**

[![React](https://img.shields.io/badge/React-19.3.1-61DAFB?logo=react&logoColor=white)](#tech-stack)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9.3-3178C6?logo=typescript&logoColor=white)](#tech-stack)
[![Vite](https://img.shields.io/badge/Vite-8.4.3-646CFF?logo=vite&logoColor=white)](#tech-stack)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4.3.5-06B6D4?logo=tailwindcss&logoColor=white)](#tech-stack)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres_%2B_RLS_%2B_Realtime-3ECF8E?logo=supabase&logoColor=white)](#tech-stack)
[![Capacitor](https://img.shields.io/badge/Capacitor-9.2.0_Android-119EFF?logo=capacitor&logoColor=white)](#tech-stack)
[![Deployment](https://img.shields.io/badge/Deploy-Vercel_%2B_GitHub_Actions-000000?logo=vercel&logoColor=white)](#deployment-steps)

---

## Live Demo & Android App

- **Live Demo:** Deployed via Vercel (GitHub integration). Sign in with Supabase or click the subtle **Demo login** button on the split-screen landing page to enter an active **Manager** workspace (`32` products, `10` manufacturers, `8` storage locations) backed by a persistent, realtime-synced Demo Database (`demoStore.ts` `v3`) with a compact floating role/action icon button (`DemoControlsBar.tsx`).
- **Latest Signed Android APK:** [`v0.2.2`](https://github.com/ithinkididsomething/supply-sarthi/releases/tag/v0.2.2) (`supply-sarthi-v0.2.2.apk` + `.sha256`).
- **Architecture & Technical Docs:** [`docs/PLATFORM_OVERVIEW.md`](docs/PLATFORM_OVERVIEW.md) · [`docs/CYBERSECURITY_PLAN.md`](docs/CYBERSECURITY_PLAN.md) · [`TechnicalAspects.pdf`](TechnicalAspects.pdf)

---

## About the Project

Warehouse and distribution teams often juggle fragmented spreadsheets for stock counts, manual phone calls for delivery tracking, and brittle third-party scanner apps for barcodes. **Supply Sarthi** unifies these workflows into a single multi-tenant operations portal with strict database-level organization isolation:

- **Zero-trust multi-tenancy:** Every query, mutation, and real-time subscription is scoped by `organization_id` and enforced in PostgreSQL via Row Level Security (RLS) and `SECURITY DEFINER` RPCs.
- **Immutable stock accounting:** Stock balances never mutate directly from the UI; every receipt, transfer, adjustment, or movement reversal executes atomically inside locked Postgres functions with `operation_id` idempotency.
- **Zero-server on-device scanning:** 1D/2D barcode scanning runs strictly in a browser Web Worker (`BarcodeDetector` or locally bundled `zxing-wasm`) with zero image uploads (`storage_path = null`), while still supporting cross-device **Phone → Desktop** scan handoffs over Supabase Realtime.

---

## Key Features

- **Multi-Tenant Auth, Onboarding & 4-Role RBAC (`src/app/`, `src/lib/permissions.ts`)**
  - Email/password login, signup confirmation handling, password reset, idempotent workspace creation (`create_organization`), and single-round-trip context hydration via `get_my_context()` with `localStorage` stale-while-revalidate caching and transient-error recovery.
  - Role-based access across four primary operational roles (`admin`, `warehouse_manager`, `inventory_staff`, `logistics_staff`) plus legacy `viewer` read-only compatibility, backed by database policies and UI route/tab guards.
  - Automatic unauthenticated **Showcase Demo Mode** (`src/lib/demo/hackathonData.ts`, `DemoControlsBar.tsx`) with 1-click role switching and demo form prefill.

- **Warehouses, Hierarchical Locations & Stock Ledger (`src/features/stock/`, `inventory/`, `locations/`, `movements/`, `products/`)**
  - Manage warehouses with coordinates and nested storage hierarchies (`zone` → `aisle` → `rack` → `shelf` → `bin`) with parent-cycle prevention and utilization views.
  - Product catalog with SKU, barcode, reorder thresholds, low-stock cues, product condition/expiry status visibility (`ProductConditionsPanel.tsx`), and batch tracking.
  - Segmented `Balances | Products` view, slide-over entity drawers (`EntityDrawers.tsx`), and immutable `stock_movements` history with deterministic `receive_stock`, `transfer_stock`, `adjust_stock`, and `reverse_movement` RPCs.

- **On-Device Barcode & JSON QR Scanner (`src/features/capture/`)**
  - Decodes **12 symbologies** locally inside a lazy-loaded Web Worker (`scanner.worker.ts`) with a forgiving **`94% × 94%`** close-range framing zone: 1D (`EAN-13`, `EAN-8`, `UPC-A`, `UPC-E`, `Code 128`, `Code 39`, `ITF`, `Code 93`) and 2D (`QR Code`, `Data Matrix`, `PDF417`, `Aztec`).
  - **Self-contained `supply-sarthi-product` JSON QR codes** generated in `/scan?tab=qr` (**Executive, Manager & Logistics** roles, with Demo Mode autofill) automatically add new products/batches straight into the catalog on scan and open a confirmation popup (`ScanConfirmDialog`) with delete support for the last 25 scanned items.
  - **Unified Detections tab** (`/scan?tab=detections`) combines **Recent Scans & Corrections**, **Detect History**, and the **CV Detections** approval queue.

- **Cross-Device Device Link & Scan Handoff (`src/hooks/useDeviceSyncRoom.ts`, `src/features/capture/handoff/`)**
  - Compact collapsible **Device Link** bar using Supabase Realtime **Broadcast** (`sync-room:<CODE>`) so any two devices (same account, different accounts, or Demo Mode) stream detections live.
  - Durable `scan_handoffs` rows with 300 ms debounced draft mirroring, optimistic versioning, and atomic `claim_scan_handoff` → write → `complete_scan_handoff` deduplication.

- **Requests & Token Approvals (`src/features/requests/`, `src/features/dashboard/`)**
  - Persistent **Dispatch**, **Receiving** (partial receipts with damaged variance), and **Shortage** (duplicate-guarded) tokens integrated directly with **Create Shipment** and **Scan to Receive**.
  - **3-stage Logistics → Manager → Executive workflow:** Logistics raises *Shipment Accepted / Sent* updates or fills shipment forms; Manager reviews and escalates; Executive monitors **Inventory Across Manufacturers**, **Open Alerts**, and approves/rejects pending tokens.

- **Shipments Lifecycle, Calendar & Live Fleet Tracking (`src/features/shipments/`, `vehicles/`, `tracking/`, `mobile/`)**
  - Full shipment creation (internal fleet vs external carrier) with **List**, **Lifecycle board**, and **Calendar** views.
  - Interactive Leaflet fleet map (`BaseMap.tsx`, `MapLayers.tsx`) with `Live / Delayed / Stale / Offline` freshness badges, playback history, simulated-GPS labeling, and mobile `DriverTripPage` (`/m/driver`).

- **Shelf-Life Tracking, Alerts & Native Android Notifications (`src/lib/inventory/shelfLife.ts`, `src/lib/notifications/`)**
  - Proactive **Smart Expiry Reminders** distinguishing durable non-expiring goods from tracked batches (`Expired`, `≤ 7 days`, `≤ 30 days`, `Healthy`) with recommended actions.
  - Human-readable EN/HI alerts feed (`AlertsPage.tsx`) wired to **`@capacitor/local-notifications@9.0.1`** (`POST_NOTIFICATIONS` + `supply-sarthi-alerts` Android channel) with Web `Notification` API fallback, deduplication, and in-app test button.

- **Security Hardening & Split-Screen Landing Page (`vercel.json`, `supabase/migrations/20261219000015_security_hardening.sql`)**
  - Hardened Content Security Policy (CSP), HSTS, `X-Frame-Options: DENY`, `Permissions-Policy`, input sanitization, edge rate limits, device sync guards, and request RBAC.
  - Uniform no-scroll (`100vh`) split-screen desktop landing/auth page (`AuthLayout.tsx`) with ecosystem preview, 4 feature highlights, mobile hero banner, and EN/हिंदी toggle.

- **Insights, Operational Alerts, Audit Logs & System Health (`src/features/insights/`, `reports/`, `alerts/`, `settings/`)**
  - Interactive Recharts analytics (`Inventory by Warehouse`, `Shipments by Status`, `7 / 30 / 90-Day Movement Trend`) with warehouse filters, KPI summary cards, and capped CSV export.
  - Unified operational alerts feed (`low_stock`, `delivery_failed`, `stale_vehicle`, `cv_pending_review`, batch expiry), audit log viewer (`AuditLogsPanel.tsx`), integration key status (`IntegrationsPanel.tsx`), and system health checks (`SystemHealthPanel.tsx`).

- **Multi-Device Realtime Sync, i18n, Themes & Android Shell**
  - Centralized `useOrgRealtimeSync(orgId)` hook subscribes across 11 tables with 300 ms debounced TanStack Query invalidation, reconnect/visibility recovery, and a bottom-sidebar system connection indicator (`System: Healthy / Reconnecting / Offline`).
  - Full English (`en`) and Hindi (`hi`) localization (`i18next`), dark/light/system themes (`ThemeProvider.tsx`), `Ctrl+K` command palette, responsive phone card tables + bottom navigation, and Capacitor 9 Android packaging (`android/`, `capacitor.config.ts`).

---

## Tech Stack

| Category | Technology | Purpose |
|---|---|---|
| UI Framework | React `19.3.1`, TypeScript `5.9.3` (strict) | Component architecture and static type safety |
| Build & Bundling | Vite `8.4.3`, `@tailwindcss/vite` `4.3.5` | Dev server, Rolldown vendor chunking, Tailwind CSS v4 styling |
| Routing & Server State | `react-router-dom` `7.18.7`, `@tanstack/react-query` `5.108.7` | Route guards, lazy pages, query caching, retries, and invalidation |
| Backend & Database | Supabase (`@supabase/supabase-js` `2.120.1`, PostgreSQL, RLS, Realtime, Edge Functions) | Multi-tenant auth, transactional RPCs, WebSocket sync, Deno Edge Functions |
| Visualization & Maps | `recharts` `3.11.3`, `leaflet` `1.9.4`, `react-leaflet` `5.0.0`, `lucide-react` `1.92.0` | Analytics charts, interactive fleet maps, and UI iconography |
| On-Device Scanner & QR | `zxing-wasm` `^3.1.9`, `qrcode` `^1.5.4`, Web Workers, `BarcodeDetector` | Zero-server 12-symbology 1D/2D decoding + JSON QR generation |
| Localization | `i18next` `27.2.13`, `react-i18next` `18.0.3` | English (`en`) & Hindi (`hi`) UI translations (`react/jsx-no-literals` enforced) |
| Mobile Wrapper | `@capacitor/core` `9.2.0`, `@capacitor/android` `9.2.0`, `@capacitor/local-notifications` `9.0.1` | Signed Android APK (`com.supplysarthi.app`) + native low-stock/expiry alerts |
| Testing & Quality | Vitest `5.1.2`, Testing Library (`16.3.3`), Playwright `1.66.0`, `@axe-core/playwright` `4.14.1`, `pgTAP`, ESLint `9.39.5`, Prettier `3.10.3` | Unit/component tests, browser E2E + a11y checks, DB RLS tests, lint rules |

---

## Project Structure

```text
supply-sarthi/
├── .github/workflows/       # CI (ci.yml), APK builds (android-apk.yml, release-apk.yml), Supabase keep-alive
├── android/                 # Capacitor native Android project and Gradle wrapper
├── assets/                  # Source mobile splash and adaptive launcher icon assets
├── docs/                    # Architecture, platform overview, security plan, DB schema, and UI docs
├── e2e/                     # Playwright E2E specs (main.spec.ts, scanner.spec.ts, handoff.spec.ts)
├── public/                  # Static web favicons, logo-mark.png, apple-touch-icon, Android Chrome icons, site.webmanifest
├── scripts/                 # DB audit, secret scan, verify.sh, brand icon generator, and simulation helpers
├── src/
│   ├── app/                 # Entry shell, router, Auth/Theme/WarehouseScope providers, guards, AppLayout, auth pages
│   ├── components/          # Reusable UI primitives, DataTable, EntityDrawers, DemoControlsBar, BaseMap, CommandPalette
│   ├── features/            # Domain modules: alerts, capture (scanner + handoff), dashboard, insights, inventory,
│   │                        # locations, mobile (DriverTripPage), movements, products, reports, settings, shipments,
│   │                        # stock, tracking, vehicles, warehouse
│   ├── hooks/               # useOrgRealtimeSync centralized org-scoped Realtime invalidation hook
│   ├── lib/                 # Supabase client/types, permissions matrix, validation, error mapper, tracking, i18n, brand config
│   ├── locales/             # en.json and hi.json translation dictionaries (100% key parity enforced by tests)
│   ├── services/            # Typed Supabase query/RPC wrappers (analytics, audit, auth, integrations, inventory, org, etc.)
│   ├── styles/              # Design tokens (tokens.css) for light & dark themes
│   └── test/                # Vitest setup (jsdom + localStorage + i18n init)
├── supabase/
│   ├── functions/           # Deno Edge Functions: ingest-cv-event, ingest-expiry-status, ingest-location
│   ├── migrations/          # 15 ordered SQL migrations (auth/RLS, inventory, logistics, tokens, security hardening)
│   ├── tests/               # 12 pgTAP SQL test suites verifying RLS policies, atomicity, and security hardening
│   ├── config.jsonc         # Local Supabase CLI project configuration
│   └── seed.sql             # Deterministic multi-org development & test seed dataset
├── index.html               # HTML root wiring favicons, webmanifest, theme-color, and Vite entry
├── package.json             # Dependencies and npm scripts
├── playwright.config.ts     # Playwright test runner targeting `vite preview` on 127.0.0.1:4173
├── vercel.json              # Vercel SPA rewrite (`/(?!assets/|.*\..*).* -> /index.html`)
└── vite.config.ts           # Vite + React + Tailwind v4 + Rolldown chunking + `/cv-api` dev proxy + Vitest config
```

---

## How It Works

1. **Application Shell & Auth State (`src/app/AuthProvider.tsx`, `RouteGuards.tsx`, `AppLayout.tsx`)**
   - On mount, `AuthProvider` restores cached per-user context from `localStorage` and calls `public.get_my_context()` (with a fallback to `profiles` + `memberships` if the RPC is absent, plus exponential backoff for transient errors and signup trigger delays).
   - If no Supabase session exists (outside unit tests), it activates Showcase Demo Mode (`DEMO_USER` + role switcher) so every workspace can be explored immediately; real sessions gate routes with `ProtectedRoute` and `RoleGuard`.

2. **Server State, Transactional RPCs & Realtime Sync (`src/app/providers.tsx`, `src/hooks/useOrgRealtimeSync.ts`, `src/services/`)**
   - TanStack Query configures a 15-second `staleTime`, window-focus/reconnect refetches, and skips retries on 4xx client errors.
   - `useOrgRealtimeSync(orgId)` opens one Supabase Realtime channel per organization listening to 11 tables (`products`, `batches`, `stock_balances`, `stock_movements`, `warehouses`, `locations`, `vehicles`, `shipments`, `expected_receipts`, `cv_scans`, `cv_events`), batches burst events with a 300 ms debounce into `invalidateQueries`, and performs full recovery on reconnect or tab visibility changes.
   - Write operations call Postgres `SECURITY DEFINER` RPCs (`receive_stock`, `transfer_stock`, `adjust_stock`, `reverse_movement`, shipment transitions) passing a client-generated `operation_id` reused across retries.

3. **On-Device Barcode Scanner & Handoff Pipeline (`src/features/capture/`)**
   - `useScanner` captures camera frames at 1920×1080 ideal resolution using `requestVideoFrameCallback` (throttled to 5 fps idle / ~12 fps when a barcode candidate is detected) and forwards center-cropped `ImageData` buffers to a dedicated Web Worker (`scanner.worker.ts`).
   - Inside the worker, `pipeline.ts` attempts `BarcodeDetector` (if all 12 formats are supported) or `ZxingWasmEngine` (`zxing-wasm/reader` bundled locally without CDNs), retrying small 1D barcodes with bilinear 2×/3× upscaling, quiet-zone borders, and grayscale histogram stretching.
   - Decoded payloads are check-digit validated (`normalize.ts`), parsed for GS1 Application Identifiers `01/10/11/17/21` (`gs1.ts`), matched against `products` via Supabase RLS variants, and optionally handed off across devices via `scan_handoffs` (`claim_scan_handoff` → `submitOnDeviceScanEvent` → `complete_scan_handoff`).

4. **Edge Functions (`supabase/functions/`)**
   - `ingest-location`: verifies device token or JWT first, enforces a best-effort 30/min rate limit, and calls `ingest_location_event` with monotonic `ON CONFLICT (vehicle_id) DO UPDATE` ordering.
   - `ingest-cv-event`: validates contract `1.0` scan payloads and inserts deduplicated `pending_review` detections.
   - `ingest-expiry-status`: validates ISO dates and `days_remaining` (`[-36500, 36500]`) before updating `batch_expiry_status`.

---

## Getting Started

### Prerequisites

- **Node.js `24+`** (required by `@capacitor/cli@9.2.0` and `vitest@5.1.2`)
- **Docker Desktop** & **Supabase CLI** *(required only for running local Postgres/pgTAP/Edge Functions; UI Showcase Demo Mode runs with Vite alone)*

### Install & Run

```bash
# 1. Install Node dependencies
npm install

# 2. Create local environment file
cp .env.example .env
# Populate VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (leave defaults for local Supabase or use your project values)

# 3. (Optional) Start local Supabase & reset schema + seed data
npm run db:start
npm run db:reset

# 4. Start Vite development server (binds 0.0.0.0:5173 for laptop + LAN mobile testing)
npm run dev
```

### Verification & Build Commands

```bash
npm run typecheck    # Strict TypeScript check (`tsc -b --noEmit`)
npm run lint         # ESLint across codebase (enforces react/jsx-no-literals)
npm run format:check # Prettier formatting check
npm run test         # Vitest unit & component tests (29 files)
npm run build        # Production build (`tsc -b && vite build` -> dist/)
npm run test:e2e     # Playwright browser E2E suite (runs against vite preview on 127.0.0.1:4173)
npm run test:db      # Run pgTAP database & RLS suites (`supabase/tests/*.sql`)
```

> **Note on Live Camera over LAN:** Chrome/Safari restrict `getUserMedia()` on plain HTTP LAN IPs (`http://<ip>:5173`). Use `http://localhost:5173` on laptops, or expose an HTTPS tunnel (e.g., `cloudflared tunnel --url http://localhost:5173`) for live continuous phone camera scanning; on plain HTTP, photo capture/upload and manual barcode entry still run locally. See [`docs/MOBILE_TEST_GUIDE.md`](docs/MOBILE_TEST_GUIDE.md).

---

## Deployment Steps

1. **Database & Edge Functions (Hosted Supabase)**
   - Link your production project and push all 15 SQL migrations in `supabase/migrations/`:
     ```bash
     supabase link --project-ref <your-prod-ref>
     supabase db push
     ```
   - Deploy the Edge Functions:
     ```bash
     supabase functions deploy ingest-location
     supabase functions deploy ingest-cv-event
     supabase functions deploy ingest-expiry-status
     supabase functions deploy ai-assistant
     ```
   - **AI Assistant (Google Gemini) Setup:**
     1. Generate an API key in [Google AI Studio](https://aistudio.google.com/apikey).
     2. Store the key in Supabase secrets only (never expose it in `VITE_*` or commit it):
        ```bash
        supabase secrets set GEMINI_API_KEY="<your-google-ai-studio-key>"
        # Optional: override the default model (defaults to gemini-3.5-flash-lite)
        supabase secrets set GEMINI_MODEL="gemini-3.5-flash-lite"
        ```
     3. For local development, add `GEMINI_API_KEY=...` to `supabase/functions/.env` (gitignored) and run:
        ```bash
        supabase functions serve ai-assistant --env-file supabase/functions/.env
        ```
   - Configure Auth Redirect URLs (`/login`, `/reset-password`), enable backups, and optionally enable `.github/workflows/supabase-keepalive.yml` (pings REST & Auth every 3 days).

2. **Web Frontend (Vercel)**
   - Deploy the repo to Vercel (build command: `npm run build`, output directory: `dist`).
   - [`vercel.json`](vercel.json) handles SPA history rewrites (`/((?!assets/|.*\..*).* -> /index.html`) without intercepting static assets or icons.
   - Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (and optional map tile URL/attribution) in Vercel Production env vars. Never expose `SUPABASE_SERVICE_ROLE_KEY` to `VITE_*`.

3. **Android APK (Capacitor + GitHub Actions)**
   - Set GitHub repository variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (plus optional signing secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`).
   - Pushes to `main` build a debug APK via `.github/workflows/android-apk.yml`; version tags (`v*`) build and publish signed APKs with SHA-256 checksums via `.github/workflows/release-apk.yml`. Locally, run `npm run android:sync` and `./gradlew assembleDebug` inside `android/`.

---

## Future Improvements

- **Unit Cost / Stock Valuation:** Add a product unit-price/cost schema column so the `Total stock value` KPI card on the Insights page computes real valuation instead of displaying `–`.
- **Warehouse-Scoped Analytics RPCs:** Extend `shipment_status_counts` and `movement_trend` Postgres RPCs to accept an optional `p_warehouse_id` filter matching `dashboard_kpis`.
- **Live Vehicle Hardware Telemetry:** Replace simulated/seeded vehicle GPS coordinates (`simulate-vehicle.ts`) with real GPS tracker devices posting signed tokens to `ingest-location`.
- **Optional On-Device Packaging OCR (`CV-3`):** Implement lazy-loaded on-device label OCR (deferred per `CV-D34`) for products without GS1 2D barcodes containing batch/expiry dates.
- **Bundle Size Optimization:** Split heavy shared chunks (`dist/assets/index-*.js` is currently ~624 kB minified / ~160 kB gzipped) via additional route-level lazy imports.

---

## Contributing

1. Fork the repository and create a feature branch from `main`.
2. Add or update translation keys in **both** `src/locales/en.json` and `src/locales/hi.json` (hardcoded JSX text is blocked by ESLint `react/jsx-no-literals`).
3. Never modify existing files in `supabase/migrations/`; add new timestamped migrations instead and include corresponding `pgTAP` tests under `supabase/tests/`.
4. Verify `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` pass before opening a pull request.

## License

`[License not specified in repository — add a LICENSE file (e.g., MIT or Apache-2.0) to clarify usage rights.]`

## Authors & Contributors

- **Project Team / Maintainers:** `[Add maintainer names, roles, and contact links here]`
- **Observed Git Contributors:** `ParthSaxena11` (`saxenaparth`), `tahakaleemi007`
