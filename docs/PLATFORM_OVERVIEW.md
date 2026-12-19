# SUPPLY SARTHI — Platform Architecture & Operations Guide

> **Quick reference** covering how the platform works, organizational roles, token approvals, scanner/QR flows, alerts & Android notifications, tech stack, database design, APIs, and releases.  
> Current HEAD: `b134ad2` · Latest Android APK release: `v0.2.1` (next: `v0.2.2` includes all updates below).

---

## 1. How the Platform Works (End-to-End)

Supply Sarthi connects **products, warehouses, storage locations, stock movements, and transportation** into one unified operational system:

```text
PRODUCT / QR LABEL → SCANNER (RECEIVE) → INVENTORY & LOCATION → SHELF-LIFE / CONDITION MONITORING
                                               ↓
        REQUEST TOKEN (LOGISTICS / STAFF) → MANAGER REVIEW → EXECUTIVE APPROVAL
                                               ↓
               CREATE SHIPMENT → DISPATCH & VEHICLE / CARRIER → LIVE TRACKING → DELIVERY
```

Core operational guarantees:
- **No blind overwrites:** Every stock change creates a traceable movement record.
- **No disconnected modules:** Stock, Shipments, Requests/Tokens, Scanner, and Insights share canonical entities and URL-linked drawers (`?drawer=product:<id>`, `?drawer=shipment:<id>`).
- **One place per job:** 6 primary navigation items (`Home`, `Stock`, `Shipments`, `Scan`, `Requests`, `Insights`), plus `Settings` in the user menu.
- **Offline-capable scanning:** Barcodes and QR codes decode on-device without a backend server.

---

## 2. Organizational Structure & 4-Role RBAC

All UI visibility, routes, actions, and Supabase RLS policies derive from a single centralized permission matrix (`src/lib/permissions.ts`).

| Capability | Executive / Technical Admin (`admin`) | Manager (`warehouse_manager`) | Inventory Staff (`inventory_staff`) | Logistics Staff (`logistics_staff`) |
| --- | :---: | :---: | :---: | :---: |
| **Default Dashboard** | Manufacturers & Token Approvals | Operations Command Center (Demo default) | Inventory Workspace | Logistics & Fleet Workspace |
| **Products & Stock** | Full | Full | Manage | Read-only context |
| **Warehouses & Locations** | Full | Full | Manage | Read-only context |
| **Scan to Receive** | Full | Full | Manage | — |
| **QR Label Generator** | Yes | Yes | — | Yes |
| **Shipments, Vehicles & Live Map** | Full | Full | Read-only context | Manage |
| **Raise Tokens** | All | All | Receiving & Shortage | Dispatch (Sent / Accepted) |
| **Approve Tokens** | Final Sign-off | Review & Escalate | — | — |
| **Reports & Alerts** | All | Operational | Inventory | Logistics |
| **Users, Branches & Tech Settings** | Full | Operational scope | — | — |
| **Audit Logs** | Full | Operational | — | — |

Demo Mode includes a **compact floating `Sparkles` icon button** (bottom-right) that opens a popover with 1-click role switching (`Admin`, `Manager`, `Inventory`, `Logistics`) and quick shortcuts (`Scan / QR`, `Create QR`, `New Shipment`, `Reset Data`).

---

## 3. Token Approval & Shipment Integration

Instead of informal messages, operational requests use persistent, trackable tokens with comments, activity timelines, and status transitions (`src/services/requests.service.ts`).

### 3-Stage Dispatch Flow (`Logistics → Manager → Executive`)
1. **Logistics Submitted (`submitted`):** Logistics Staff fills out a shipment form or uses the quick **Raise Shipment Accepted / Sent** panel on the Logistics Dashboard.
2. **Manager Review (`under_review`):** Manager reviews stock availability, carrier/vehicle details, and approves/escalates to Executive.
3. **Executive Sign-Off (`approved` / `rejected`):** Appears in **Pending Token Approvals** on the Executive Dashboard alongside **Inventory Across Manufacturers**.
   - Updates replace token objects immutably so the queue refreshes instantly and broadcasts to other tabs/devices.

