BEGIN;
SELECT plan(10);

INSERT INTO auth.users (id, instance_id, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, aud, role, created_at, updated_at)
VALUES
  ('81111111-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'trk-admin-a@example.local', 'local-hash', now(), '{}', '{"full_name":"Trk Admin A"}', 'authenticated', 'authenticated', now(), now()),
  ('82222222-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'trk-admin-b@example.local', 'local-hash', now(), '{}', '{"full_name":"Trk Admin B"}', 'authenticated', 'authenticated', now(), now());

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '81111111-0000-0000-0000-000000000001', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT public.create_organization('Trk Org A', 'pgtap-trk-a');

SELECT set_config('request.jwt.claim.sub', '82222222-0000-0000-0000-000000000002', true);
SELECT public.create_organization('Trk Org B', 'pgtap-trk-b');

RESET ROLE;
INSERT INTO public.vehicles (id, organization_id, vehicle_number)
SELECT '8a111111-0000-0000-0000-000000000001', id, 'TRK-A1'
FROM public.organizations WHERE organization_code = 'pgtap-trk-a';

INSERT INTO public.device_tokens (organization_id, vehicle_id, token_hash, revoked_at)
SELECT organization_id, id, 'revoked-hash-1', now()
FROM public.vehicles WHERE id = '8a111111-0000-0000-0000-000000000001';

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '81111111-0000-0000-0000-000000000001', true);

-- 1. Invalid coordinates rejected
SELECT throws_ok(
  $$SELECT public.ingest_location_event('8a111111-0000-0000-0000-000000000001', 95.0, 75.0, now(), 'simulated', 'evt-bad-lat')$$,
  '22023',
  NULL,
  'latitude > 90 rejected'
);

-- 2. Valid event applied
SELECT is(
  (public.ingest_location_event('8a111111-0000-0000-0000-000000000001', 22.7196, 75.8577, now() - interval '2 minutes', 'simulated', 'evt-1') ->> 'status'),
  'applied',
  'first location event applied'
);

-- 3. Duplicate event_identifier ignored
SELECT is(
  (public.ingest_location_event('8a111111-0000-0000-0000-000000000001', 22.8000, 75.9000, now() - interval '1 minute', 'simulated', 'evt-1') ->> 'status'),
  'duplicate',
  'duplicate event_identifier returns duplicate'
);

-- 4. Out-of-order event stored in history but does not overwrite current location
SELECT is(
  (public.ingest_location_event('8a111111-0000-0000-0000-000000000001', 22.0000, 75.0000, now() - interval '10 minutes', 'simulated', 'evt-old') ->> 'status'),
  'out_of_order',
  'out-of-order event returns out_of_order'
);

SELECT is(
  (SELECT count(*)::int FROM public.tracking_events WHERE vehicle_id = '8a111111-0000-0000-0000-000000000001'),
  2,
  'both in-order and out-of-order stored in tracking_events'
);

SELECT is(
  (SELECT latitude FROM public.vehicle_current_locations WHERE vehicle_id = '8a111111-0000-0000-0000-000000000001'),
  22.7196::double precision,
  'current location not overwritten by out-of-order event'
);

-- 5. Revoked device token rejected
SELECT throws_ok(
  $$SELECT public.ingest_location_event('8a111111-0000-0000-0000-000000000001', 22.72, 75.86, now(), 'gps_device', 'evt-revoked', NULL, NULL, 'revoked-hash-1')$$,
  '42501',
  NULL,
  'revoked device token rejected'
);

-- 6. Cross-org isolation: Org B admin cannot ingest or read Org A vehicle locations
SELECT set_config('request.jwt.claim.sub', '82222222-0000-0000-0000-000000000002', true);

SELECT throws_ok(
  $$SELECT public.ingest_location_event('8a111111-0000-0000-0000-000000000001', 22.72, 75.86, now(), 'simulated', 'evt-xorg')$$,
  '42501',
  NULL,
  'Org B admin cannot ingest for Org A vehicle'
);

SELECT is(
  (SELECT count(*)::int FROM public.vehicle_current_locations WHERE vehicle_id = '8a111111-0000-0000-0000-000000000001'),
  0,
  'Org B admin cannot read Org A vehicle_current_locations'
);

SELECT is(
  (SELECT count(*)::int FROM public.tracking_events WHERE vehicle_id = '8a111111-0000-0000-0000-000000000001'),
  0,
  'Org B admin cannot read Org A tracking_events'
);

SELECT * FROM finish();
ROLLBACK;
