# SUPPLY SARTHI — Technical Approach (Hackathon Submission)

> **One-line pitch:** SUPPLY SARTHI eliminates the visibility gap between **products, warehouses, inventory, and transportation** by unifying them into a single, role-aware, audit-backed platform — across web and Android.

---

## 1. Problem & Core Operational Philosophy

Warehouses storing high-value inventory frequently lose visibility because data is scattered across spreadsheets, paper registers, and disconnected tools. A manager struggles to confidently answer five fundamental questions:

1. **Where** exactly is a product stored? *(Warehouse → Zone → Aisle → Rack → Shelf → Bin)*
2. **How much** stock is genuinely available? *(On-hand vs. reserved vs. incoming vs. damaged/quarantined)*
3. **Which** products are approaching expiry? *(Batch-level tracking via decoupled expiry subsystem)*
4. **What condition** are stored products in? *(Normal, damaged, requires inspection, quarantined)*
5. **Where** is a shipment right now? *(Map-based tracking with explicit Live / Delayed / Stale / Offline freshness states)*

SUPPLY SARTHI models the entire operational lifecycle as **one connected chain of shared records**:

```mermaid
flowchart LR
  P[Product Master] --> R[Receiving Token]
  R --> I[Verified Stock Ledger]
  I --> L[Hierarchical Storage & Inspections]
  L --> D[Dispatch Request Token]
  D --> S[Shipment & Carrier]
  S --> T[Live Tracking & Freshness]
  T --> C[Delivery Confirmation]
```

**Design invariants:**
- Every stock change flows through an **immutable movement ledger** (`stock_movements`) rather than silent overwrites.
- Unverified scans or computer-vision detections **never silently mutate official inventory balances**.
- Product master data, batch data, and operational transactions are **strictly separated**.
- External subsystems (CV, expiry, sensors) communicate through **explicit integration boundaries**; missing live feeds are shown honestly rather than fabricated.

---

## 2. System Architecture

```mermaid
flowchart TB
  subgraph Clients["Clients (Single Codebase)"]
    Web["Web SPA (React 19 + Vite 8 + Tailwind v4)"]
    Android["Android APK (Capacitor 9.2)"]
    Scan["On-Device Scanner (zxing-wasm Worker)"]
    QRGen["Self-Contained QR Generator (node-qrcode)"]
  end

  subgraph Backend["Supabase Platform (PostgreSQL)"]
    Auth["Supabase Auth (JWT Sessions)"]
    RLS["Row Level Security + SECURITY DEFINER RPCs"]
    DB["Postgres Schema (14 Migrations)"]
    RT["Supabase Realtime (Org-Scoped Sync)"]
    Edge["Edge Functions (ingest-cv-event, ingest-expiry-status, ingest-location)"]
  end

  subgraph Subsystems["Decoupled External Subsystems"]
    CV["CV Microservice (cv_service/ — FastAPI Python)"]
    EXP["Expiry Monitoring Subsystem"]
  end

  Web --> Auth
  Web --> RLS
  Web --> RT
  Android --> Auth
  Android --> RLS
  Web --> Scan
  Web --> QRGen
  CV --> Edge
  EXP --> Edge
  Edge --> DB
  Auth --> RLS
  RLS --> DB
```

### Why this architecture works well for a hackathon **and** production
- **Single-codebase web + mobile:** One React + TypeScript codebase builds both the live web app and the Capacitor Android app.
- **Zero-server barcode/QR decoding:** `zxing-wasm` runs completely on-device inside a Web Worker, so scanning keeps working even in low-connectivity warehouses and offline demos.
- **Database-enforced security:** Business-critical rules and role checks live inside PostgreSQL RLS policies and `SECURITY DEFINER` RPCs — not just hidden UI buttons.
- **Independent subsystems:** Computer vision and expiry calculations stay cleanly isolated behind Supabase Edge Functions so teams can iterate on ML/CV without destabilizing core stock records.

---

## 3. Technology Stack

