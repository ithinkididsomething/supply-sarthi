import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  checkVehicleRateLimit,
  handleRequest,
  resetRateLimitsForTests,
  sha256Hex,
  validateLocationPayload,
} from './index.ts';

function buildPayload(eventIdentifier: string) {
  return {
    vehicle_id: '11111111-1111-1111-1111-111111111111',
    latitude: 22.7196,
    longitude: 75.8577,
    source: 'gps_device',
    event_identifier: eventIdentifier,
    recorded_at: new Date().toISOString(),
  };
}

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

Deno.test(
  'unauthenticated and invalid-token requests do not consume vehicle rate-limit quota',
  async () => {
    resetRateLimitsForTests();
    const validToken = 'valid-device-token';
    const validHash = await sha256Hex(validToken);
    const prevFetch = globalThis.fetch;
    const prevUrl = Deno.env.get('SUPABASE_URL');
    const prevAnon = Deno.env.get('SUPABASE_ANON_KEY');
    const prevService = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    Deno.env.set('SUPABASE_URL', 'http://supabase.test');
    Deno.env.set('SUPABASE_ANON_KEY', 'anon-key');
    Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'service-role-key');

    globalThis.fetch = async (input: string | URL | Request, init?: RequestInit) => {
      const bodyText =
        typeof init?.body === 'string'
          ? init.body
          : input instanceof Request
          ? await input.text()
          : '{}';
      const payload = JSON.parse(bodyText) as { p_device_token_hash?: string };
      const authHeader =
        init?.headers instanceof Headers
          ? init.headers.get('authorization')
          : input instanceof Request
          ? input.headers.get('authorization')
          : (init?.headers as Record<string, string> | undefined)?.authorization;

      const isAuthorized =
        payload.p_device_token_hash === validHash || authHeader === 'Bearer valid-jwt';

      if (!isAuthorized) {
        return new Response(
          JSON.stringify({ code: '42501', message: 'permission_denied' }),
          { status: 403, headers: { 'content-type': 'application/json' } },
        );
      }

      return new Response(
        JSON.stringify({ status: 'applied', applied: true, event_id: 'evt-ok' }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    };

    try {
      // 100 failed unauthenticated / invalid-token attempts for the same vehicle
      for (let i = 0; i < 40; i++) {
        const missingAuthResp = await handleRequest(
          new Request('http://localhost/ingest-location', {
            method: 'POST',
            body: JSON.stringify(buildPayload(`no-auth-${i}`)),
          }),
        );
        assertEquals(missingAuthResp.status, 401);
      }

      for (let i = 0; i < 30; i++) {
        const badTokenResp = await handleRequest(
          new Request('http://localhost/ingest-location', {
            method: 'POST',
            headers: { 'x-device-token': `bad-token-${i}` },
            body: JSON.stringify(buildPayload(`bad-token-${i}`)),
          }),
        );
        assertEquals(badTokenResp.status, 403);
      }

      for (let i = 0; i < 30; i++) {
        const badJwtResp = await handleRequest(
          new Request('http://localhost/ingest-location', {
            method: 'POST',
            headers: { authorization: 'Bearer invalid-jwt' },
            body: JSON.stringify(buildPayload(`bad-jwt-${i}`)),
          }),
        );
        assertEquals(badJwtResp.status, 403);
      }

      // Authenticated device token still gets 200
      const okDeviceResp = await handleRequest(
        new Request('http://localhost/ingest-location', {
          method: 'POST',
          headers: { 'x-device-token': validToken },
          body: JSON.stringify(buildPayload('valid-device-1')),
        }),
      );
      assertEquals(okDeviceResp.status, 200);

      // Authenticated JWT still gets 200
      const okJwtResp = await handleRequest(
        new Request('http://localhost/ingest-location', {
          method: 'POST',
          headers: { authorization: 'Bearer valid-jwt' },
          body: JSON.stringify(buildPayload('valid-jwt-1')),
        }),
      );
      assertEquals(okJwtResp.status, 200);

      // Authenticated key is still capped at 30/min (1 already sent above + 29 more = 30)
      for (let i = 2; i <= 30; i++) {
        const resp = await handleRequest(
          new Request('http://localhost/ingest-location', {
            method: 'POST',
            headers: { 'x-device-token': validToken },
            body: JSON.stringify(buildPayload(`valid-device-${i}`)),
          }),
        );
        assertEquals(resp.status, 200);
      }
      const rateLimitedResp = await handleRequest(
        new Request('http://localhost/ingest-location', {
          method: 'POST',
          headers: { 'x-device-token': validToken },
          body: JSON.stringify(buildPayload('valid-device-31')),
        }),
      );
      assertEquals(rateLimitedResp.status, 429);
    } finally {
      globalThis.fetch = prevFetch;
      if (prevUrl === undefined) Deno.env.delete('SUPABASE_URL');
      else Deno.env.set('SUPABASE_URL', prevUrl);
      if (prevAnon === undefined) Deno.env.delete('SUPABASE_ANON_KEY');
      else Deno.env.set('SUPABASE_ANON_KEY', prevAnon);
      if (prevService === undefined) Deno.env.delete('SUPABASE_SERVICE_ROLE_KEY');
      else Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', prevService);
    }
  },
);
