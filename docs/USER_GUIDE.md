# SUPPLY SARTHI — Comprehensive User & Operations Guide

**Live Production Site:** https://supply-sarthi-alpha.vercel.app  
**Backend (Supabase):** `https://wrobyyqkpecwxfawdbvo.supabase.co`

---

## 1. Accounts, Logins & Passwords

### A. Live Production (`https://supply-sarthi-alpha.vercel.app`)
The live production database starts **clean with no pre-seeded users** so real tenant data is isolated from demo data:
1. Open **`https://supply-sarthi-alpha.vercel.app/signup`** and create an account with your email and password.
2. After signing in, you are routed to **`/onboarding`** to create your organization (you are automatically assigned the `admin` role for that organization).
3. Use **`/settings/users`** (Admin only) to manage member roles and active/disabled status.
4. Password recovery is available at **`/reset-password`**.

### B. Local Development Demo Accounts (`supabase/seed.sql`)
When running locally against Docker Supabase (`npm run db:start` + `npm run dev`), `supabase/seed.sql` seeds **2 isolated organizations** and **6 demo accounts** (all sharing password **`DemoPass123!`**):

| Organization | Email | Password | Role | Name |
|---|---|---|---|---|
| **Supply Sarthi Alpha** (`org-alpha`) | `admin@alpha.local` | `DemoPass123!` | `admin` | Aarav Admin |
| **Supply Sarthi Alpha** (`org-alpha`) | `manager@alpha.local` | `DemoPass123!` | `warehouse_manager` | Maya Manager |
| **Supply Sarthi Alpha** (`org-alpha`) | `inventory@alpha.local` | `DemoPass123!` | `inventory_staff` | Ishaan Inventory |
| **Supply Sarthi Alpha** (`org-alpha`) | `logistics@alpha.local` | `DemoPass123!` | `logistics_staff` | Lakshmi Logistics |
| **Supply Sarthi Alpha** (`org-alpha`) | `viewer@alpha.local` | `DemoPass123!` | `viewer` | Vikram Viewer |
| **Supply Sarthi Beta** (`org-beta`) | `admin@beta.local` | `DemoPass123!` | `admin` | Bhavna Beta Admin |

> **Multi-Tenant Isolation:** Users in `Supply Sarthi Alpha` cannot view or modify data belonging to `Supply Sarthi Beta` (enforced via PostgreSQL Row-Level Security).

---

## 2. Roles & Permissions

| Role | Capabilities |
|---|---|
| **`admin`** | Full access across dashboard, inventory, warehouses, logistics, tracking, alerts, reports, organization settings, user/role management, and audit logs. |
| **`warehouse_manager`** | Dashboard, inventory read/write (including stock adjustments and movement reversals), warehouse/location management, logistics/tracking, alerts, reports, user list (read), and audit logs. |
| **`inventory_staff`** | Dashboard, inventory read/write (products, batches, stock receipts, transfers), warehouse read, alerts. |
| **`logistics_staff`** | Dashboard, inventory read, warehouse read, logistics read/write (vehicles, shipments, dispatch, status transitions, live tracking), alerts. |
| **`viewer`** | Read-only access to dashboard, inventory, warehouses, logistics/tracking, alerts, and reports (all write/admin actions are blocked in UI and at the database RLS/RPC level). |

---

## 3. Complete Feature & Page Guide

### 1. Overview Dashboard (`/`)
- **KPI Cards:** Total active products, total units on hand, available units, incoming units, outgoing/reserved units, active shipments, active vehicles, and 24-hour movements.
- **Charts:** Stock by Warehouse bar chart and 14-day Movement Trend (receipts, dispatches, transfers).
- **Operational Panels:** Low-stock products list (`<= reorder_level`) and Fleet Mini-Map.
- **Global Search & Language Toggle:** Search products, shipments, or storage locations from the top bar (`global_search`), and switch between **English (`EN`)** and **Hindi (`HI`)**.

### 2. Inventory & Warehouse Management
- **All Products (`/inventory/products`):** Create/manage SKUs, categories, units of measurement, barcodes, and reorder levels.
- **Product Detail (`/inventory/products/:id`):** View product stock across locations, movement history, related shipments, and external **Expiry** status (`batch_expiry_status`).
- **Stock Overview (`/inventory/stock`):** Real-time on-hand, reserved, available, and incoming quantities by warehouse, location, product, and batch. Execute transactional **Receive**, **Transfer**, and **Adjust** operations.
- **Stock Movements (`/inventory/movements`):** Immutable, append-only ledger (`stock_movements`) with filters, pagination, and manager/admin **Reversal** (`correction` entries).
- **CV Detections Queue (`/inventory/detections`):** Human-in-the-loop review queue for computer-vision inbound/outbound detections (`CV_AUTO_APPROVE = false`). Operators/managers review pending or low-confidence detections and **Approve** (posts to `receive_stock` or `adjust_stock`) or **Reject**.
- **Warehouses (`/warehouse/overview`), Storage Locations (`/warehouse/locations`), Location Occupancy (`/warehouse/occupancy`):** Manage warehouses, cycle-free hierarchical bins/zones/racks (`zone` -> `aisle` -> `rack` -> `shelf` -> `bin`), and capacity utilization percentages.

### 3. Logistics, Dispatch & Live Tracking
- **Vehicles (`/logistics/vehicles`):** Register fleet vehicles with capacity and operational status (`available`, `assigned`, `in_transit`, `maintenance`, `inactive`).
- **Shipments (`/logistics/shipments`, `/logistics/dispatch`, `/logistics/shipments/:id`):**
  1. **Create Draft:** Select source warehouse and destination address/coordinates.
  2. **Add Items:** Attach products, batches, and quantities.
  3. **Mark Ready:** Atomically reserves stock (`quantity_reserved`) across warehouse locations.
  4. **Assign Vehicle:** Assigns an available vehicle within capacity limits.
  5. **Dispatch:** Atomically deducts `quantity_on_hand` and `quantity_reserved` and writes immutable `dispatch` movements.
  6. **Track & Complete:** Transition through `in_transit` -> `delivered` (or `delivery_failed` -> `in_transit` retry), or `cancel_shipment` (before dispatch) to release reservations.
- **Live Tracking (`/logistics/tracking`):** Interactive Leaflet map showing warehouses, active vehicles, destinations, route polylines, freshness indicators, history playback, Realtime updates with polling fallback, and a non-dismissable **`SIMULATED`** badge whenever simulated telemetry is active.

### 4. Alerts, Reports & Settings
- **Alerts (`/alerts`):** Unified feed of low-stock items, failed deliveries, stale active vehicles (>5 min without telemetry), pending/invalid CV detections, and expiring/expired batches.
- **Reports (`/reports`):** Operational summaries with capped CSV export.
- **Organization Settings (`/settings/organization`):** Rename organization (Admin only).
- **User Management (`/settings/users`):** Manage member roles and active/disabled status with last-admin protection (Admin only).

---

## 4. External Edge Function Endpoints
Hosted on Supabase (`https://wrobyyqkpecwxfawdbvo.supabase.co/functions/v1/`):
- `POST /ingest-location` — GPS/mobile/simulated vehicle telemetry (`x-device-token` or JWT, 30 req/min/vehicle rate limit).
- `POST /ingest-cv-event` — External CV detection webhook (`x-integration-key` or JWT, idempotent by `event_id`).
- `POST /ingest-expiry-status` — External batch expiry webhook (JWT auth, upserts `batch_expiry_status`).