| Layer | Technology | Role & Why Chosen |
|---|---|---|
| **Frontend UI** | React `19.3`, TypeScript `5.9`, Vite `8.4` | Fast builds, strict typing (`tsc -b --noEmit`), lazy-loaded routes |
| **Styling & Design System** | Tailwind CSS `4.3`, CSS custom-property tokens | Consistent light/dark theming, responsive mobile-first layouts, accessible focus states |
| **Routing & State** | React Router `7.18`, TanStack Query `5.108` | URL-synced workspace tabs/drawers/filters, caching, optimistic-free stock mutations |
| **Visualization & Maps** | Recharts `3.11`, Leaflet `1.9` + React Leaflet `5.0` | KPI trends, warehouse occupancy charts, fleet map with freshness badges & accessible markers |
| **Internationalization** | `i18next` (`en` + `hi`) | Full English & Hindi support with automated key-parity tests and lint-enforced `jsx-no-literals` |
| **Scanning & QR** | `zxing-wasm` `^3.1.9`, `qrcode` (MIT) | On-device 1D/2D barcode + QR decoding in Web Worker; self-contained JSON QR PNG/SVG/print generation |
| **Backend & Database** | Supabase (PostgreSQL, Auth, Realtime, Edge Functions) | Multi-tenant org isolation, RLS, transactional RPCs, real-time invalidation |
| **CV Service** | Python FastAPI (`cv_service/`) | Decoupled detection, OCR, and barcode helper boundary |
| **Mobile Packaging** | Capacitor `9.2` (`@capacitor/android`) | Native Android APK from the production `dist/` bundle |
| **Testing & A11y** | Vitest `5.1`, Testing Library, Playwright `1.66`, `@axe-core/playwright`, pgTAP | Unit, component, DB RLS, E2E flow, and automated WCAG 2.2 AA checks |

---

## 4. Repository & Modular Code Structure

```text
supply-sarthi/
├── src/
│   ├── app/                  # Providers (Auth, Theme, WarehouseScope), Router, RouteGuards, Layouts
│   ├── components/
│   │   ├── demo/             # DemoControlsBar (visible ONLY in explicit Demo Login sessions)
│   │   ├── drawer/           # Shared EntityDrawer system (Product, Location, Shipment, Vehicle)
│   │   ├── feedback/         # ConfirmDialog, ErrorBoundary, StatusBadge, Loading/Empty/Error states
│   │   ├── forms/            # FormField wrapper with accessible labels & validation
│   │   ├── layout/           # WorkspaceLayout (URL-synced tabs + shared toolbar)
│   │   ├── maps/             # BaseMap & accessible Leaflet Marker layers
│   │   ├── navigation/       # CommandPalette (Ctrl/Cmd+K) & PageHeader
│   │   ├── tables/           # Responsive DataTable (cards on phone, table on desktop)
│   │   └── ui/               # Standardized primitives (Button, Card, Dialog, Badge, KpiCard, Tabs, Toast)
│   ├── features/
│   │   ├── capture/          # On-device scanner, handoff, QrGeneratorPanel, QrPayloadReviewCard
│   │   ├── dashboard/        # Role-specific dashboards (Admin, Manager, Inventory, Logistics)
│   │   ├── insights/         # Role-scoped reports (Inventory / Shipments / Operations) & Alerts
│   │   ├── inventory/        # StockOverview, DetectionsPage, ProductConditionsPanel
│   │   ├── locations/        # Locations hierarchy, Occupancy, LocationIntelligencePanel
│   │   ├── mobile/           # DriverTripPage (/m/driver)
│   │   ├── movements/        # Immutable stock movement ledger
│   │   ├── products/         # Product catalog & ProductDetailPage
│   │   ├── requests/         # Requests & Tokens workspace (Dispatch, Receiving, Shortage)
│   │   ├── settings/         # Organization/Branches, People, AuditLogs, Integrations, SystemHealth
│   │   ├── shipments/        # Shipments list/board, ShipmentDetailPage, Vehicles, LiveTracking
│   │   └── stock/            # Unified Stock workspace (Items, Locations, Conditions, Movements)
│   ├── hooks/                # useOrgRealtimeSync (per-instance channel isolation)
│   ├── lib/
│   │   ├── demo/             # In-memory durable-goods demo dataset & live simulators
│   │   ├── qr/               # Self-contained JSON QR schema, validator & catalog resolver
│   │   ├── supabase/         # Client setup & generated database.types.ts
│   │   ├── tracking/         # Freshness classification (live/delayed/stale/offline) & routing helpers
│   │   ├── permissions.ts    # Single centralized 4-role RBAC permission matrix
│   │   ├── i18n.ts           # English + Hindi initialization
│   │   └── errors.ts         # Human-readable error mapping
│   ├── locales/              # en.json, hi.json
│   └── services/             # Typed API/RPC layer (inventory, shipment, tracking, requests, audit, integrations)
├── supabase/
│   ├── migrations/           # 14 incremental, non-breaking SQL migrations
│   ├── functions/            # Edge Functions: ingest-cv-event, ingest-expiry-status, ingest-location
│   └── tests/                # 11 pgTAP database/RLS test suites
├── cv_service/               # Decoupled Python FastAPI CV microservice
├── e2e/                      # Playwright E2E + Axe AA + offline scanner + cross-device handoff tests
└── android/                  # Capacitor Android project
```

