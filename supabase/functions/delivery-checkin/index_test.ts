import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { sha256Hex, validateGpsPayload } from './index.ts';

Deno.test('sha256Hex returns 64-char deterministic lowercase hex', async () => {
  const h1 = await sha256Hex('supply-sarthi-test-token');
  const h2 = await sha256Hex('supply-sarthi-test-token');
  assertEquals(h1.length, 64);
  assertEquals(h1, h2);
});

Deno.test('validateGpsPayload accepts valid coordinates and rejects out-of-range', () => {
  const token = 'a'.repeat(64);
  const ok = validateGpsPayload({
    session_token: token,
    latitude: 19.076,
    longitude: 72.8777,
    accuracy: 14.5,
  });
  assertEquals(ok.ok, true);

  const badLat = validateGpsPayload({
    session_token: token,
    latitude: 120,
    longitude: 72.8777,
  });
  assertEquals(badLat.ok, false);

  const badAcc = validateGpsPayload({
    session_token: token,
    latitude: 19.0,
    longitude: 72.8,
    accuracy: -5,
  });
  assertEquals(badAcc.ok, false);
});
