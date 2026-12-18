# SUPPLY SARTHI — Feature Parity & Redirect Map

Every legacy route maps cleanly to the simplified 6-item Information Architecture with automatic URL redirects so zero bookmarks, deep links, or capabilities are lost.

| Old Route | Old Purpose | New Canonical Location | Redirect Strategy |
|---|---|---|---|
| `/` | Operations Overview | `/` (Home — Command Center) | Canonical |
| `/inventory/products` | Product catalog | `/stock?tab=items` | `<Navigate to="/stock?tab=items" replace />` |
| `/inventory/products/:id` | Product detail page | `/stock?tab=items&drawer=product::id` (also supports direct detail view) | Redirects / opens Product Drawer |
| `/inventory/products/detail` | Duplicate product list | `/stock?tab=items` | `<Navigate to="/stock?tab=items" replace />` |
| `/inventory/stock` | Stock balances & receive/transfer/adjust | `/stock?tab=items` | `<Navigate to="/stock?tab=items" replace />` |
| `/inventory/movements` | Stock movement ledger | `/stock?tab=movements` | `<Navigate to="/stock?tab=movements" replace />` |
| `/inventory/scan` | Barcode & CV Scanner | `/scan` | `<Navigate to="/scan" replace />` |
| `/inventory/detections` | CV review queue | `/scan?tab=detections` (and surfaced in Home "Needs attention" queue) | `<Navigate to="/scan?tab=detections" replace />` |
| `/warehouse/overview` | Warehouse list & create/edit | `/stock?tab=locations&manage=warehouses` | `<Navigate to="/stock?tab=locations&manage=warehouses" replace />` |
| `/warehouse/locations` | Storage locations | `/stock?tab=locations` | `<Navigate to="/stock?tab=locations" replace />` |
| `/warehouse/occupancy` | Location occupancy | `/stock?tab=locations&view=occupancy` | `<Navigate to="/stock?tab=locations&view=occupancy" replace />` |
| `/logistics/shipments` | Shipments list | `/shipments?tab=shipments` | `<Navigate to="/shipments?tab=shipments" replace />` |
| `/logistics/shipments/:id` | Shipment detail page | `/shipments?tab=shipments&drawer=shipment::id` | Redirects / opens Shipment Drawer |
| `/logistics/dispatch` | Dispatch management | `/shipments?tab=shipments&status=ready` | `<Navigate to="/shipments?tab=shipments&status=ready" replace />` |
| `/logistics/vehicles` | Fleet vehicles | `/shipments?tab=vehicles` | `<Navigate to="/shipments?tab=vehicles" replace />` |
| `/logistics/tracking` | Live fleet map | `/shipments?tab=map` | `<Navigate to="/shipments?tab=map" replace />` |
| `/m/driver` | Mobile Driver Trip mode | `/m/driver` (also surfaced first on Home for driver/logistics workflows) | Canonical |
| `/alerts` | Alerts list & history | `/insights?tab=alerts` (actionable alerts also on Home queue + top-bar Bell) | `<Navigate to="/insights?tab=alerts" replace />` |
| `/reports` | Analytics & reports | `/insights?tab=inventory` | `<Navigate to="/insights?tab=inventory" replace />` |
| `/settings/organization` | Organization settings | `/settings?tab=organization` | `<Navigate to="/settings?tab=organization" replace />` |
| `/settings/users` | User management | `/settings?tab=people` | `<Navigate to="/settings?tab=people" replace />` |
| `/settings/roles` | Roles & permissions | `/settings?tab=people&section=roles` | `<Navigate to="/settings?tab=people&section=roles" replace />` |
| `/settings/preferences` | App preferences | `/settings?tab=preferences` | `<Navigate to="/settings?tab=preferences" replace />` |
| `/about` | About & updates | `/settings?tab=about` (also `/about` alias) | `<Navigate to="/settings?tab=about" replace />` |
