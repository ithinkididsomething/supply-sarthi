import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.1';
import { readJsonWithLimit } from '../_shared/http.ts';

export interface IngestLocationPayload {
  vehicle_id: string;
  shipment_id?: string | null;
  latitude: number;
  longitude: number;
  accuracy?: number | null;
  source: 'gps_device' | 'driver_mobile' | 'simulated' | 'manual';
  event_identifier: string;
  recorded_at: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_SOURCES = new Set(['gps_device', 'driver_mobile', 'simulated', 'manual']);

// Sliding-window per-vehicle rate limit: 30 requests per 60 seconds
// in-memory limit is per edge isolate (best-effort)
const RATE_LIMIT_MAX = 30;
const RATE_LIMIT_WINDOW_MS = 60_000;
const MAX_TRACKED_KEYS = 2_000;
const vehicleWindows = new Map<string, number[]>();

function pruneStaleWindows(nowMs: number): void {
  for (const [k, hits] of vehicleWindows.entries()) {
    const fresh = hits.filter((ts) => nowMs - ts < RATE_LIMIT_WINDOW_MS);
    if (fresh.length === 0) {
      vehicleWindows.delete(k);
    } else {
      vehicleWindows.set(k, fresh);
    }
  }
}

function getRecentHits(key: string, nowMs: number): number[] {
  const prev = vehicleWindows.get(key) ?? [];
  return prev.filter((ts) => nowMs - ts < RATE_LIMIT_WINDOW_MS);
}

export function isRateLimited(key: string, nowMs = Date.now()): boolean {
  const recent = getRecentHits(key, nowMs);
  if (recent.length > 0) {
    vehicleWindows.set(key, recent);
  } else {
    vehicleWindows.delete(key);
  }
  return recent.length >= RATE_LIMIT_MAX;
}

export function checkVehicleRateLimit(vehicleId: string, nowMs = Date.now()): boolean {
  if (vehicleWindows.size >= MAX_TRACKED_KEYS && !vehicleWindows.has(vehicleId)) {
    pruneStaleWindows(nowMs);
    if (vehicleWindows.size >= MAX_TRACKED_KEYS) {
      const oldestKey = vehicleWindows.keys().next().value;
      if (oldestKey !== undefined) {
        vehicleWindows.delete(oldestKey);
      }
    }
  }
  const recent = getRecentHits(vehicleId, nowMs);
  if (recent.length >= RATE_LIMIT_MAX) {
    vehicleWindows.set(vehicleId, recent);
    return false;
  }
  recent.push(nowMs);
  vehicleWindows.set(vehicleId, recent);
  return true;
}

export function resetRateLimitsForTests(): void {
  vehicleWindows.clear();
}

export function validateLocationPayload(
  raw: unknown,
): { ok: true; data: IngestLocationPayload } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Payload must be a JSON object' };
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.vehicle_id !== 'string' || !UUID_RE.test(obj.vehicle_id)) {
    return { ok: false, error: 'Invalid vehicle_id' };
  }
  if (
    obj.shipment_id !== undefined &&
    obj.shipment_id !== null &&
    (typeof obj.shipment_id !== 'string' || !UUID_RE.test(obj.shipment_id))
  ) {
    return { ok: false, error: 'Invalid shipment_id' };
  }
  if (typeof obj.latitude !== 'number' || obj.latitude < -90 || obj.latitude > 90) {
    return { ok: false, error: 'Latitude must be between -90 and 90' };
  }
  if (typeof obj.longitude !== 'number' || obj.longitude < -180 || obj.longitude > 180) {
    return { ok: false, error: 'Longitude must be between -180 and 180' };
  }
  if (
    obj.accuracy !== undefined &&
    obj.accuracy !== null &&
    (typeof obj.accuracy !== 'number' || obj.accuracy < 0)
  ) {
    return { ok: false, error: 'Accuracy must be non-negative' };
  }
  if (typeof obj.source !== 'string' || !VALID_SOURCES.has(obj.source)) {
    return { ok: false, error: 'Invalid tracking source' };
  }
  if (
    typeof obj.event_identifier !== 'string' ||
    obj.event_identifier.trim().length < 1 ||
    obj.event_identifier.trim().length > 120
  ) {
    return { ok: false, error: 'Invalid event_identifier' };
  }
  if (typeof obj.recorded_at !== 'string' || Number.isNaN(Date.parse(obj.recorded_at))) {
    return { ok: false, error: 'Invalid recorded_at ISO timestamp' };
  }

  return {
    ok: true,
    data: {
      vehicle_id: obj.vehicle_id,
      shipment_id: (obj.shipment_id as string | null | undefined) ?? null,
      latitude: obj.latitude,
      longitude: obj.longitude,
      accuracy: (obj.accuracy as number | null | undefined) ?? null,
      source: obj.source as IngestLocationPayload['source'],
      event_identifier: obj.event_identifier.trim(),
      recorded_at: obj.recorded_at,
    },
  };
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function handleRequest(req: Request): Promise<Response> {
  if (req.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  }

  const deviceToken = req.headers.get('x-device-token');
  const authHeader = req.headers.get('authorization');

  if (!deviceToken && !authHeader) {
    return Response.json({ error: 'Authentication required' }, { status: 401 });
  }

  const bodyResult = await readJsonWithLimit(req);
  if (!bodyResult.ok) {
    return Response.json({ error: bodyResult.error }, { status: bodyResult.status });
  }
  const body = bodyResult.data;

  const parsed = validateLocationPayload(body);
  if (!parsed.ok) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  try {
    if (deviceToken) {
      const tokenHash = await sha256Hex(deviceToken);
      const rateLimitKey = `token:${tokenHash}`;
      if (isRateLimited(rateLimitKey)) {
        return Response.json({ error: 'Rate limit exceeded for vehicle' }, { status: 429 });
      }
      const adminClient = createClient(supabaseUrl, serviceRoleKey);
      const { data, error } = await adminClient.rpc('ingest_location_event', {
        p_vehicle_id: parsed.data.vehicle_id,
        p_latitude: parsed.data.latitude,
        p_longitude: parsed.data.longitude,
        p_recorded_at: parsed.data.recorded_at,
        p_source: parsed.data.source,
        p_event_identifier: parsed.data.event_identifier,
        p_shipment_id: parsed.data.shipment_id,
        p_accuracy: parsed.data.accuracy,
        p_device_token_hash: tokenHash,
      });
      if (error) {
        if (error.code !== '42501') {
          checkVehicleRateLimit(rateLimitKey);
        }
        const status = error.code === '42501' ? 403 : 400;
        return Response.json({ error: 'Location ingestion rejected' }, { status });
      }
      checkVehicleRateLimit(rateLimitKey);
      return Response.json(data, { status: 200 });
    }

    const rateLimitKey = `vehicle:${parsed.data.vehicle_id}`;
    if (isRateLimited(rateLimitKey)) {
      return Response.json({ error: 'Rate limit exceeded for vehicle' }, { status: 429 });
    }
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader! } },
    });
    const { data, error } = await userClient.rpc('ingest_location_event', {
      p_vehicle_id: parsed.data.vehicle_id,
      p_latitude: parsed.data.latitude,
      p_longitude: parsed.data.longitude,
      p_recorded_at: parsed.data.recorded_at,
      p_source: parsed.data.source,
      p_event_identifier: parsed.data.event_identifier,
      p_shipment_id: parsed.data.shipment_id,
      p_accuracy: parsed.data.accuracy,
    });
    if (error) {
      if (error.code !== '42501' && !error.code?.startsWith('PGRST30')) {
        checkVehicleRateLimit(rateLimitKey);
      }
      const status = error.code === '42501' ? 403 : 400;
      return Response.json({ error: 'Location ingestion rejected' }, { status });
    }
    checkVehicleRateLimit(rateLimitKey);
    return Response.json(data, { status: 200 });
  } catch {
    return Response.json({ error: 'Internal ingestion failure' }, { status: 500 });
  }
}

if (import.meta.main) {
  Deno.serve(handleRequest);
}
