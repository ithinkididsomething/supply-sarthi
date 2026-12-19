import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.1';
import { readJsonWithLimit } from '../_shared/http.ts';

const ALLOWED_INTERVALS = new Set([60, 300, 600, 900]);
const DEFAULT_ORIGINS = ['http://localhost:5174', 'http://localhost:5173', 'http://127.0.0.1:5174'];
const RATE_LIMIT_MAX = 20;
const RATE_LIMIT_WINDOW_MS = 60_000;
const rateWindows = new Map<string, number[]>();

export async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function randomToken(byteLen = 32): string {
  const arr = new Uint8Array(byteLen);
  crypto.getRandomValues(arr);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function checkRateLimit(key: string, nowMs = Date.now()): boolean {
  const prev = (rateWindows.get(key) ?? []).filter((ts) => nowMs - ts < RATE_LIMIT_WINDOW_MS);
  if (prev.length >= RATE_LIMIT_MAX) {
    rateWindows.set(key, prev);
    return false;
  }
  prev.push(nowMs);
  rateWindows.set(key, prev);
  return true;
}

export function validateGpsPayload(raw: unknown):
  | {
      ok: true;
      data: {
        session_token: string;
        latitude: number;
        longitude: number;
        accuracy: number | null;
        device_timestamp: string | null;
        client_sample_id: string | null;
      };
    }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Invalid JSON body' };
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.session_token !== 'string' || obj.session_token.length < 32) {
    return { ok: false, error: 'Missing or invalid session_token' };
  }
  if (
    typeof obj.latitude !== 'number' ||
    !Number.isFinite(obj.latitude) ||
    obj.latitude < -90 ||
    obj.latitude > 90
  ) {
    return { ok: false, error: 'Latitude must be between -90 and 90' };
  }
  if (
    typeof obj.longitude !== 'number' ||
    !Number.isFinite(obj.longitude) ||
    obj.longitude < -180 ||
    obj.longitude > 180
  ) {
    return { ok: false, error: 'Longitude must be between -180 and 180' };
  }
  const accuracy =
    obj.accuracy === undefined || obj.accuracy === null
      ? null
      : typeof obj.accuracy === 'number' && Number.isFinite(obj.accuracy) && obj.accuracy >= 0
        ? obj.accuracy
        : 'invalid';
  if (accuracy === 'invalid') {
    return { ok: false, error: 'Accuracy must be a non-negative number' };
  }
  let deviceTs: string | null = null;
  if (obj.device_timestamp !== undefined && obj.device_timestamp !== null) {
    if (typeof obj.device_timestamp !== 'string' || Number.isNaN(Date.parse(obj.device_timestamp))) {
      return { ok: false, error: 'Invalid device_timestamp' };
    }
    deviceTs = new Date(obj.device_timestamp).toISOString();
  }
  const sampleId =
    typeof obj.client_sample_id === 'string' && obj.client_sample_id.trim().length > 0
      ? obj.client_sample_id.trim().slice(0, 120)
      : null;

  return {
    ok: true,
    data: {
      session_token: obj.session_token,
      latitude: obj.latitude,
      longitude: obj.longitude,
      accuracy,
      device_timestamp: deviceTs,
      client_sample_id: sampleId,
    },
  };
}

function corsHeaders(req: Request): Record<string, string> {
  const configured = (Deno.env.get('ALLOWED_CHECKIN_ORIGINS') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const allowList = configured.length > 0 ? configured : DEFAULT_ORIGINS;
  const origin = req.headers.get('origin') ?? '';
  const allowOrigin = allowList.includes('*')
    ? '*'
    : allowList.includes(origin)
      ? origin
      : allowList[0];

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json',
  };
}

function json(req: Request, status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders(req) });
}

