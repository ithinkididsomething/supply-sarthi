# PHASE 5 — Dashboard, Reports, Search & Localization
Blueprint: §4.6, §5.1, §13, §14, §18. Run via `/next-phase`.

## Objective
Managers see operations at a glance; reports and search work at scale; the interface is fully localized (English + Hindi).

## Database
- Views/RPC (security invoker or definer with explicit org checks): `dashboard_kpis(org, warehouse?)` (total products, total units, available, incoming, outgoing, active shipments, active vehicles, recent movements), `stock_by_warehouse`, `movement_trend(range, bucket)`, `shipment_status_counts`, `low_stock` (uses `products.reorder_level`), `alerts_feed` (low stock, stale/offline vehicles with active shipments, failed deliveries; leave hooks for Phase 6 CV-review and expiry alerts).
- Report RPCs with filters (date range, warehouse, product, shipment status) and server pagination: inventory (current, by product/warehouse/location, movement history, incoming/outgoing), shipments (totals, delivered, pending, failed, history, vehicle utilization), operations (recent activity, distribution, frequently moved products, occupancy).
- `global_search(q)` across products (SKU/name/barcode), shipments (number), locations (code), scoped to the user's org; trigram/GIN indexes where justified.
- Indexes chosen from `EXPLAIN (ANALYZE)` evidence on a large seed (`scripts/seed-large.sql`: ≥ 50k movements, ≥ 5k products, ≥ 10k shipments). Record before/after in `docs/PERFORMANCE.md`.

## Frontend
- Dashboard: KPI cards, stock-by-warehouse chart, movement trend, shipment status overview, vehicle activity, low-stock list, recent activity, active-shipments mini-map (Phase 4 components). Loading/empty/error states for every widget; widgets fetch independently.
- Alerts page + top-bar notifications panel (from `alerts_feed`).
- Reports module with filter bar, tables, charts (Recharts), CSV export capped and server-driven (no whole-table browser downloads).
- Global search in top bar with keyboard navigation.
- Localization: 100% of UI text externalized; complete Hindi translation for navigation, dashboard, forms, validation messages, status labels, errors; language switcher persisted per user; locale-aware date/number formatting; ensure layout survives longer Hindi strings. Database identifiers unaffected by language.
- Realtime: stock/shipment changes refresh affected dashboard widgets via query invalidation (debounced).

## Required tests
- pgTAP: KPI/report results correct on a small known fixture (hand-computed expected values), org isolation, filter correctness, search scoping.
- Vitest: i18n completeness test (every `en` key exists in `hi`, no unused/missing keys), formatters, chart data mappers.
- Performance check: key queries under agreed thresholds on the large seed (record numbers; target p95 < 300 ms for dashboard RPCs; if unmet, optimize with evidence).

## Acceptance criteria
- [ ] `VERIFY_REQUIRE_DB=1 bash scripts/verify.sh` GREEN.
- [ ] `docs/PERFORMANCE.md` has EXPLAIN evidence and thresholds.
- [ ] Switching to Hindi changes every visible string (test + evidence); no raw keys visible.
- [ ] Dashboard never fetches full tables (verify network/queries in tests or code review evidence).
- [ ] RLS audit clean.

## Pitfalls
Computing KPIs in the browser; N+1 queries in widgets; unbounded report queries; Hindi text overflow; locale-dependent number parsing in forms.
