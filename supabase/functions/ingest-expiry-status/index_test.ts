import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { handleExpiryRequest, isValidIsoDate } from './index.ts';

function makeRequest(overrides: Record<string, unknown> = {}) {
  return new Request('http://localhost/ingest-expiry-status', {
    method: 'POST',
    headers: { Authorization: 'Bearer fake-token', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      batch_id: '11111111-1111-1111-1111-111111111111',
      status: 'expiring_soon',
      days_remaining: 5,
      computed_at: new Date().toISOString(),
      ...overrides,
    }),
  });
}

Deno.test('handleExpiryRequest returns 401 without auth header', async () => {
  const req = new Request('http://localhost/ingest-expiry-status', { method: 'POST', body: '{}' });
  const resp = await handleExpiryRequest(req);
  assertEquals(resp.status, 401);
});

Deno.test('handleExpiryRequest rejects oversized JSON payloads with 413', async () => {
  const hugeBody = JSON.stringify({ pad: 'x'.repeat(20_000) });
  const req = new Request('http://localhost/ingest-expiry-status', {
    method: 'POST',
    headers: { Authorization: 'Bearer fake-token', 'Content-Type': 'application/json' },
    body: hugeBody,
  });
  const resp = await handleExpiryRequest(req);
  assertEquals(resp.status, 413);
});

Deno.test('handleExpiryRequest rejects non-integer days_remaining', async () => {
  const resp = await handleExpiryRequest(makeRequest({ days_remaining: 4.5 }));
  assertEquals(resp.status, 400);
});

Deno.test('handleExpiryRequest rejects out-of-range days_remaining', async () => {
  assertEquals((await handleExpiryRequest(makeRequest({ days_remaining: -36501 }))).status, 400);
  assertEquals((await handleExpiryRequest(makeRequest({ days_remaining: 36501 }))).status, 400);
});

Deno.test('handleExpiryRequest rejects malformed or impossible expiry_date', async () => {
  assertEquals((await handleExpiryRequest(makeRequest({ expiry_date: '2026-02-30' }))).status, 400);
  assertEquals((await handleExpiryRequest(makeRequest({ expiry_date: '2026-13-01' }))).status, 400);
  assertEquals((await handleExpiryRequest(makeRequest({ expiry_date: '2026-04-31' }))).status, 400);
  assertEquals((await handleExpiryRequest(makeRequest({ expiry_date: '2026-5-1' }))).status, 400);
  assertEquals((await handleExpiryRequest(makeRequest({ expiry_date: 'not-a-date' }))).status, 400);
  assertEquals((await handleExpiryRequest(makeRequest({ expiry_date: 20260501 }))).status, 400);
});

Deno.test('isValidIsoDate accepts real dates including leap day', () => {
  assertEquals(isValidIsoDate('2024-02-29'), true);
  assertEquals(isValidIsoDate('2026-02-29'), false);
  assertEquals(isValidIsoDate('2026-12-31'), true);
});

Deno.test('handleExpiryRequest accepts valid boundary days_remaining and expiry_date', async () => {
  const prevFetch = globalThis.fetch;
  const prevUrl = Deno.env.get('SUPABASE_URL');
  const prevAnon = Deno.env.get('SUPABASE_ANON_KEY');
  Deno.env.set('SUPABASE_URL', 'http://supabase.test');
  Deno.env.set('SUPABASE_ANON_KEY', 'anon-key');
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ status: 'ok' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });

  try {
    assertEquals(
      (await handleExpiryRequest(makeRequest({ days_remaining: -36500, expiry_date: '2026-12-31' })))
        .status,
      200,
    );
    assertEquals(
      (await handleExpiryRequest(makeRequest({ days_remaining: 36500, expiry_date: null })))
        .status,
      200,
    );
  } finally {
    globalThis.fetch = prevFetch;
    if (prevUrl === undefined) Deno.env.delete('SUPABASE_URL');
    else Deno.env.set('SUPABASE_URL', prevUrl);
    if (prevAnon === undefined) Deno.env.delete('SUPABASE_ANON_KEY');
    else Deno.env.set('SUPABASE_ANON_KEY', prevAnon);
  }
});
