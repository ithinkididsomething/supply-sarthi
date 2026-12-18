# SUPPLY SARTHI — Information Architecture (Before)

Baseline inventory recorded from `src/app/router.tsx`, `src/app/layouts/AppLayout.tsx`, and `src/lib/permissions.ts` on branch `ia-simplification`.

- **Desktop 1440px baseline nav screenshot:** [`docs/ui/screenshots/after/light/desktop/dashboard.png`](screenshots/after/light/desktop/dashboard.png)
- **Mobile 390px baseline nav screenshot:** [`docs/ui/screenshots/after/light/phone/dashboard.png`](screenshots/after/light/phone/dashboard.png)

## Counts Summary

| Metric | Current Value |
|---|---:|
| Top-level sidebar sections | 7 |
| Sidebar leaf navigation links | 22 |
| Authenticated app routes (`router.tsx`) | 24 (+ 4 auth/onboarding, + 1 dev-only `/dev/ui`) |
| Phone bottom-bar items | 5 (Stock/Products missing from bottom bar) |
| Top-bar global controls | 8 (no global warehouse switcher) |
| Max navigation depth | 3 levels (Sidebar Section → Leaf Route → Detail Page/Modal) |

## Complete Route & Navigation Inventory

| Route | Sidebar Section | Label Key | Required Permissions | Visible Roles |
|---|---|---|---|---|
| `/` | Overview | `nav.overview` | `dashboard:read` | All roles |
| `/inventory/products` | Inventory | `nav.allProducts` | `inventory:read` | All roles |
| `/inventory/products/:id` | *(detail route)* | `nav.productDetails` | `inventory:read` | All roles |
| `/inventory/products/detail` | Inventory | `nav.productDetails` | `inventory:read` | All roles *(duplicate of ProductsPage)* |
| `/inventory/stock` | Inventory | `nav.stockOverview` | `inventory:read` | All roles |
| `/inventory/movements` | Inventory | `nav.stockMovements` | `inventory:read` | All roles |
| `/inventory/scan` | Inventory | `nav.cvCapture` | `inventory:write` | `admin`, `warehouse_manager`, `inventory_staff` |
| `/inventory/detections` | Inventory | `nav.detections` | `inventory:read` | All roles |
| `/warehouse/overview` | Warehouse | `nav.warehouseOverview` | `warehouse:read` | All roles |
| `/warehouse/locations` | Warehouse | `nav.storageLocations` | `warehouse:read` | All roles |
| `/warehouse/occupancy` | Warehouse | `nav.locationOccupancy` | `warehouse:read` | All roles |
| `/logistics/shipments` | Logistics | `nav.shipments` | `logistics:read` | `admin`, `warehouse_manager`, `logistics_staff`, `viewer` |
| `/logistics/shipments/:id` | *(detail route)* | `nav.shipments` | `logistics:read` | `admin`, `warehouse_manager`, `logistics_staff`, `viewer` |
| `/logistics/dispatch` | Logistics | `nav.dispatchManagement` | `logistics:write` | `admin`, `warehouse_manager`, `logistics_staff` *(renders same `ShipmentsPage`)* |
| `/logistics/vehicles` | Logistics | `nav.vehicles` | `logistics:read` | `admin`, `warehouse_manager`, `logistics_staff`, `viewer` |
| `/logistics/tracking` | Logistics | `nav.liveTracking` | `logistics:read` | `admin`, `warehouse_manager`, `logistics_staff`, `viewer` |
| `/m/driver` | Logistics | `nav.driverMode` | `logistics:write` | `admin`, `warehouse_manager`, `logistics_staff` |
| `/alerts` | Alerts | `nav.alerts` | `alerts:read` | All roles |
| `/reports` | Reports | `nav.reports` | `reports:read` | `admin`, `warehouse_manager`, `viewer` |
| `/settings/organization` | Settings | `nav.organizationSettings` | `settings:org:write` | `admin` |
| `/settings/users` | Settings | `nav.userManagement` | `settings:users:read` | `admin`, `warehouse_manager` |
| `/settings/roles` | Settings | `nav.rolesAndPermissions` | `settings:users:read` | `admin`, `warehouse_manager` *(placeholder)* |
| `/settings/preferences` | Settings | `nav.applicationPreferences` | `dashboard:read` | All roles *(placeholder)* |
| `/about` | Settings | `nav.about` | `dashboard:read` | All roles |
| `/unauthorized` | *(guard fallback)* | `unauthorized.title` | — | Authenticated |

## Top-Bar Controls (`AppLayout.tsx`)

1. Mobile hamburger (`lg:hidden`) → opens full sidebar sheet
2. Active route title (`<h1>`)
3. Command Palette trigger (`Ctrl+K` / mobile search icon) → `CommandPalette` (global search + static page links)
4. Theme toggle (`light` / `dark`)
5. Language switcher (`EN` / `HI`)
6. Notifications Bell → navigates to `/alerts`
7. Keyboard Shortcuts (`?`) → `Dialog`
8. User Profile icon → navigates to `/about`
9. Logout button → signs out to `/login`

## Key Structural Pain Points

1. **Module Silos:** Stock (`Products`, `Stock Overview`, `Movements`) and Logistics (`Shipments`, `Dispatch`, `Vehicles`, `Tracking`) are separated into 3 sidebar groups (`Inventory`, `Warehouse`, `Logistics`), forcing context loss when moving from stock availability to shipment creation or dispatch impact.
2. **Duplicate / Low-Value Routes:** `/inventory/products/detail` duplicates `/inventory/products`, `/logistics/dispatch` duplicates `/logistics/shipments`, and `Settings` sits in the main sidebar for non-admins even when only `Preferences`/`About` apply.
3. **No Global Warehouse Scope:** Filtering by warehouse must be done per-page rather than from a persistent global switcher.
4. **No Shared Entity Drawer:** Clicking a product, shipment, location, or vehicle forces a full route navigation, losing list filters and scroll position.
