# Phase 5 Plan — Dashboard, Reports, Search & Localization

Blueprint: §4.6, §5.1, §13, §14, §18
Rules: `AGENTS.md` §3–§4

## Slices (in build order)

1. **Database Analytics, Search, Alerts & Trigram Indexes (`20261216000005_phase5_analytics.sql`)**
   - Enable `pg_trgm` extension + GIN trigram indexes on `products (name, sku)`, `shipments (shipment_number)`, `locations (location_code)`.
   - RPCs (`SECURITY INVOKER` / `SECURITY DEFINER` with `is_org_member` check): `dashboard_kpis`, `stock_by_warehouse`, `movement_trend`, `shipment_status_counts`, `low_stock`, `alerts_feed`, `report_inventory_summary`, `report_shipments_summary`, `report_operations_summary`, `global_search`.
   - `supabase/tests/05_analytics.test.sql` pgTAP suite + `scripts/seed-large.sql` for `EXPLAIN (ANALYZE)` benchmarks in `docs/PERFORMANCE.md`.

2. **Frontend Dashboard, Reports, Alerts, Search & Full Localization**
   - `src/lib/utils/formatters.ts` (locale-aware date/number formatters).
   - `src/services/analytics.service.ts` (`analyticsKeys` + RPC wrappers).
   - `src/features/dashboard/DashboardPage.tsx` (KPI cards, Recharts stock-by-warehouse & movement trend, shipment status overview, low-stock list, active shipments mini-map, independent loading/empty/error states).
   - `src/features/alerts/AlertsPage.tsx` + top-bar notifications & keyboard-navigable `GlobalSearch` in `AppLayout.tsx`.
   - `src/features/reports/ReportsPage.tsx` (filters, tables, Recharts, capped server-driven CSV export).
   - Complete `en.json` & `hi.json` parity + persisted language preference + Vitest i18n completeness test (`en` == `hi` recursively).
