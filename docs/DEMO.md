# SUPPLY SARTHI — Demo Walkthrough

1. Start local Supabase (`npm run db:start`) and the Vite dev server (`npm run dev`).
2. Sign in at `/login` with `admin@alpha.local` / `DemoPass123!`.
3. **Overview (`/`)**: Inspect KPI cards, Stock by Warehouse chart, Movement Trend, Low Stock, and Fleet Mini-Map.
4. **Inventory (`/inventory/products`, `/inventory/stock`, `/inventory/movements`)**: Create a product & batch, receive stock, transfer between bins, and inspect the immutable `stock_movements` ledger.
5. **Logistics (`/logistics/vehicles`, `/logistics/shipments`)**: Create a shipment, add items, mark ready (reserves stock), assign an eligible vehicle, and dispatch (deducts `on_hand` + `reserved` atomically).
6. **Live Tracking (`/logistics/tracking`)**: Run `node scripts/simulate-vehicle.ts <vehicleId> <shipmentId>` and observe the vehicle marker move with the non-dismissable **SIMULATED** badge.
7. **CV Detections (`/inventory/detections`)**: Run `node scripts/mock-cv-client.ts` and approve/reject pending detections.
8. **Localization**: Click the top-bar language toggle (`EN` ↔ `HI`) to switch the full interface between English and Hindi.