### Token Categories & Direct Connections
| Category | Raised By | Workflow Integration |
| --- | --- | --- |
| **Dispatch (`REQ-DSP-*`)** | Logistics / Manager | Approved dispatch tokens include a **Create Shipment** button that opens `/shipments?action=new&fromToken=<id>&dest=...&carrier=...&qty=...` pre-filled. |
| **Receiving (`REQ-RCV-*`)** | Inventory / Manager | Supports **partial receipts** (preserving expected vs actual + damaged variance) and links directly to **Scan to Receive** (`/scan?token=<id>`). |
| **Shortage (`REQ-SHRT-*`)** | Inventory / Manager | Includes a **duplicate guard** preventing multiple open shortage tokens for the same SKU. |

---

## 4. Scanner, QR System & Cross-Device Sync

### On-Device Scanner (`src/features/capture/`)
- **Engine:** `zxing-wasm` running inside a dedicated Web Worker (`scanner.worker.ts`) — **100% offline, zero Python/CV backend**. (The legacy unused `cv_service/` Python folder has been removed.)
- **Supported formats:** EAN-13, EAN-8, UPC-A, UPC-E, Code 128, Code 39, Code 93, ITF, QR Code, DataMatrix, PDF417, Aztec.
- **Framing area:** Generous **`94% × 94%`** crop/overlay (`min-h-[65vh]` mobile fullscreen, `min-h-[24rem]` inline) designed for close-range and shaky-hand scanning.
- **Input methods:** Live camera, torch toggle, photo upload, and drag-and-drop image decoding.

### Self-Contained JSON QR (`supply-sarthi-product` v1)
- Generated via `qrcode` in `/scan?tab=qr` (**Executive, Manager, and Logistics** roles; includes a **`Pre-fill demo`** button in Demo Mode).
- Encodes product name, SKU, barcode, brand, category, description, unit, reorder level, storage rules, and optional batch/manufacturing/expiry dates (**zero secrets or credentials**).
- **Auto-Add on Scan:** Scanning a valid QR automatically calls `autoAddQrPayload()` (`src/lib/qr/autoAddQrProduct.ts`):
  - Adds the new product (and optional batch) directly to the active catalog and creates a matching inventory overview row so it appears **immediately in Stock → Items and Dashboard KPIs**.
  - Opens a **confirmation popup (`ScanConfirmDialog`)** showing database details + the **last 25 scanned items** with a per-row **Delete** button that removes the entry from both history and the database.

### Unified Detections Tab (`/scan?tab=detections`)
Consolidates three views on one page:
1. **Recent Scans & Corrections** (`RecentScansCorrectionsPanel`) — on-device scan statuses (`Approved` / `Corrected` / `Pending Review`).
2. **Detect History** (`DetectHistoryPanel`) — persistent `localStorage` log of last 25 detections (local + linked device).
3. **CV Detections Queue** (`DetectionsPage`) — pending detection approvals.

### Cross-Device Sync Code (`Device Link`)
- Compact, **collapsible single-line bar** at the top of the **Scan** tab (`DeviceLinkCard.tsx`).
- Uses Supabase Realtime **Broadcast** (`sync-room:<CODE>`), so **any two devices** can stream detections live — same account, different accounts, or Demo Mode.

---

## 5. Shelf-Life Tracking, Alerts & Android Notifications

- **Shelf-Life Classifier (`src/lib/inventory/shelfLife.ts`):**
  - `no_expiry` — durable packaged goods (toys, tyres, furniture, steel racking).
  - `expired` (≤ 0 days) — quarantined immediately + replacement token prompt.
  - `critical` (1–7 days) — urgent FEFO dispatch reminder.
  - `warning` (8–30 days) — clearance/rotation review.
  - `soon` (31–60 days) — scheduled check.
  - `healthy` (> 60 days) — routine monitoring.
