import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_STATUS = new Set(['ok', 'expiring_soon', 'expired']);

export async function handleExpiryRequest(req: Request): Promise<Response> {
  if (req.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  }
  const authHeader = req.headers.get('authorization');
  if (!authHeader) {
    return Response.json({ error: 'Authentication required' }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (
    typeof body.batch_id !== 'string' ||
    !UUID_RE.test(body.batch_id) ||
    typeof body.status !== 'string' ||
    !VALID_STATUS.has(body.status) ||
    typeof body.days_remaining !== 'number' ||
    !Number.isInteger(body.days_remaining) ||
    typeof body.computed_at !== 'string' ||
    Number.isNaN(Date.parse(body.computed_at))
  ) {
    return Response.json({ error: 'Invalid expiry contract payload' }, { status: 400 });
  }

  const client = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    { global: { headers: { Authorization: authHeader } } },
  );

  const { data, error } = await client.rpc('upsert_batch_expiry_status', {
    p_batch_id: body.batch_id,
    p_expiry_date: typeof body.expiry_date === 'string' ? body.expiry_date : null,
    p_status: body.status,
    p_days_remaining: body.days_remaining,
    p_computed_at: body.computed_at,
    p_source_version: typeof body.source_version === 'string' ? body.source_version : '1.0',
  });

  if (error) {
    return Response.json({ error: 'Expiry ingestion rejected' }, { status: error.code === '42501' ? 403 : 400 });
  }
  return Response.json(data, { status: 200 });
}

if (import.meta.main) {
  Deno.serve(handleExpiryRequest);
}
