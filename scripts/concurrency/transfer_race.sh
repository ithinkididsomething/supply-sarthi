#!/usr/bin/env bash
# Concurrency & 200-operation randomized invariant test against local Postgres.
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

echo "▶ Seeding concurrency test fixtures..."
run_sql <<'SQL'
DO $$
DECLARE
  v_org uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  v_wh uuid;
  v_l1 uuid := 'c0000001-0000-0000-0000-000000000001';
  v_l2 uuid := 'c0000002-0000-0000-0000-000000000002';
  v_prod uuid := 'c0000003-0000-0000-0000-000000000003';
  v_batch uuid := 'c0000004-0000-0000-0000-000000000004';
BEGIN
  INSERT INTO public.warehouses (id, organization_id, name, warehouse_code)
  VALUES ('c0000000-0000-0000-0000-000000000000', v_org, 'Race WH', 'RACE-WH')
  ON CONFLICT DO NOTHING;
  v_wh := 'c0000000-0000-0000-0000-000000000000';

  INSERT INTO public.locations (id, organization_id, warehouse_id, location_code, location_name, location_type)
  VALUES
    (v_l1, v_org, v_wh, 'RACE-L1', 'Race Loc 1', 'bin'),
    (v_l2, v_org, v_wh, 'RACE-L2', 'Race Loc 2', 'bin')
  ON CONFLICT DO NOTHING;

  INSERT INTO public.products (id, organization_id, sku, name)
  VALUES (v_prod, v_org, 'SKU-RACE', 'Race Product')
  ON CONFLICT DO NOTHING;

  INSERT INTO public.batches (id, organization_id, product_id, batch_number)
  VALUES (v_batch, v_org, v_prod, 'BATCH-RACE')
  ON CONFLICT DO NOTHING;
END $$;

BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'a0000001-0000-0000-0000-000000000001', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT public.receive_stock(
  'c0000003-0000-0000-0000-000000000003',
  'c0000004-0000-0000-0000-000000000004',
  'c0000001-0000-0000-0000-000000000001',
  100,
  gen_random_uuid(),
  'Concurrency seed'
);
COMMIT;
SQL

echo "▶ Running 20 parallel transfers of 10 units each (only 100 available)..."
PIDS=()
TMPDIR=$(mktemp -d)
for i in $(seq 1 20); do
  (
    if run_sql -c "
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', 'a0000001-0000-0000-0000-000000000001', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.transfer_stock(
        'c0000001-0000-0000-0000-000000000001',
        'c0000002-0000-0000-0000-000000000002',
        'c0000004-0000-0000-0000-000000000004',
        10,
        gen_random_uuid(),
        'Parallel race $i'
      );
      COMMIT;
    " > "$TMPDIR/out_$i" 2>&1; then
      echo "OK" > "$TMPDIR/res_$i"
    else
      echo "ERR" > "$TMPDIR/res_$i"
    fi
  ) &
  PIDS+=($!)
done
for p in "${PIDS[@]}"; do wait "$p"; done

OK_COUNT=$(grep -rl "OK" "$TMPDIR" | wc -l | tr -d ' ')
echo "  Successful parallel transfers: $OK_COUNT (expected 10)"
[ "$OK_COUNT" -eq 10 ] || { echo "✘ Expected exactly 10 successful transfers, got $OK_COUNT"; rm -rf "$TMPDIR"; exit 1; }

SUM_QTY=$(run_sql -c "SELECT COALESCE(SUM(quantity_on_hand),0)::int FROM public.stock_balances WHERE batch_id = 'c0000004-0000-0000-0000-000000000004';")
echo "  Conserved total quantity: $SUM_QTY (expected 100)"
[ "$SUM_QTY" -eq 100 ] || { echo "✘ Quantity not conserved: $SUM_QTY"; rm -rf "$TMPDIR"; exit 1; }

echo "▶ Running 200 randomized operations..."
run_sql <<'SQL'
DO $$
DECLARE
  i integer;
  v_op integer;
  v_qty numeric;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', 'a0000001-0000-0000-0000-000000000001', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  SET LOCAL ROLE authenticated;
  FOR i IN 1..200 LOOP
    v_op := (i % 3);
    v_qty := ((i % 5) + 1);
    BEGIN
      IF v_op = 0 THEN
        PERFORM public.receive_stock('c0000003-0000-0000-0000-000000000003', 'c0000004-0000-0000-0000-000000000004', 'c0000001-0000-0000-0000-000000000001', v_qty, gen_random_uuid(), 'Rand receive');
      ELSIF v_op = 1 THEN
        PERFORM public.transfer_stock('c0000001-0000-0000-0000-000000000001', 'c0000002-0000-0000-0000-000000000002', 'c0000004-0000-0000-0000-000000000004', v_qty, gen_random_uuid(), 'Rand transfer');
      ELSE
        PERFORM public.transfer_stock('c0000002-0000-0000-0000-000000000002', 'c0000001-0000-0000-0000-000000000001', 'c0000004-0000-0000-0000-000000000004', v_qty, gen_random_uuid(), 'Rand transfer back');
      END IF;
    EXCEPTION WHEN OTHERS THEN
      -- Expected when source lacks sufficient stock
      NULL;
    END;
  END LOOP;
END $$;
SQL

echo "▶ Checking ledger invariant (on_hand == SUM(signed movements))..."
MISMATCHES=$(run_sql < scripts/concurrency/invariant_check.sql)
if [ -n "$MISMATCHES" ]; then
  echo "✘ Invariant violation:"
  echo "$MISMATCHES"
  rm -rf "$TMPDIR"
  exit 1
fi
rm -rf "$TMPDIR"
echo "✔ Concurrency race & 200-op ledger invariant PASSED"
