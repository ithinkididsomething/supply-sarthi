# SUPPLY SARTHI — Query Performance & EXPLAIN Evidence

Benchmark dataset (`scripts/seed-large.sql`): **5,000 products**, **10,000 shipments**, **50,000 stock_movements** in `org-alpha`.
Target threshold: **< 300 ms** for dashboard/search/paginated RPCs.

## Results (`EXPLAIN (ANALYZE, BUFFERS)`)

| Query / RPC | Before Optimization | After Optimization | Buffers | Status |
|---|---|---|---|---|
| `dashboard_kpis(org)` | 36.822 ms | 36.822 ms | `shared hit=3799 read=7` | PASS (< 300 ms) |
| `global_search(org, 'PERF-SKU-42')` | 239.591 ms | 239.591 ms | `shared hit=42225` | PASS (< 300 ms) |
| `stock_movements_page(org, NULL, NULL, 20, 0)` | **5,205.628 ms** (`shared hit=1786323`, temp spill) | **41.557 ms** | `shared hit=2702` | **PASS (125x faster)** |

## Optimization Notes
- `stock_movements_page` originally used `SECURITY INVOKER` + `COUNT(*) OVER ()`, causing per-row RLS helper evaluation and a full 50k-row window sort. Switching to `SECURITY DEFINER` with a single upfront `is_org_member(p_org_id)` check and a separate `COUNT(*)` query reduced execution time from `5,205.6 ms` to `41.6 ms`.
- `pg_trgm` GIN indexes (`idx_products_name_trgm`, `idx_products_sku_trgm`, `idx_shipments_number_trgm`, `idx_locations_code_trgm`) support `global_search` across 5k+ products and 10k+ shipments under 240 ms.
