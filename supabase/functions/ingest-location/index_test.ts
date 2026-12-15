import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  checkVehicleRateLimit,
  handleRequest,
  resetRateLimitsForTests,
  validateLocationPayload,
} from './index.ts';

Deno.test('validateLocationPayload rejects out-of-range latitude', () => {
  const res = validateLocationPayload({
    vehicle_id: '11111111-1111-1111-1111-111111111111',
    latitude: 99,
    longitude: 75.8,
    source: 'simulated',
    event_identifier: 'evt-1',
    recorded_at: new Date().toISOString(),
  });
  assertEquals(res.ok, false);
});

Deno.test('handleRequest returns 401 when no auth header or device token', async () => {
  const req = new Request('http://localhost/ingest-location', {
    method: 'POST',
    body: JSON.stringify({}),
  });
  const resp = await handleRequest(req);
  assertEquals(resp.status, 401);
});

Deno.test('checkVehicleRateLimit enforces per-vehicle cap of 30/min', () => {
  resetRateLimitsForTests();
  const vid = '11111111-1111-1111-1111-111111111111';
  const now = 1_700_000_000_000;
  for (let i = 0; i < 30; i++) {
    assertEquals(checkVehicleRateLimit(vid, now + i), true);
  }
  assertEquals(checkVehicleRateLimit(vid, now + 31), false);
});
