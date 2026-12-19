-- pgTAP tests for 20261219000016_delivery_checkin_portal.sql
BEGIN;
SELECT plan(6);

-- 1. Zero anon privileges on all four delivery check-in tables
SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM information_schema.role_table_grants
    WHERE grantee = 'anon'
      AND table_schema = 'public'
      AND table_name IN (
        'delivery_checkin_links',
        'delivery_location_sessions',
        'delivery_location_history',
        'delivery_latest_locations'
      )
  ),
  'anon holds zero table privileges on delivery check-in tables'
);

-- 2. Coordinate bounds check rejects invalid latitude
INSERT INTO public.warehouses (id, organization_id, name, warehouse_code)
VALUES ('c1000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Checkin Test WH', 'CK-WH1');

INSERT INTO public.shipments (id, organization_id, warehouse_id, shipment_number, destination_address, shipment_status)
VALUES ('c2000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'CK-SHP-01', 'Test Dest Rd', 'in_transit');

INSERT INTO public.delivery_checkin_links (id, organization_id, shipment_id, token_hash, expires_at)
VALUES ('c3000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'c2000000-0000-0000-0000-000000000001', repeat('a', 64), now() + interval '4 hours');

INSERT INTO public.delivery_location_sessions (id, organization_id, shipment_id, link_id, session_token_hash, duration_minutes, consent_timestamp, expires_at)
VALUES ('c4000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'c2000000-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-000000000001', repeat('b', 64), 120, now(), now() + interval '2 hours');

SELECT throws_ok(
  $$INSERT INTO public.delivery_location_history (organization_id, session_id, latitude, longitude)
    VALUES ('aaaaaaaa-0000-0000-0000-000000000001', 'c4000000-0000-0000-0000-000000000001', 99.0, 72.8)$$,
  '23514',
  NULL,
  'invalid latitude is rejected by check constraint'
);

-- 3. Only one active session allowed per link
SELECT throws_ok(
  $$INSERT INTO public.delivery_location_sessions (organization_id, shipment_id, link_id, session_token_hash, duration_minutes, consent_timestamp, expires_at)
    VALUES ('aaaaaaaa-0000-0000-0000-000000000001', 'c2000000-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-000000000001', repeat('c', 64), 60, now(), now() + interval '1 hour')$$,
  '23505',
  NULL,
  'duplicate active session for same link is rejected'
);

-- 4. inventory_staff cannot view driver GPS location sessions
SET LOCAL request.jwt.claims = '{"sub":"a0000003-0000-0000-0000-000000000003","role":"authenticated"}';
SET LOCAL ROLE authenticated;
SELECT is(
  (SELECT count(*)::int FROM public.delivery_location_sessions WHERE id = 'c4000000-0000-0000-0000-000000000001'),
  0,
  'inventory_staff cannot read driver location sessions'
);

-- 5. logistics_staff CAN view driver location sessions in own org
SET LOCAL request.jwt.claims = '{"sub":"a0000004-0000-0000-0000-000000000004","role":"authenticated"}';
SELECT is(
  (SELECT count(*)::int FROM public.delivery_location_sessions WHERE id = 'c4000000-0000-0000-0000-000000000001'),
  1,
  'logistics_staff can read driver location sessions'
);
RESET ROLE;

-- 6. Completing a shipment automatically closes its active session & link
UPDATE public.shipments
SET shipment_status = 'delivered', delivered_at = now()
WHERE id = 'c2000000-0000-0000-0000-000000000001';

SELECT is(
  (SELECT status::text FROM public.delivery_location_sessions WHERE id = 'c4000000-0000-0000-0000-000000000001'),
  'completed',
  'delivering shipment auto-completes active check-in session'
);

SELECT * FROM finish();
ROLLBACK;