- **Smart Reminders Card (`SmartExpiryRemindersCard.tsx`):** Filterable progress bars & one-click actions on Executive and Inventory workspaces.
- **Human-Readable Alerts (`AlertsPage.tsx`):** All alert types (`Low Stock`, `Expired Batch`, `Expiring Soon (≤7d)`, `Delivery Failed`, etc.) and severities render via EN/HI i18n with a title-case fallback.
- **Native Android Notifications (`@capacitor/local-notifications@9.0.1`):**
  - Permission declared in `android/app/src/main/AndroidManifest.xml` (`POST_NOTIFICATIONS`).
  - Channel: `supply-sarthi-alerts` (high importance, vibration).
  - Works **offline without Firebase/FCM keys** on Android APK, with Web `Notification` API fallback on desktop browsers.
  - Deduplicates per alert (`localStorage`) and caps bursts at 3 per batch.
  - Users can tap **Enable Device Alerts** and **Test Notification** directly on `/insights?tab=alerts`.

---

## 6. Tech Stack & Repository Structure

| Layer | Technology |
| --- | --- |
| **Frontend** | React 19, TypeScript 5.9, Vite 8, Tailwind CSS 4 |
| **State & Routing** | TanStack Query v5, React Router v7 |
| **UI & Charts** | Lucide icons, Recharts, Leaflet / React-Leaflet |
| **Scanning & QR** | `zxing-wasm` (Web Worker), `qrcode` |
| **i18n** | `i18next` (`en` + `hi`, strict `react/jsx-no-literals` lint rule) |
| **Mobile** | Capacitor 9 (`@capacitor/android`, `@capacitor/local-notifications`) |
| **Backend** | Supabase (PostgreSQL, Auth, Realtime Broadcast, RLS, RPCs) |
| **Testing** | Vitest + Testing Library (27 files / 87 tests), Playwright + `@axe-core/playwright` (8 E2E tests) |

```text
src/
├── app/                 # AuthProvider (Demo default: Manager), router, layouts
├── components/
│   ├── demo/            # Compact floating DemoControlsBar icon + popover
│   ├── drawer/          # Shared EntityDrawer (product/location/shipment/vehicle)
│   ├── inventory/       # SmartExpiryRemindersCard
│   ├── layout/          # WorkspaceLayout, URL-synced tabs
│   ├── maps/            # Leaflet BaseMap & freshness-colored VehicleMarker
│   └── ui/              # Design system primitives (tokens, Button, Card, Dialog, Toast)
├── features/
│   ├── alerts/          # AlertsPage w/ i18n formatting & Android notification controls
│   ├── capture/         # Scanner, QrGeneratorPanel, DeviceLinkCard, ScanConfirmDialog, Detections
│   ├── dashboard/       # RoleDashboards, ExecutiveApprovalsPanel, LogisticsWorkflowPanel
│   ├── requests/        # RequestsWorkspacePage (Dispatch / Receiving / Shortage tokens)
│   ├── shipments/       # ShipmentsWorkspacePage & ShipmentsPage (internal/external carrier)
│   └── stock/           # StockOverviewPage (Scan-only receiving), Locations, Movements
├── hooks/               # useDemoDbSync, useDeviceSyncRoom, useOrgRealtimeSync, useAlertNotifications
├── lib/
│   ├── demo/            # hackathonData.ts (32 products), demoStore.ts (v3 persistent DB)
│   ├── inventory/       # shelfLife.ts & inferManufacturer
│   ├── notifications/   # alertNotifier.ts (Android LocalNotifications + Web fallback)
│   ├── qr/              # productQrSchema.ts, autoAddQrProduct.ts, detectHistory.ts
│   └── permissions.ts   # Centralized 4-role RBAC matrix
└── services/            # inventory, shipment, warehouse, analytics, requests, audit, integrations
```

---

## 7. Database Architecture & Active Demo Mode DB

### Core Supabase Tables (Production)
- **Identity & Org:** `organizations`, `profiles`, `organization_memberships`, `invitations`
- **Inventory & Locations:** `warehouses`, `locations` (hierarchical: zone/rack/shelf/bin), `products`, `batches`, `stock_balances`, `stock_movements` (immutable ledger), `product_conditions`, `batch_expiry_statuses`
- **Logistics & Tracking:** `vehicles`, `shipments`, `shipment_items`, `shipment_status_history`, `vehicle_locations`
- **Workflows & Governance:** `operational_requests`, `request_comments`, `request_activity`, `cv_scans`, `cv_events`, `audit_logs`

