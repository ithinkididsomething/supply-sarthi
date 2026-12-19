import { supabase } from '@/lib/supabase/client';

export type CheckinLinkStatus = 'active' | 'revoked' | 'expired' | 'completed';
export type CheckinSessionStatus = 'active' | 'stopped' | 'expired' | 'revoked' | 'completed';

export type CheckinFreshness =
  | 'live'
  | 'delayed'
  | 'stale'
  | 'sharing_stopped'
  | 'expired'
  | 'revoked'
  | 'completed';

export interface CheckinLinkRow {
  id: string;
  organization_id: string;
  shipment_id: string;
  participant_label: string;
  default_duration_minutes: number;
  max_duration_minutes: number;
  update_interval_seconds: number;
  status: CheckinLinkStatus;
  expires_at: string;
  revoked_at: string | null;
  last_opened_at: string | null;
  created_at: string;
}

export interface CheckinSessionRow {
  id: string;
  organization_id: string;
  shipment_id: string;
  link_id: string;
  duration_minutes: number;
  update_interval_seconds: number;
  status: CheckinSessionStatus;
  consent_timestamp: string;
  started_at: string;
  expires_at: string;
  stopped_at: string | null;
}

export interface CheckinLocationPoint {
  id?: string;
  session_id: string;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  device_timestamp: string | null;
  received_at: string;
}

export const checkinKeys = {
  shipment: (shipmentId: string) => ['delivery-checkin', shipmentId] as const,
};

const PORTAL_BASE =
  (import.meta.env.VITE_CHECKIN_PORTAL_URL as string | undefined)?.replace(/\/$/, '') ||
  (typeof window !== 'undefined' ? window.location.origin : 'https://checkin.supplysarthi.app');

