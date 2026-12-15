-- Verifies that for every (location_id, batch_id), stock_balances.quantity_on_hand == SUM(signed movements).
WITH signed_movements AS (
  SELECT
    destination_location_id AS location_id,
    batch_id,
    abs(quantity) AS delta
  FROM public.stock_movements
  WHERE destination_location_id IS NOT NULL
    AND movement_type <> 'correction'
  UNION ALL
  SELECT
    source_location_id AS location_id,
    batch_id,
    -abs(quantity) AS delta
  FROM public.stock_movements
  WHERE source_location_id IS NOT NULL
    AND movement_type <> 'correction'
  UNION ALL
  SELECT
    destination_location_id AS location_id,
    batch_id,
    CASE WHEN source_location_id IS NULL THEN quantity ELSE abs(quantity) END AS delta
  FROM public.stock_movements
  WHERE destination_location_id IS NOT NULL
    AND movement_type = 'correction'
  UNION ALL
  SELECT
    source_location_id AS location_id,
    batch_id,
    -abs(quantity) AS delta
  FROM public.stock_movements
  WHERE source_location_id IS NOT NULL
    AND movement_type = 'correction'
),
agg AS (
  SELECT location_id, batch_id, SUM(delta) AS expected_on_hand
  FROM signed_movements
  GROUP BY location_id, batch_id
)
SELECT
  COALESCE(sb.location_id, agg.location_id) AS location_id,
  COALESCE(sb.batch_id, agg.batch_id) AS batch_id,
  COALESCE(sb.quantity_on_hand, 0) AS actual_on_hand,
  COALESCE(agg.expected_on_hand, 0) AS expected_on_hand
FROM public.stock_balances sb
FULL OUTER JOIN agg
  ON agg.location_id = sb.location_id AND agg.batch_id = sb.batch_id
WHERE COALESCE(sb.quantity_on_hand, 0) <> COALESCE(agg.expected_on_hand, 0);
