import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.1';
import { readJsonWithLimit } from '../_shared/http.ts';

export const CV_AUTO_APPROVE = false;
export const CV_CONFIDENCE_THRESHOLD = 0.85;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface CvEventContractPayload {
  contract_version: '1.0';
  organization_id: string;
  event_id: string;
  event_type: string;
  product_id: string;
  batch_id?: string | null;
  quantity: number;
  direction: 'inbound' | 'outbound';
  warehouse_id: string;
  location_id?: string | null;
  occurred_at: string;
  confidence: number;
}

export function validateCvPayload(
  raw: unknown,
): { ok: true; data: CvEventContractPayload } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Payload must be a JSON object' };
  }
  const o = raw as Record<string, unknown>;
  if (typeof o.organization_id !== 'string' || !UUID_RE.test(o.organization_id)) {
    return { ok: false, error: 'Invalid organization_id' };
  }
  if (typeof o.event_id !== 'string' || !UUID_RE.test(o.event_id)) {
    return { ok: false, error: 'Invalid event_id' };
  }
  if (typeof o.event_type !== 'string' || o.event_type.trim().length < 2) {
    return { ok: false, error: 'Invalid event_type' };
  }
  if (typeof o.product_id !== 'string' || !UUID_RE.test(o.product_id)) {
    return { ok: false, error: 'Invalid product_id' };
  }
  if (typeof o.warehouse_id !== 'string' || !UUID_RE.test(o.warehouse_id)) {
    return { ok: false, error: 'Invalid warehouse_id' };
  }
  if (typeof o.quantity !== 'number' || o.quantity <= 0) {
    return { ok: false, error: 'Quantity must be positive' };
  }
  if (o.direction !== 'inbound' && o.direction !== 'outbound') {
    return { ok: false, error: 'Direction must be inbound or outbound' };
  }
  if (typeof o.confidence !== 'number' || o.confidence < 0 || o.confidence > 1) {
    return { ok: false, error: 'Confidence must be between 0 and 1' };
  }
  if (typeof o.occurred_at !== 'string' || Number.isNaN(Date.parse(o.occurred_at))) {
    return { ok: false, error: 'Invalid occurred_at' };
  }

  return {
    ok: true,
    data: {
      contract_version: '1.0',
      organization_id: o.organization_id,
      event_id: o.event_id,
      event_type: o.event_type.trim(),
      product_id: o.product_id,
      batch_id: typeof o.batch_id === 'string' && UUID_RE.test(o.batch_id) ? o.batch_id : null,
      quantity: o.quantity,
      direction: o.direction,
      warehouse_id: o.warehouse_id,
      location_id:
        typeof o.location_id === 'string' && UUID_RE.test(o.location_id) ? o.location_id : null,
      occurred_at: o.occurred_at,
      confidence: o.confidence,
    },
  };
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function handleCvRequest(req: Request): Promise<Response> {
  if (req.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  }
  const clientKey = req.headers.get('x-integration-key');
  const authHeader = req.headers.get('authorization');
  if (!clientKey && !authHeader) {
    return Response.json({ error: 'Authentication required' }, { status: 401 });
  }

  const bodyResult = await readJsonWithLimit(req);
  if (!bodyResult.ok) {
    return Response.json({ error: bodyResult.error }, { status: bodyResult.status });
  }
  const body = bodyResult.data;

  const parsed = validateCvPayload(body);
  if (!parsed.ok) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  const client = clientKey
    ? createClient(supabaseUrl, serviceRoleKey)
    : createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: authHeader! } },
      });

  const keyHash = clientKey ? await sha256Hex(clientKey) : null;
  const { data, error } = await client.rpc('ingest_cv_event_record', {
    p_org_id: parsed.data.organization_id,
    p_event_id: parsed.data.event_id,
    p_event_type: parsed.data.event_type,
    p_product_id: parsed.data.product_id,
    p_batch_id: parsed.data.batch_id,
    p_warehouse_id: parsed.data.warehouse_id,
    p_location_id: parsed.data.location_id,
    p_quantity: parsed.data.quantity,
    p_direction: parsed.data.direction,
    p_confidence: parsed.data.confidence,
    p_occurred_at: parsed.data.occurred_at,
    p_raw_payload: body,
    p_client_key_hash: keyHash,
  });

  if (error) {
    return Response.json({ error: 'CV ingestion rejected' }, { status: error.code === '42501' ? 403 : 400 });
  }
  return Response.json({ ...data, auto_approve: CV_AUTO_APPROVE }, { status: 200 });
}

if (import.meta.main) {
  Deno.serve(handleCvRequest);
}