---

## 5. Four-Role RBAC & Security Architecture

Permissions are enforced at **four layers**: (1) UI visibility, (2) Route guards (`RoleGuard`), (3) centralized application helper (`hasPermission(role, permission)` — zero scattered role checks), and (4) PostgreSQL RLS + `SECURITY DEFINER` RPCs.

| Capability | Executive / Tech Admin (`admin`) | Manager (`warehouse_manager`) | Inventory Staff (`inventory_staff`) | Logistics Staff (`logistics_staff`) |
|---|---|---|---|---|
| **Dashboard** | Full + Health + Audit | Operations Command | Inventory Workspace | Logistics & Fleet |
| **Users, Roles, Org & Branches** | Full (Add/Edit/Branches/Defaults) | Operational oversight | No | No |
| **Technical Integrations & Health** | Full (metadata only, no secrets) | No | No | No |
| **Audit Logs** | Full org audit | Operational scope | **No** | **No** |
| **QR Label Generator** | **Full (PNG/SVG/Print)** | **Full (PNG/SVG/Print)** | **No** | **No** |
| **Products, Stock & Receiving** | Full | Full | Manage receive/transfer | Read-only context |
| **Adjustments / Reversals / CV Review** | Full | Full | No | No |
| **Locations & Manual Inspections** | Full | Full | Manage & inspect | Read-only context |
| **Shipments, Vehicles & Routes** | Full | Full | Read-only context | Manage |
| **Request Tokens** | All + Approve | All + Approve | Receiving & Shortage | Dispatch |
| **Reports** | All | All | Inventory reports | Logistics reports |

**Security protections:**
- API keys, `key_hash`, and secrets are **never exposed** in frontend interfaces or RPC responses (enforced in `get_integration_health_summary`).
- QR payloads are explicitly checked and **rejected** if they contain credential-like keys (`password`, `secret`, `token`, `api_key`, `authorization`).
- Real Supabase `admin` vs `warehouse_manager` vs staff roles are isolated via org-scoped RLS helpers (`is_org_member`, `has_org_role`).

---

## 6. Key Innovations & Technical Subsystems

### A. Operational Requests & Tokens (`/requests`)
Every cross-department request creates a persistent, traceable token (`REQ-DSP-*`, `REQ-RCV-*`, `REQ-SHRT-*`) with priority, status lifecycle, comments, and an immutable activity timeline:
- **Dispatch Tokens:** Progressive forms (request details first; carrier, vehicle, tracking reference added later).
- **Receiving Tokens:** Preserves **partial receipts** (e.g., 80 received / 100 expected + damaged count) instead of falsely closing orders as complete.
- **Shortage Tokens:** Prevents duplicate open shortage tokens for the same SKU.
- **Approvals:** Manager & Admin can `Approve`, `Request Clarification`, or `Reject` with recorded comments.

### B. Location Intelligence & Storage Conditions
- Hierarchical location tracking (`Warehouse → Zone → Aisle → Rack → Shelf → Bin`) with occupancy bars.
- Product-level storage requirement profiles (temperature range, humidity, fragility, handling notes).
- **Manual condition inspections** explicitly labeled `Manual Observation` with compatibility checks (`Suitable`, `Unsuitable / Attention`, `No reading`). Locations without recent readings never appear falsely "healthy."

### C. Self-Contained JSON QR System (Zero GS1 Complexity)
Instead of relying on external GS1 registries or paid APIs, SUPPLY SARTHI uses a **versioned, self-contained JSON QR format**:

```json
{
  "format": "supply-sarthi-product",
  "version": 1,
  "product": {
    "name": "Wooden Building Blocks Set",
    "sku": "SKU-TOYS-01",
    "brand": "KiddoCraft",
    "category": "Toys & Games",
    "unit": "unit",
    "storage": {
      "min_temperature": 10,
      "max_temperature": 35,
      "handling_instructions": "Keep dry"
    }
  },
  "batch": {
    "batch_number": "B-TOYS-2701",
    "manufacturing_date": "2026-12-01"
  }
}
```