### Active Persistent Demo Database (`src/lib/demo/demoStore.ts`)
Built so Demo Mode behaves like a live database for hackathon judging:
- **Storage key:** `supply-sarthi:demo-db:v3` in `localStorage`.
- **Realtime cross-device sync:** Broadcasts state snapshots across tabs (`storage` + `CustomEvent`) and across devices via Supabase Realtime Broadcast (`demo-db-sync:global`).
- **Dynamic analytics:** KPIs, Stock by Warehouse, Low Stock, Shipment Counts, and Location Occupancy compute dynamically from the live Demo DB.
- **Included seed dataset (32 products):**
  - **10 manufacturers:** `KiddoCraft`, `GripMax Tyres`, `DeskForge`, `HydroPeak`, `VoltEdge`, `BondPro`, `MedSafe`, `AeroCrate`, `SteelLine`, `LumenGrid`.
  - **3 hubs / 8 locations:**
    - Delhi NCR (`wh-del`): `DEL-RACK-A1`, `DEL-SHELF-A3`, `DEL-ZONE-A2`
    - Mumbai Port (`wh-mum`): `MUM-PORT-B2`, `MUM-BIN-B4`, `MUM-QUAR-Q1` (quarantine)
    - Bengaluru (`wh-blr`): `BLR-SHELF-C1`, `BLR-BIN-C2`
  - **Edge cases covered:** durable non-expiring stock, out-of-stock (`SKU-WHEL-14`), low-stock items, expired & quarantined batches (`SKU-ADHV-06`, `SKU-SEAL-28`), critical ≤7d (`SKU-VOLT-05`, `SKU-MEDK-30`), warning ≤30d (`SKU-VOLT-24`, `SKU-MEDK-07`), soon ≤60d (`SKU-TAPE-20`), healthy shelf-life (165–420d), and condition states (`normal`, `requires_inspection`, `damaged`, `quarantined`).

---

## 8. API & Service Boundaries

| Boundary | Responsibility |
| --- | --- |
| **Supabase PostgREST** | CRUD for products, batches, warehouses, locations, vehicles, shipments, requests, and audit logs protected by RLS. |
| **Supabase RPCs** | Transactional stock movements (`stock_movements_page`, `receive_stock`, `transfer_stock`), analytics (`dashboard_kpis`), and QR audit logging (`log_qr_label_generation`). |
| **Supabase Realtime** | `postgres_changes` for authenticated orgs (`useOrgRealtimeSync`) + Broadcast channels for **Device Link** (`sync-room:<CODE>`) and **Demo DB Sync** (`demo-db-sync:global`). |
| **On-Device Web Worker** | Zero-network barcode/QR decoding via `zxing-wasm`. |
| **Native Capacitor Bridge** | `@capacitor/local-notifications` for Android alerts, `navigator.vibrate` + Web Audio for scan feedback. |

---

## 9. Security, Viewport & Release Pipeline

- **Mobile WebView viewport:** `width=device-width, initial-scale=1.0, maximum-scale=1.0, viewport-fit=cover` with `max-width: 100%; overflow-x: clip` to prevent Android desktop-mode zoom-out.
- **Android Manifest hardening:** `allowBackup="false"`, `usesCleartextTraffic="false"`, network security config, minimal permissions (`INTERNET`, `CAMERA`, `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `VIBRATE`, `POST_NOTIFICATIONS`).
- **Signed APK CI (`.github/workflows/release-apk.yml`):**
  - Triggered by pushing annotated tags matching `v*`.
  - Runs `typecheck`, `lint`, `test`, `vite build`, `npx cap sync android`, and Gradle `assembleRelease` signed via GitHub Actions secrets (`ANDROID_KEYSTORE_*`).
  - Publishes `supply-sarthi-<tag>.apk` + `.sha256` to GitHub Releases.
  - Zero secrets or keystores are committed to git.
