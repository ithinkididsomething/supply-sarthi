# SUPPLY SARTHI

**SUPPLY SARTHI** is a multi-tenant smart warehouse, inventory, and logistics operations web application built with React, TypeScript, Tailwind CSS, and Supabase (PostgreSQL, Auth, Row Level Security, Realtime, and Edge Functions).

---

## Key Capabilities

- **Multi-Tenant Organization & RBAC**
  - Organization onboarding and workspace isolation enforced at the PostgreSQL Row Level Security (RLS) layer.
  - Five role tiers (`admin`, `warehouse_manager`, `inventory_staff`, `logistics_staff`, `viewer`) with server-side permission checks and last-admin protection.
- **Warehouse & Storage Hierarchy**
  - Multi-warehouse management with geographic coordinates and hierarchical storage locations (`zone` → `aisle` → `rack` → `shelf` → `bin`) protected against cycles and cross-warehouse links.
  - Real-time location capacity and utilization views.
- **Inventory & Immutable Stock Ledger**
  - Product catalog, SKU/barcode indexing, batch & expiry tracking, and incoming expected receipts.
  - Transactional stock operations (`receive`, `transfer`, `adjust`, `reverse`) with deterministic row locking (`FOR UPDATE`), `operation_id` idempotency, and an immutable `stock_movements` ledger.
- **Logistics, Dispatch & Live Tracking**
  - Vehicle fleet management and shipment lifecycle state machine (`Draft` → `Ready` → `Assigned` → `Dispatched` → `In Transit` → `Delivered` / `Delivery Failed` / `Cancelled`) with stock reservation and dispatch deduction.
  - Interactive Leaflet fleet tracking with separated current/history location telemetry, freshness indicators (`Live` / `Delayed` / `Stale` / `Offline`), and explicit simulated-GPS labeling.
- **Localization & Enterprise UI**
  - English (`en`) and Hindi (`hi`) interface support via `i18next` with zero hardcoded UI strings.
  - Reusable server-paginated `DataTable`, semantic status badges, and scoped error handling.
- **Reliable Auth Context, Realtime Sync & Cross-Device Scan Handoff**
  - Single-round-trip `get_my_context()` auth hydration with explicit `loading | ready | error` status, per-user SWR cache, retry/backoff, and pending/suspended membership notices (prevents spurious `/onboarding` redirects).
  - Centralized `useOrgRealtimeSync(orgId)` across 11 operational tables with 300 ms debouncing, reconnect recovery, and a live header status indicator (`Live` / `Reconnecting` / `Offline`).
  - On-device barcode scan handoff (`This phone` | `<Desktop>` | `Both`) powered by Supabase Realtime Presence (metadata only) and durable `scan_handoffs` with live draft mirroring, 10-minute expiry, and first-writer-wins submission (zero images stored, CV-D33).

---

## Tech Stack

- **Frontend:** React 19, TypeScript (`strict`, `noUncheckedIndexedAccess`), Vite, Tailwind CSS v4, TanStack Query, React Router, `i18next`, Leaflet / `react-leaflet`, Recharts, Lucide Icons
- **Backend & Database:** Supabase (PostgreSQL, Auth, Realtime, Storage, Edge Functions, RLS)
- **Testing & Quality:** Vitest, Testing Library, `pgTAP` (`supabase test db`), Playwright, ESLint (`react/jsx-no-literals`), Prettier

---

## Local Development

### Prerequisites

- **Node.js** 24+
- **Docker Desktop** (running)
- **Supabase CLI**

### Setup & Run

```bash
# 1. Install dependencies
npm install

# 2. Start the local Supabase stack (Postgres, Auth, Realtime, Storage)
npm run db:start

# 3. Configure local environment variables
cp .env.example .env
# Copy the local ANON_KEY printed by `supabase status` into .env

# 4. Start the Vite development server
npm run dev
```

### Local Demo Accounts (`supabase/seed.sql`)

All local seed accounts use password `DemoPass123!` (local Docker development only):

