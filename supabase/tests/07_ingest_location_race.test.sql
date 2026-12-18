BEGIN;
SELECT plan(5);

INSERT INTO auth.users (id, instance_id, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, aud, role, created_at, updated_at)
VALUES
  ('91111111-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'race-admin@example.local', 'local-hash', now(), '{}', '{"full_name":"Race Admin"}', 'authenticated', 'authenticated', now(), now());

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '91111111-0000-0000-0000-000000000001', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT public.create_organization('Race Org', 'pgtap-race-org');

RESET ROLE;
INSERT INTO public.vehicles (id, organization_id, vehicle_number)
SELECT '9a111111-0000-0000-0000-000000000001', id, 'RACE-V1'
FROM public.organizations WHERE organization_code = 'pgtap-race-org';

INSERT INTO public.vehicles (id, organization_id, vehicle_number)
SELECT '9a222222-0000-0000-0000-000000000002', id, 'RACE-V2'
FROM public.organizations WHERE organization_code = 'pgtap-race-org';

INSERT INTO public.device_tokens (organization_id, vehicle_id, token_hash)
SELECT organization_id, id, 'active-token-v2'
FROM public.vehicles WHERE id = '9a222222-0000-0000-0000-000000000002';

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '91111111-0000-0000-0000-000000000001', true);

-- 1. First event applied
SELECT is(
  (public.ingest_location_event('9a111111-0000-0000-0000-000000000001', 22.7196, 75.8577, now() - interval '2 minutes', 'simulated', 'race-evt-1') ->> 'status'),
  'applied',
  'initial event returns applied'
);

-- 2. Duplicate event_identifier returns duplicate atomically
SELECT is(
  (public.ingest_location_event('9a111111-0000-0000-0000-000000000001', 22.9000, 75.9000, now() - interval '1 minute', 'simulated', ' race-evt-1 ') ->> 'status'),
  'duplicate',
  'duplicate event_identifier returns duplicate'
);

-- 3. Older event after newer returns out_of_order
SELECT is(
  (public.ingest_location_event('9a111111-0000-0000-0000-000000000001', 21.0000, 74.0000, now() - interval '10 minutes', 'simulated', 'race-evt-old') ->> 'status'),
  'out_of_order',
  'older event after newer returns out_of_order'
);

-- 4. vehicle_current_locations unchanged by out-of-order event
SELECT is(
  (SELECT latitude FROM public.vehicle_current_locations WHERE vehicle_id = '9a111111-0000-0000-0000-000000000001'),
  22.7196::double precision,
  'out-of-order event does not modify vehicle_current_locations'
);

-- 5. Active device token for another vehicle rejected with 42501
SELECT throws_ok(
  $$SELECT public.ingest_location_event('9a111111-0000-0000-0000-000000000001', 22.7200, 75.8600, now(), 'gps_device', 'race-evt-wrong-veh', NULL, NULL, 'active-token-v2')$$,
  '42501',
  NULL,
  'device token for another vehicle is rejected with 42501'
);

SELECT * FROM finish();
ROLLBACK;
