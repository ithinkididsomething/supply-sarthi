import { useCallback, useEffect, useRef, useState } from 'react';
import {
  startSession,
  stopSession,
  submitLocation,
  validateLink,
  type ValidateResponse,
} from './api';

type PortalState =
  | 'loading'
  | 'invalid'
  | 'ready'
  | 'requesting_permission'
  | 'active'
  | 'gps_error'
  | 'stopped'
  | 'expired'
  | 'completed';

const DURATION_OPTIONS = [30, 60, 120, 240];

function extractToken(): string {
  const m = window.location.pathname.match(/\/delivery\/([^/?#]+)/);
  return m ? decodeURIComponent(m[1]) : '';
}

function formatRemaining(ms: number): string {
  if (ms <= 0) return '00:00';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return h > 0
    ? `${h}h ${String(m).padStart(2, '0')}m`
    : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function App() {
  const token = extractToken();
  const [state, setState] = useState<PortalState>('loading');
  const [meta, setMeta] = useState<ValidateResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [duration, setDuration] = useState(120);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [expiresAtMs, setExpiresAtMs] = useState<number>(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [lastAccuracy, setLastAccuracy] = useState<number | null>(null);
  const [online, setOnline] = useState<boolean>(() => navigator.onLine);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [intervalSec, setIntervalSec] = useState(300);

  const timerRef = useRef<number | null>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!token) {
      setState('invalid');
      setErrorMsg('Missing delivery check-in token in URL.');
      return;
    }
    let cancelled = false;
    validateLink(token)
      .then((res) => {
        if (cancelled) return;
        setMeta(res);
        if (!res.valid) {
          if (res.reason === 'completed') setState('completed');
          else if (res.reason === 'expired') setState('expired');
          else {
            setState('invalid');
            setErrorMsg('This check-in link has been revoked or is no longer valid.');
          }
          return;
        }
        setDuration(res.default_duration_minutes ?? 120);
        setIntervalSec(res.update_interval_seconds ?? 300);
        setState('ready');
      })
      .catch((err) => {
        if (cancelled) return;
        setState('invalid');
        setErrorMsg(err instanceof Error ? err.message : 'Unable to validate link.');
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    if (state !== 'active') return;
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [state]);

  useEffect(() => {
    if (state === 'active' && expiresAtMs > 0 && nowMs >= expiresAtMs) {
      clearTimer();
      setState('expired');
    }
  }, [state, expiresAtMs, nowMs]);

  const sendCurrentPosition = useCallback(async (activeToken: string) => {
    if (!navigator.geolocation) {
      setState('gps_error');
      setErrorMsg('This browser does not support GPS location sharing.');
      return false;
    }

    return new Promise<boolean>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const sampleId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
          try {
            const res = await submitLocation({
              sessionToken: activeToken,
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              accuracy: Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null,
              deviceTimestamp: new Date(pos.timestamp).toISOString(),
              clientSampleId: sampleId,
            });
            setLastUpdated(res.received_at);
            setLastAccuracy(Math.round(pos.coords.accuracy));
            setSyncError(null);
            resolve(true);
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Failed to send location.';
            if (msg.includes('expired')) {
              clearTimer();
              setState('expired');
            } else if (msg.includes('inactive')) {
              clearTimer();
              setState('stopped');
            } else {
              setSyncError('Unable to reach server — your last update may be delayed.');
            }
            resolve(false);
          }
        },
        (geoErr) => {
          if (geoErr.code === geoErr.PERMISSION_DENIED) {
            setErrorMsg(
              'Location permission was denied. Enable location access for this site in your browser settings and try again.',
            );
          } else {
            setErrorMsg('GPS signal is unavailable right now. Please move to an open area and retry.');
          }
          setState('gps_error');
          resolve(false);
        },
        { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
      );
    });
  }, []);

  const handleStart = async () => {
    setErrorMsg(null);
    setState('requesting_permission');
    if (!navigator.geolocation) {
      setState('gps_error');
      setErrorMsg('Geolocation is not supported by this browser.');
      return;
    }

    // Request permission & confirm real GPS reading BEFORE starting backend session
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const started = await startSession(token, duration, intervalSec);
          setSessionToken(started.session_token);
          setExpiresAtMs(Date.parse(started.expires_at));
          setIntervalSec(started.update_interval_seconds);
          const sent = await submitLocation({
            sessionToken: started.session_token,
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null,
            deviceTimestamp: new Date(pos.timestamp).toISOString(),
            clientSampleId: `init-${Date.now()}`,
          });
          setLastUpdated(sent.received_at);
          setLastAccuracy(Math.round(pos.coords.accuracy));
          setSyncError(null);
          setState('active');

          clearTimer();
          timerRef.current = window.setInterval(() => {
            void sendCurrentPosition(started.session_token);
          }, started.update_interval_seconds * 1000);
        } catch (err) {
          setState('invalid');
          setErrorMsg(err instanceof Error ? err.message : 'Unable to start sharing session.');
        }
      },
      (geoErr) => {
        setErrorMsg(
          geoErr.code === geoErr.PERMISSION_DENIED
            ? 'Location permission was denied. Enable location access in your browser settings and tap Retry.'
            : 'GPS position could not be obtained. Please check location services and retry.',
        );
        setState('gps_error');
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
  };

  const handleStop = async () => {
    clearTimer();
    if (sessionToken) {
      await stopSession(sessionToken).catch(() => undefined);
    }
    setState('stopped');
  };

  useEffect(() => clearTimer, []);

  const maxDuration = meta?.max_duration_minutes ?? 240;
  const availableDurations = DURATION_OPTIONS.filter((d) => d <= maxDuration);

  return (
    <main className="card">
      <div className="brand">
        <div className="brand-mark">SS</div>
        <div>
          <div style={{ fontWeight: 700, fontSize: 15 }}>{meta?.company_name ?? 'Supply Sarthi'}</div>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Delivery Check-in Portal</div>
        </div>
      </div>

      {state === 'loading' && (
        <>
          <h1>Validating Delivery Link…</h1>
          <p>Please wait while we verify your check-in request.</p>
        </>
      )}

      {state === 'invalid' && (
        <>
          <span className="badge badge-err">Invalid Link</span>
          <h1>Link Unavailable</h1>
          <p>{errorMsg ?? 'This delivery link is invalid or has been revoked.'}</p>
        </>
      )}

      {state === 'completed' && (
        <>
          <span className="badge badge-ok">Completed</span>
          <h1>Delivery Completed</h1>
          <p>
            Delivery <strong>{meta?.delivery_reference}</strong> is already complete. Location sharing is closed.
          </p>
        </>
      )}

      {state === 'expired' && (
        <>
          <span className="badge badge-warn">Expired</span>
          <h1>Session Expired</h1>
          <p>Your temporary location-sharing session has ended. No further GPS coordinates are being sent.</p>
        </>
      )}

      {state === 'stopped' && (
        <>
          <span className="badge badge-warn">Sharing Stopped</span>
          <h1>Location Sharing Stopped</h1>
          <p>You have stopped sharing your location for this delivery. You may close this page.</p>
        </>
      )}

      {state === 'ready' && meta && (
        <>
          <h1>Share Your Delivery Location</h1>
          <p>
            Allow temporary location sharing so our receiving and management team can coordinate your delivery.
          </p>

          <div className="info-box">
            <div className="info-row">
              <span className="info-label">Delivery Ref</span>
              <span className="info-val">{meta.delivery_reference}</span>
            </div>
            <div className="info-row">
              <span className="info-label">Destination</span>
              <span className="info-val">{meta.destination_summary}</span>
            </div>
            <div className="info-row">
              <span className="info-label">Update Interval</span>
              <span className="info-val">Every {Math.round(intervalSec / 60)} min</span>
            </div>
          </div>

          <div style={{ fontSize: 13, fontWeight: 600 }}>Sharing duration</div>
          <div className="duration-grid">
            {availableDurations.map((mins) => (
              <button
                key={mins}
                type="button"
                className={`pill-btn ${duration === mins ? 'active' : ''}`}
                onClick={() => setDuration(mins)}
              >
                {mins < 60 ? `${mins}m` : `${mins / 60}h`}
              </button>
            ))}
          </div>

          <button type="button" className="btn btn-primary" onClick={() => void handleStart()}>
            Start Sharing Location
          </button>

          <div className="privacy-note">
            <strong>Privacy &amp; Consent:</strong> Location is collected only after you tap Start Sharing,
            shared solely with authorized Supply Sarthi dispatch/management staff, and stops automatically
            when the timer expires, you tap Stop, or delivery is completed. Keeping this browser tab open
            is required for foreground updates.
          </div>
        </>
      )}

      {state === 'requesting_permission' && (
        <>
          <span className="badge badge-warn">Permission Requested</span>
          <h1>Allow Browser Location</h1>
          <p>Tap &ldquo;Allow&rdquo; when your browser prompts for location access to begin check-in.</p>
        </>
      )}

      {state === 'gps_error' && (
        <>
          <span className="badge badge-err">GPS Unavailable</span>
          <h1>Could Not Access Location</h1>
          <p>{errorMsg}</p>
          <button type="button" className="btn btn-primary" onClick={() => void handleStart()}>
            Retry Location Permission
          </button>
        </>
      )}

      {state === 'active' && (
        <>
          <span className={`badge ${online && !syncError ? 'badge-ok' : 'badge-warn'}`}>
            {online && !syncError ? 'Sharing Active' : 'Connection Interrupted'}
          </span>
          <h1>{meta?.delivery_reference ?? 'Active Delivery'}</h1>
          <p>Keep this page open while en route. Mobile browsers may pause updates if the screen locks or tab closes.</p>

          <div className="info-box">
            <div className="info-row">
              <span className="info-label">Remaining</span>
              <span className="info-val">{formatRemaining(expiresAtMs - nowMs)}</span>
            </div>
            <div className="info-row">
              <span className="info-label">Last Update</span>
              <span className="info-val">
                {lastUpdated ? new Date(lastUpdated).toLocaleTimeString() : 'Sending…'}
              </span>
            </div>
            <div className="info-row">
              <span className="info-label">GPS Accuracy</span>
              <span className="info-val">{lastAccuracy !== null ? `±${lastAccuracy} m` : '—'}</span>
            </div>
            <div className="info-row">
              <span className="info-label">Connection</span>
              <span className="info-val">{online ? (syncError ? 'Retrying' : 'Online') : 'Offline'}</span>
            </div>
          </div>

          {syncError && <p style={{ color: 'var(--err-text)', fontWeight: 600 }}>{syncError}</p>}

          <button type="button" className="btn btn-danger" onClick={() => void handleStop()}>
            Stop Sharing
          </button>
          {sessionToken && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => void sendCurrentPosition(sessionToken)}
            >
              Send Location Now
            </button>
          )}
        </>
      )}
    </main>
  );
}