async function sha256Hex(raw: string): Promise<string> {
  const bytes = new TextEncoder().encode(raw);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateSecureToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function buildCheckinUrl(rawToken: string): string {
  return `${PORTAL_BASE}/delivery/${encodeURIComponent(rawToken)}`;
}

export function buildWhatsAppShareUrl(shipmentNumber: string, shareUrl: string): string {
  const text =
    `Hello! Please use the following secure link to share your location for delivery reference ` +
    `${shipmentNumber}. Location sharing is temporary and will stop automatically when the session ` +
    `expires. Please review the information and grant permission only if you agree.\n\n${shareUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function classifyCheckinFreshness(params: {
  session: CheckinSessionRow | null;
  latestReceivedAt: string | null;
  nowMs?: number;
}): CheckinFreshness {
  const { session, latestReceivedAt, nowMs = Date.now() } = params;
  if (!session) return 'stale';
  if (session.status === 'completed') return 'completed';
  if (session.status === 'revoked') return 'revoked';
  if (session.status === 'stopped') return 'sharing_stopped';
  if (session.status === 'expired' || Date.parse(session.expires_at) <= nowMs) return 'expired';
  if (!latestReceivedAt) return 'delayed';

  const ageSec = (nowMs - Date.parse(latestReceivedAt)) / 1000;
  const interval = session.update_interval_seconds || 300;
  if (ageSec <= interval * 1.5) return 'live';
  if (ageSec <= interval * 3) return 'delayed';
  return 'stale';
}

// Untyped helper for new v2 table not yet regenerated in database.types.ts
const sb = supabase as unknown as {
  from: (table: string) => {
    select: (cols: string) => {
      eq: (col: string, val: string) => {
        order: (col: string, opts: { ascending: boolean }) => {
          limit: (n: number) => Promise<{ data: unknown[] | null; error: { message: string } | null }>;
        };
        maybeSingle: () => Promise<{ data: unknown; error: { message: string } | null }>;
      };
    };
    insert: (row: Record<string, unknown>) => {
      select: (cols: string) => {
        single: () => Promise<{ data: unknown; error: { message: string } | null }>;
      };
    };
    update: (row: Record<string, unknown>) => {
      eq: (col: string, val: string) => {
        eq: (col: string, val: string) => Promise<{ error: { message: string } | null }>;
      };
    };
  };
};

export async function fetchDeliveryCheckinState(shipmentId: string): Promise<{
  link: CheckinLinkRow | null;
  session: CheckinSessionRow | null;
  latest: CheckinLocationPoint | null;
  history: CheckinLocationPoint[];
}> {
  const { data: links } = await sb
    .from('delivery_checkin_links')
    .select(
      'id, organization_id, shipment_id, participant_label, default_duration_minutes, max_duration_minutes, update_interval_seconds, status, expires_at, revoked_at, last_opened_at, created_at',
    )
    .eq('shipment_id', shipmentId)
    .order('created_at', { ascending: false })
    .limit(1);

  const link = (links?.[0] as CheckinLinkRow | undefined) ?? null;

  const { data: sessions } = await sb
    .from('delivery_location_sessions')
    .select(
      'id, organization_id, shipment_id, link_id, duration_minutes, update_interval_seconds, status, consent_timestamp, started_at, expires_at, stopped_at',
    )
    .eq('shipment_id', shipmentId)
    .order('started_at', { ascending: false })
    .limit(1);

  const session = (sessions?.[0] as CheckinSessionRow | undefined) ?? null;

  if (!session) {
    return { link, session: null, latest: null, history: [] };
  }

  const { data: latestRaw } = await sb
    .from('delivery_latest_locations')
    .select('session_id, latitude, longitude, accuracy, device_timestamp, received_at')
    .eq('session_id', session.id)
    .maybeSingle();

  const { data: historyRaw } = await sb
    .from('delivery_location_history')
    .select('id, session_id, latitude, longitude, accuracy, device_timestamp, received_at')
    .eq('session_id', session.id)
    .order('received_at', { ascending: true })
    .limit(200);

  return {
    link,
    session,
    latest: (latestRaw as CheckinLocationPoint | null) ?? null,
    history: (historyRaw as CheckinLocationPoint[] | null) ?? [],
  };
}

export async function createDeliveryCheckinLink(params: {
  orgId: string;
  shipmentId: string;
  participantLabel?: string;
  defaultDurationMinutes?: number;
  maxDurationMinutes?: number;
  updateIntervalSeconds?: number;
  linkValidHours?: number;
}): Promise<{ link: CheckinLinkRow; shareUrl: string; rawToken: string }> {
  // Revoke any previous active link for this shipment (single active link policy)
  await sb
    .from('delivery_checkin_links')
    .update({ status: 'revoked', revoked_at: new Date().toISOString() })
    .eq('shipment_id', params.shipmentId)
    .eq('status', 'active');

  const rawToken = generateSecureToken();
  const tokenHash = await sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + (params.linkValidHours ?? 24) * 3_600_000).toISOString();

  const { data, error } = await sb
    .from('delivery_checkin_links')
    .insert({
      organization_id: params.orgId,
      shipment_id: params.shipmentId,
      participant_label: params.participantLabel ?? 'Primary Driver',
      token_hash: tokenHash,
      default_duration_minutes: params.defaultDurationMinutes ?? 120,
      max_duration_minutes: params.maxDurationMinutes ?? 240,
      update_interval_seconds: params.updateIntervalSeconds ?? 300,
      status: 'active',
      expires_at: expiresAt,
    })
    .select(
      'id, organization_id, shipment_id, participant_label, default_duration_minutes, max_duration_minutes, update_interval_seconds, status, expires_at, revoked_at, last_opened_at, created_at',
    )
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to create delivery check-in link');
  }

  return {
    link: data as CheckinLinkRow,
    shareUrl: buildCheckinUrl(rawToken),
    rawToken,
  };
}

export async function revokeDeliveryCheckinLink(linkId: string): Promise<void> {
  const nowIso = new Date().toISOString();
  await sb
    .from('delivery_checkin_links')
    .update({ status: 'revoked', revoked_at: nowIso })
    .eq('id', linkId)
    .eq('status', 'active');

  await sb
    .from('delivery_location_sessions')
    .update({ status: 'revoked', stopped_at: nowIso })
    .eq('link_id', linkId)
    .eq('status', 'active');
}

export async function endActiveCheckinSession(sessionId: string): Promise<void> {
  await sb
    .from('delivery_location_sessions')
    .update({ status: 'stopped', stopped_at: new Date().toISOString() })
    .eq('id', sessionId)
    .eq('status', 'active');
}
