import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { CV_AUTO_APPROVE, handleCvRequest, validateCvPayload } from './index.ts';

Deno.test('CV_AUTO_APPROVE is hard-wired to false', () => {
  assertEquals(CV_AUTO_APPROVE, false);
});

Deno.test('validateCvPayload rejects invalid confidence', () => {
  const res = validateCvPayload({
    organization_id: '11111111-1111-1111-1111-111111111111',
    event_id: '22222222-2222-2222-2222-222222222222',
    event_type: 'pallet_count',
    product_id: '33333333-3333-3333-3333-333333333333',
    warehouse_id: '44444444-4444-4444-4444-444444444444',
    quantity: 10,
    direction: 'inbound',
    confidence: 1.5,
    occurred_at: new Date().toISOString(),
  });
  assertEquals(res.ok, false);
});

Deno.test('handleCvRequest returns 401 without auth', async () => {
  const req = new Request('http://localhost/ingest-cv-event', { method: 'POST', body: '{}' });
  const resp = await handleCvRequest(req);
  assertEquals(resp.status, 401);
});

Deno.test('handleCvRequest rejects oversized JSON payloads with 413', async () => {
  const hugeBody = JSON.stringify({ pad: 'a'.repeat(20_000) });
  const req = new Request('http://localhost/ingest-cv-event', {
    method: 'POST',
    headers: { authorization: 'Bearer fake-token', 'content-type': 'application/json' },
    body: hugeBody,
  });
  const resp = await handleCvRequest(req);
  assertEquals(resp.status, 413);
});
