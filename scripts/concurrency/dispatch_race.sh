#!/usr/bin/env bash
# Concurrency tests for Phase 3:
# 1) Two shipments competing for the last 50 units -> only 1 reserves
# 2) Parallel dispatch of the same assigned shipment -> only 1 succeeds
# 3) Ledger invariant check (on_hand == SUM(signed movements))
set -euo pipefail
cd "$(dirname "$0")/../.."

DB_URL="${DATABASE_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
run_sql() {
  if command -v psql >/dev/null 2>&1; then
    psql "$DB_URL" -v ON_ERROR_STOP=1 -At "$@"
  else
    docker exec -i supabase_db_supply-sarthi psql -U postgres -d postgres -v ON_ERROR_STOP=1 -At "$@"
  fi
}

echo "▶ Seeding Phase 3 concurrency fixtures..."
run_sql <<'SQL'
DO $$
DECLARE
  v_org uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  v_wh uuid := 'd0000000-0000-0000-0000-000000000000';
  v_loc uuid := 'd0000001-0000-0000-0000-000000000001';
  v_prod uuid := 'd0000002-0000-0000-0000-000000000002';
  v_batch uuid := 'd0000003-0000-0000-0000-000000000003';
  v_veh uuid := 'd0000004-0000-0000-0000-000000000004';
BEGIN
  INSERT INTO public.warehouses (id, organization_id, name, warehouse_code)
  VALUES (v_wh, v_org, 'Dispatch Race WH', 'DR-WH')
  ON CONFLICT DO NOTHING;

  INSERT INTO public.locations (id, organization_id, warehouse_id, location_code, location_name, location_type)
  VALUES (v_loc, v_org, v_wh, 'DR-BIN-1', 'Dispatch Bin', 'bin')
  ON CONFLICT DO NOTHING;

  INSERT INTO public.products (id, organization_id, sku, name)
  VALUES (v_prod, v_org, 'SKU-DR', 'Dispatch Item')
  ON CONFLICT DO NOTHING;

  INSERT INTO public.batches (id, organization_id, product_id, batch_number)
  VALUES (v_batch, v_org, v_prod, 'BATCH-DR')
  ON CONFLICT DO NOTHING;

  INSERT INTO public.vehicles (id, organization_id, vehicle_number, vehicle_type, capacity)
  VALUES (v_veh, v_org, 'MP09-DR-01', 'Truck', 100)
  ON CONFLICT DO NOTHING;
END $$;

BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'a0000001-0000-0000-0000-000000000001', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT public.receive_stock('d0000002-0000-0000-0000-000000000002', 'd0000003-0000-0000-0000-000000000003', 'd0000001-0000-0000-0000-000000000001', 50, gen_random_uuid(), 'Seed 50');
COMMIT;
SQL

echo "▶ Creating two competing draft shipments of 40 units each (only 50 available)..."
SHP1=$(run_sql -q -c "
  BEGIN;
  SET LOCAL ROLE authenticated;
  SELECT set_config('request.jwt.claim.sub', 'a0000001-0000-0000-0000-000000000001', true);
  SELECT set_config('request.jwt.claim.role', 'authenticated', true);
  SELECT 'SHP:' || (public.create_shipment('d0000000-0000-0000-0000-000000000000', 'Dest 1')).id::text;
  COMMIT;
" | tr -d '\r' | sed -n 's/^SHP://p' | head -n 1)

SHP2=$(run_sql -q -c "
  BEGIN;
  SET LOCAL ROLE authenticated;
  SELECT set_config('request.jwt.claim.sub', 'a0000001-0000-0000-0000-000000000001', true);
  SELECT set_config('request.jwt.claim.role', 'authenticated', true);
  SELECT 'SHP:' || (public.create_shipment('d0000000-0000-0000-0000-000000000000', 'Dest 2')).id::text;
  COMMIT;
" | tr -d '\r' | sed -n 's/^SHP://p' | head -n 1)

run_sql -c "
  BEGIN;
  SET LOCAL ROLE authenticated;
  SELECT set_config('request.jwt.claim.sub', 'a0000001-0000-0000-0000-000000000001', true);
  SELECT set_config('request.jwt.claim.role', 'authenticated', true);
  SELECT public.add_shipment_item('$SHP1', 'd0000002-0000-0000-0000-000000000002', 'd0000003-0000-0000-0000-000000000003', 40);
  SELECT public.add_shipment_item('$SHP2', 'd0000002-0000-0000-0000-000000000002', 'd0000003-0000-0000-0000-000000000003', 40);
  COMMIT;
" >/dev/null

TMPDIR=$(mktemp -d)
for idx_shp in "1:$SHP1" "2:$SHP2"; do
  idx="${idx_shp%%:*}"; shp="${idx_shp##*:}"
  (
    if run_sql -c "
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', 'a0000001-0000-0000-0000-000000000001', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.mark_shipment_ready('$shp');
      COMMIT;
    " > "$TMPDIR/ready_$idx" 2>&1; then
      echo "$shp" > "$TMPDIR/ready_ok_$idx"
    fi
  ) &
done
wait

READY_COUNT=$(ls "$TMPDIR"/ready_ok_* 2>/dev/null | wc -l | tr -d ' ')
echo "  Shipments reserved: $READY_COUNT (expected 1)"
[ "$READY_COUNT" -eq 1 ] || { echo "✘ Expected exactly 1 shipment to reserve, got $READY_COUNT"; rm -rf "$TMPDIR"; exit 1; }

WINNER_SHP=$(cat "$TMPDIR"/ready_ok_* | tr -d '\r' | head -n 1)
run_sql -c "
  BEGIN;
  SET LOCAL ROLE authenticated;
  SELECT set_config('request.jwt.claim.sub', 'a0000001-0000-0000-0000-000000000001', true);
  SELECT set_config('request.jwt.claim.role', 'authenticated', true);
  SELECT public.assign_vehicle('$WINNER_SHP', 'd0000004-0000-0000-0000-000000000004');
  COMMIT;
" >/dev/null

echo "▶ Running 5 parallel dispatch_shipment calls on $WINNER_SHP..."
for i in 1 2 3 4 5; do
  (
    if run_sql -c "
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', 'a0000001-0000-0000-0000-000000000001', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.dispatch_shipment('$WINNER_SHP', gen_random_uuid());
      COMMIT;
    " > "$TMPDIR/disp_$i" 2>&1; then
      echo "OK" > "$TMPDIR/disp_ok_$i"
    fi
  ) &
done
wait

DISP_COUNT=$(ls "$TMPDIR"/disp_ok_* 2>/dev/null | wc -l | tr -d ' ')
echo "  Successful dispatches: $DISP_COUNT (expected 1)"
[ "$DISP_COUNT" -eq 1 ] || { echo "✘ Expected exactly 1 dispatch, got $DISP_COUNT"; rm -rf "$TMPDIR"; exit 1; }

echo "▶ Re-checking Phase 2 ledger invariant..."
MISMATCHES=$(run_sql < scripts/concurrency/invariant_check.sql)
if [ -n "$MISMATCHES" ]; then
  echo "✘ Invariant mismatch:"
  echo "$MISMATCHES"
  rm -rf "$TMPDIR"
  exit 1
fi
rm -rf "$TMPDIR"
echo "✔ Phase 3 concurrency & ledger invariant PASSED"
