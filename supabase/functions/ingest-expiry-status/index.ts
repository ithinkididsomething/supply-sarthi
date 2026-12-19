import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.1';
import { readJsonWithLimit } from '../_shared/http.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const VALID_STATUS = new Set(['ok', 'expiring_soon', 'expired']);
const MIN_DAYS_REMAINING = -36500;
const MAX_DAYS_REMAINING = 36500;

export function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export async function handleExpiryRequest(req: Request): Promise<Response> {
  if (req.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  }
  const authHeader = req.headers.get('authorization');
  if (!authHeader) {
    return Response.json({ error: 'Authentication required' }, { status: 401 });
  }

  const bodyResult = await readJsonWithLimit(req);
  if (!bodyResult.ok) {
    return Response.json({ error: bodyResult.error }, { status: bodyResult.status });
  }
  if (!bodyResult.data || typeof bodyResult.data !== 'object' || Array.isArray(bodyResult.data)) {
    return Response.json({ error: 'Invalid expiry contract payload' }, { status: 400 });
  }
  const body = bodyResult.data as Record<string, unknown>;

  const hasValidExpiryDate =
    body.expiry_date === undefined ||
    body.expiry_date === null ||
    (typeof body.expiry_date === 'string' && isValidIsoDate(body.expiry_date));

  if (
    typeof body.batch_id !== 'string' ||
    !UUID_RE.test(body.batch_id) ||
    typeof body.status !== 'string' ||
    !VALID_STATUS.has(body.status) ||
    typeof body.days_remaining !== 'number' ||
    !Number.isInteger(body.days_remaining) ||
    body.days_remaining < MIN_DAYS_REMAINING ||
    body.days_remaining > MAX_DAYS_REMAINING ||
    !hasValidExpiryDate ||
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