| Email | Organization | Role |
|---|---|---|
| `admin@alpha.local` | Supply Sarthi Alpha | `admin` |
| `manager@alpha.local` | Supply Sarthi Alpha | `warehouse_manager` |
| `inventory@alpha.local` | Supply Sarthi Alpha | `inventory_staff` |
| `logistics@alpha.local` | Supply Sarthi Alpha | `logistics_staff` |
| `viewer@alpha.local` | Supply Sarthi Alpha | `viewer` |
| `admin@beta.local` | Supply Sarthi Beta | `admin` |

---

## Verification & Scripts

```bash
npm run typecheck    # TypeScript strict check
npm run lint         # ESLint (including react/jsx-no-literals)
npm run test         # Vitest unit & component tests
npm run build        # Production build
npm run db:reset     # Reset local DB, apply migrations & seed.sql
npm run test:db      # Run pgTAP database & RLS tests
npm run db:types     # Regenerate TypeScript types from local Postgres

# Full quality gate (typecheck, lint, unit tests, build, DB reset, pgTAP, RLS audit, secret scan)
VERIFY_REQUIRE_DB=1 bash scripts/verify.sh
```

---

## Camera & HTTPS Setup (On-Device Barcode Scanner — No Server Needed)

The barcode/2D scanner (`/inventory/scan`) runs **100% on the user's device** inside a lazy-loaded Web Worker (`native` `BarcodeDetector` when all 12 formats are supported, else locally bundled `zxing-wasm@3.1.9` reader WASM). **The scanner does NOT need `cv_service/` running** — it makes zero server/cloud decode requests and stores no images (`cv_scans.storage_path = null`). Only Supabase is used after a decode for product lookup, prefilled product creation, and queuing `pending_review` events.

- **Laptop (`http://localhost:5173`):** treated as a secure context by Chrome, Edge, and Firefox — live webcam scanning works directly with just `npm run dev`.
- **Phone on Wi-Fi (`http://<laptop-ip>:5173`):** browsers block `getUserMedia()` on plain HTTP. The page shows a clear notice and keeps **Take photo (Camera)** / **Upload photo (on-device)** and always-visible manual entry working completely in-browser.
- **Phone with live continuous camera:** requires **HTTPS** (e.g., `cloudflared tunnel --url http://localhost:5173` or a locally trusted `mkcert` certificate kept outside git). Append `?cv_debug=1` (or set `VITE_CV_SCANNER_DEBUG=true`) to show resolution, FPS, engine, format, decode time, stage, and idle/burst mode.
- **Full guide & troubleshooting:** [`docs/MOBILE_TEST_GUIDE.md`](docs/MOBILE_TEST_GUIDE.md).

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [API Contracts](docs/API_CONTRACTS.md)
- [Authentication & Security](docs/AUTHENTICATION_AND_SECURITY.md)
- [Tracking Architecture](docs/TRACKING_ARCHITECTURE.md)
- [Integration Contracts](docs/INTEGRATION_CONTRACTS.md)
- [Testing Strategy](docs/TESTING.md)
- [Implementation Plan](docs/IMPLEMENTATION_PLAN.md)
- [Changelog](docs/CHANGELOG.md)
- [Releasing Android APKs](docs/RELEASING.md)
- [Information Architecture (After)](docs/ui/IA_AFTER.md)
- [Feature Parity Map](docs/ui/PARITY.md)

---

## Install the Android app

1. Open the [latest GitHub Release](../../releases/latest) and download `supply-sarthi-vX.Y.Z.apk` (and optionally `supply-sarthi-vX.Y.Z.apk.sha256`).
2. Verify the download checksum before installing:
   ```bash
   sha256sum -c supply-sarthi-vX.Y.Z.apk.sha256
   ```
3. On your Android device, open the downloaded `.apk` and allow **"Install unknown apps"** for your browser or file manager when prompted.
4. **Updates:** To update later, download the newer signed `.apk` from Releases and install it directly over the existing app (all official releases share the same signing key, so your session and local state stay intact).
5. **Unconfigured build note:** If a build was compiled without `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` repository variables, the app opens cleanly to a **"Not connected to a server"** screen instead of crashing. Official tagged releases include the configured backend URL.