function getAdminClient() {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

async function logAudit(
  db: ReturnType<typeof getAdminClient>,
  organizationId: string,
  action: string,
  entityId: string,
  details: Record<string, unknown>,
) {
  await db.from('audit_logs').insert({
    organization_id: organizationId,
    action,
    entity_type: 'delivery_checkin',
    entity_id: entityId,
    details,
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(req) });
  }

  const url = new URL(req.url);
  const route = url.pathname.replace(/^.*\/delivery-checkin\/?/, '').replace(/\/$/, '');

  let db: ReturnType<typeof getAdminClient>;
  try {
    db = getAdminClient();
  } catch {
    return json(req, 500, { error: 'Server configuration error' });
  }

  // GET /status?session_token=...
  if (req.method === 'GET' && route === 'status') {
    const rawSessionToken = url.searchParams.get('session_token') ?? '';
    if (rawSessionToken.length < 32) {
      return json(req, 400, { error: 'Invalid session_token' });
    }
    const sessionHash = await sha256Hex(rawSessionToken);
    const { data: session } = await db
      .from('delivery_location_sessions')
      .select('id, status, started_at, expires_at, stopped_at, update_interval_seconds')
      .eq('session_token_hash', sessionHash)
      .maybeSingle();

    if (!session) return json(req, 404, { error: 'Session not found' });

    const nowMs = Date.now();
    const expired = session.status === 'active' && Date.parse(session.expires_at) <= nowMs;
    if (expired) {
      await db
        .from('delivery_location_sessions')
        .update({ status: 'expired', stopped_at: new Date().toISOString() })
        .eq('id', session.id);
    }

    const { data: latest } = await db
      .from('delivery_latest_locations')
      .select('latitude, longitude, accuracy, received_at')
      .eq('session_id', session.id)
      .maybeSingle();

    return json(req, 200, {
      session_id: session.id,
      status: expired ? 'expired' : session.status,
      started_at: session.started_at,
      expires_at: session.expires_at,
      stopped_at: session.stopped_at,
      update_interval_seconds: session.update_interval_seconds,
      last_received_at: latest?.received_at ?? null,
      last_accuracy: latest?.accuracy ?? null,
    });
  }

  if (req.method !== 'POST') {
    return json(req, 405, { error: 'Method not allowed' });
  }

  const parsed = await readJsonWithLimit(req);
  if (!parsed.ok) {
    return json(req, parsed.status, { error: parsed.error });
  }
  const body = (parsed.data ?? {}) as Record<string, unknown>;

  // POST /validate
  if (route === 'validate') {
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    if (token.length < 32) {
      return json(req, 400, { error: 'Invalid link token' });
    }
    const tokenHash = await sha256Hex(token);
    const { data: link } = await db
      .from('delivery_checkin_links')
      .select(
        'id, organization_id, shipment_id, participant_label, default_duration_minutes, max_duration_minutes, update_interval_seconds, status, expires_at, revoked_at',
      )
      .eq('token_hash', tokenHash)
      .maybeSingle();

    if (!link) return json(req, 404, { error: 'invalid', message: 'Check-in link not found' });

    const { data: shipment } = await db
      .from('shipments')
      .select('shipment_number, destination_address, shipment_status')
      .eq('id', link.shipment_id)
      .maybeSingle();

    const { data: org } = await db
      .from('organizations')
      .select('name')
      .eq('id', link.organization_id)
      .maybeSingle();

    if (!shipment) return json(req, 404, { error: 'invalid', message: 'Delivery not found' });

    if (shipment.shipment_status === 'delivered') {
      return json(req, 200, { valid: false, reason: 'completed', delivery_reference: shipment.shipment_number });
    }
    if (link.status === 'revoked' || link.revoked_at || shipment.shipment_status === 'cancelled') {
      return json(req, 200, { valid: false, reason: 'revoked', delivery_reference: shipment.shipment_number });
    }
    if (link.status === 'expired' || Date.parse(link.expires_at) <= Date.now()) {
      return json(req, 200, { valid: false, reason: 'expired', delivery_reference: shipment.shipment_number });
    }

    await db
      .from('delivery_checkin_links')
      .update({ last_opened_at: new Date().toISOString() })
      .eq('id', link.id);
    await logAudit(db, link.organization_id, 'checkin.link_opened', link.id, {
      shipment_number: shipment.shipment_number,
    });

    return json(req, 200, {
      valid: true,
      company_name: org?.name ?? 'Supply Sarthi',
      delivery_reference: shipment.shipment_number,
      destination_summary: shipment.destination_address.split(',').slice(-2).join(', ').trim() || shipment.destination_address,
      participant_label: link.participant_label,
      default_duration_minutes: link.default_duration_minutes,
      max_duration_minutes: link.max_duration_minutes,
      update_interval_seconds: link.update_interval_seconds,
      link_expires_at: link.expires_at,
    });
  }

  // POST /start
  if (route === 'start') {
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    const consent = body.consent_granted === true;
    if (token.length < 32 || !consent) {
      return json(req, 400, { error: 'Explicit driver consent and valid token are required' });
    }
    const tokenHash = await sha256Hex(token);
    const { data: link } = await db
      .from('delivery_checkin_links')
      .select(
        'id, organization_id, shipment_id, delivery_token_id, default_duration_minutes, max_duration_minutes, update_interval_seconds, status, expires_at, revoked_at',
      )
      .eq('token_hash', tokenHash)
      .maybeSingle();

    if (!link) return json(req, 404, { error: 'invalid' });
    if (link.status !== 'active' || link.revoked_at || Date.parse(link.expires_at) <= Date.now()) {
      return json(req, 403, { error: 'link_inactive' });
    }

    const reqDuration = Number(body.duration_minutes ?? link.default_duration_minutes);
    const durationMinutes = Math.min(
      Math.max(Number.isFinite(reqDuration) ? Math.round(reqDuration) : link.default_duration_minutes, 15),
      link.max_duration_minutes,
    );
    const intervalSec = ALLOWED_INTERVALS.has(Number(body.update_interval_seconds))
      ? Number(body.update_interval_seconds)
      : link.update_interval_seconds;

    // Close any previous active session on this link before issuing the new one
    await db
      .from('delivery_location_sessions')
      .update({ status: 'stopped', stopped_at: new Date().toISOString() })
      .eq('link_id', link.id)
      .eq('status', 'active');

    const rawSessionToken = randomToken(32);
    const sessionTokenHash = await sha256Hex(rawSessionToken);
    const now = new Date();
    const expiresAt = new Date(
      Math.min(now.getTime() + durationMinutes * 60_000, Date.parse(link.expires_at)),
    );

    const { data: session, error: insertErr } = await db
      .from('delivery_location_sessions')
      .insert({
        organization_id: link.organization_id,
        shipment_id: link.shipment_id,
        delivery_token_id: link.delivery_token_id,
        link_id: link.id,
        session_token_hash: sessionTokenHash,
        duration_minutes: durationMinutes,
        update_interval_seconds: intervalSec,
        status: 'active',
        consent_timestamp: now.toISOString(),
        started_at: now.toISOString(),
        expires_at: expiresAt.toISOString(),
      })
      .select('id, expires_at, update_interval_seconds, status')
      .single();

    if (insertErr || !session) {
      return json(req, 500, { error: 'Failed to create sharing session' });
    }

    await logAudit(db, link.organization_id, 'checkin.session_started', session.id, {
      shipment_id: link.shipment_id,
      duration_minutes: durationMinutes,
      update_interval_seconds: intervalSec,
    });

    return json(req, 200, {
      session_id: session.id,
      session_token: rawSessionToken,
      status: session.status,
      expires_at: session.expires_at,
      update_interval_seconds: session.update_interval_seconds,
    });
  }

  // POST /location
  if (route === 'location') {
    const validated = validateGpsPayload(body);
    if (!validated.ok) return json(req, 400, { error: validated.error });
    const d = validated.data;

    const sessionHash = await sha256Hex(d.session_token);
    if (!checkRateLimit(sessionHash)) {
      return json(req, 429, { error: 'Too many location updates' });
    }

    const { data: session } = await db
      .from('delivery_location_sessions')
      .select('id, organization_id, shipment_id, status, expires_at')
      .eq('session_token_hash', sessionHash)
      .maybeSingle();

    if (!session) return json(req, 404, { error: 'session_not_found' });
    if (session.status !== 'active') return json(req, 403, { error: 'session_inactive', status: session.status });
    if (Date.parse(session.expires_at) <= Date.now()) {
      await db
        .from('delivery_location_sessions')
        .update({ status: 'expired', stopped_at: new Date().toISOString() })
        .eq('id', session.id);
      await logAudit(db, session.organization_id, 'checkin.session_expired', session.id, {
        shipment_id: session.shipment_id,
      });
      return json(req, 403, { error: 'session_expired' });
    }

    const receivedAt = new Date().toISOString();
    const { error: histErr } = await db.from('delivery_location_history').insert({
      organization_id: session.organization_id,
      session_id: session.id,
      latitude: d.latitude,
      longitude: d.longitude,
      accuracy: d.accuracy,
      device_timestamp: d.device_timestamp,
      received_at: receivedAt,
      client_sample_id: d.client_sample_id,
    });

    if (histErr && !histErr.message.includes('duplicate')) {
      return json(req, 500, { error: 'Failed to store location sample' });
    }

    await db.from('delivery_latest_locations').upsert(
      {
        session_id: session.id,
        organization_id: session.organization_id,
        shipment_id: session.shipment_id,
        latitude: d.latitude,
        longitude: d.longitude,
        accuracy: d.accuracy,
        device_timestamp: d.device_timestamp,
        received_at: receivedAt,
      },
      { onConflict: 'session_id' },
    );

    return json(req, 200, { accepted: true, received_at: receivedAt });
  }

  // POST /stop
  if (route === 'stop') {
    const rawSessionToken = typeof body.session_token === 'string' ? body.session_token : '';
    if (rawSessionToken.length < 32) return json(req, 400, { error: 'Invalid session_token' });
    const sessionHash = await sha256Hex(rawSessionToken);
    const { data: session } = await db
      .from('delivery_location_sessions')
      .select('id, organization_id, shipment_id, status')
      .eq('session_token_hash', sessionHash)
      .maybeSingle();

    if (!session) return json(req, 404, { error: 'session_not_found' });

    const stoppedAt = new Date().toISOString();
    await db
      .from('delivery_location_sessions')
      .update({ status: 'stopped', stopped_at: stoppedAt })
      .eq('id', session.id);

    await logAudit(db, session.organization_id, 'checkin.session_stopped', session.id, {
      shipment_id: session.shipment_id,
    });

    return json(req, 200, { stopped: true, stopped_at: stoppedAt });
  }

  return json(req, 404, { error: 'Unknown delivery-checkin endpoint' });
});
