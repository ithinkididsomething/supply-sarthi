export interface ValidateResponse {
  valid: boolean;
  reason?: 'invalid' | 'expired' | 'revoked' | 'completed';
  company_name?: string;
  delivery_reference?: string;
  destination_summary?: string;
  participant_label?: string;
  default_duration_minutes?: number;
  max_duration_minutes?: number;
  update_interval_seconds?: number;
  link_expires_at?: string;
}

export interface StartResponse {
  session_id: string;
  session_token: string;
  status: 'active';
  expires_at: string;
  update_interval_seconds: number;
}

const API_BASE = (import.meta.env.VITE_CHECKIN_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';

async function postJson<T>(path: string, body: Record<string, unknown>): Promise<T> {
  if (!API_BASE) {
    throw new Error('Check-in API URL is not configured (VITE_CHECKIN_API_URL).');
  }
  const res = await fetch(`${API_BASE}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : `Request failed (${res.status})`);
  }
  return data as T;
}

export function validateLink(token: string) {
  return postJson<ValidateResponse>('validate', { token });
}

export function startSession(token: string, durationMinutes: number, intervalSeconds: number) {
  return postJson<StartResponse>('start', {
    token,
    consent_granted: true,
    duration_minutes: durationMinutes,
    update_interval_seconds: intervalSeconds,
  });
}

export function submitLocation(params: {
  sessionToken: string;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  deviceTimestamp: string;
  clientSampleId: string;
}) {
  return postJson<{ accepted: boolean; received_at: string }>('location', {
    session_token: params.sessionToken,
    latitude: params.latitude,
    longitude: params.longitude,
    accuracy: params.accuracy,
    device_timestamp: params.deviceTimestamp,
    client_sample_id: params.clientSampleId,
  });
}

export function stopSession(sessionToken: string) {
  return postJson<{ stopped: boolean; stopped_at: string }>('stop', {
    session_token: sessionToken,
  });
}