- **Strict validation & duplicate prevention:** Every scan validates format, version, data types, ISO dates, and forbidden keys, then resolves against the internal catalog into one of three workflows:
  1. `new_product` → pre-filled registration review
  2. `known_product_new_batch` → attach new batch without duplicating the product
  3. `existing_product_and_batch` → operational actions (Receive / View / Inspect)
- **Strict generation RBAC:** Only **Admin** and **Manager** can access the QR Generator (`qr:generate` + `log_qr_label_generation` RPC).

### D. Unified Information Architecture & Cross-Linking
- **7 focused primary navigation items** (Home, Stock, Shipments, Requests, Scan, Insights, Settings) — replacing a fragmented 20+ item sidebar.
- **Shared Entity Drawer** (`?drawer=product:ID`, `?drawer=shipment:ID`, etc.) preserves list scroll, filters, and context across the app.
- **URL-synced state** so tabs, filters, warehouse scope, and open drawers are all shareable links.
- **Live Tracking Freshness:** Clearly differentiates `live`, `delayed`, `stale`, and `offline` coordinates; simulated GPS stays transparently labeled.

### E. Dual-Mode Demo Strategy for Judges
- Production users sign in with real Supabase Auth and hit PostgreSQL + RLS.
- Judges can click the subtle **`Demo login`** button on `/login` to enter an isolated in-memory demo workspace featuring **durable packaged goods** (Toys, Tyres, Study Tables, Insulated Steel Bottles) with:
  - **1-click 4-role pill switcher** (`Admin` / `Manager` / `Inventory` / `Logistics`)
  - **Live "Simulate It" controls** (GPS Ping, +50 Stock Receipt, Condition Alert, Shipment Advance)
  - **Form Pre-fill buttons** across key workflows

---

## 7. Data Integrity & Concurrency Design

- **Immutable ledger:** `stock_movements` records every receipt, transfer, adjustment, damage, dispatch, and reversal with `operation_id` idempotency keys.
- **Transactional RPCs:** Stock-changing operations execute inside PostgreSQL functions to prevent partial updates and race conditions.
- **Realtime safety:** `useOrgRealtimeSync` scopes each channel with React `useId()` and debounces invalidations (`300ms`), preventing duplicate-channel crashes when multiple panels mount simultaneously.
- **Partial receipt preservation:** Receiving tracks expected, actual, and damaged quantities separately so variances remain auditable.

---

## 8. Quality, Testing & Accessibility

Every feature change is gated by a full automated verification pipeline:

| Check | Tool | Verified Result |
|---|---|---|
| Type safety | `tsc -b --noEmit` | Passing (`0` errors) |
| Linting & i18n discipline | `eslint .` (`react/jsx-no-literals` + hooks rules) | Passing (`0` errors, `0` warnings) |
| Unit & Component Tests | Vitest + Testing Library | `26` test files, `86` tests passing |
| Production Build | `vite build` (code-split chunks) | Passing |
| E2E, Redirects & Offline Scan | Playwright (`chromium`) | `8` specs passing (incl. offline 4-symbol decode & cross-device handoff) |
| Accessibility | `@axe-core/playwright` (`wcag2a`, `wcag2aa`) | `0` critical/serious violations across all `13` routes |
| Database / RLS Tests | pgTAP (`supabase/tests/*.sql`) | `11` SQL test files written *(requires local Supabase Docker to execute)* |

---

## 9. Deployment & Future Roadmap

- **Web:** Hosted on Vercel with environment-injected Supabase URL/anon key.
- **Android:** Built with Capacitor into a native APK (`android/`), reusing the exact production web bundle.
- **Natural Next Steps:**
  1. Apply latest migrations (`000012`–`000014`) to the remote Supabase project and run pgTAP suite in CI.
  2. Connect live IoT temperature/humidity sensors to `location_inspections` (`source = 'sensor'`).
  3. Add server-side user invitation Edge Function for live non-demo member onboarding.
  4. Integrate Taha's live CV & Expiry microservices into production Edge Function endpoints using scoped `integration_clients`.
  5. Add purchase-order / ERP webhook adapters to connect approved Shortage Tokens straight to supplier procurement.
