import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { handleExpiryRequest } from './index.ts';

Deno.test('handleExpiryRequest returns 401 without auth header', async () => {
  const req = new Request('http://localhost/ingest-expiry-status', { method: 'POST', body: '{}' });
  const resp = await handleExpiryRequest(req);
  assertEquals(resp.status, 401);
});

Deno.test('handleExpiryRequest rejects non-integer days_remaining', async () => {
  const req = new Request('http://localhost/ingest-expiry-status', {
    method: 'POST',
    headers: { Authorization: 'Bearer fake-token', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      batch_id: '11111111-1111-1111-1111-111111111111',
      status: 'expiring_soon',
      days_remaining: 4.5,
      computed_at: new Date().toISOString(),
    }),
  });
  const resp = await handleExpiryRequest(req);
  assertEquals(resp.status, 400);
});
