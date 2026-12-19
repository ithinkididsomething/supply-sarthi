import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

const ENABLED_KEY = 'supply-sarthi:notifications-enabled:v1';
const SENT_KEY = 'supply-sarthi:notified-alerts:v1';
const CHANNEL_ID = 'supply-sarthi-alerts';

export interface AlertNotificationPayload {
  key: string;
  title: string;
  body: string;
}

function readSentKeys(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(SENT_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? (parsed as string[]) : []);
  } catch {
    return new Set();
  }
}

function writeSentKeys(keys: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    const arr = Array.from(keys).slice(-100);
    window.localStorage.setItem(SENT_KEY, JSON.stringify(arr));
  } catch {
    // Ignore storage errors
  }
}

function hashToNotificationId(key: string): number {
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 2_000_000_000 || 1;
}

export function isAlertNotificationsEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(ENABLED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setAlertNotificationsEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ENABLED_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

export async function ensureAndroidChannel(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.createChannel({
      id: CHANNEL_ID,
      name: 'Supply Sarthi Operational Alerts',
      description: 'Low stock, shelf-life expiry, and delivery alerts',
      importance: 4,
      vibration: true,
    });
  } catch {
    // Ignore channel errors on unsupported Android versions
  }
}

export async function requestAlertNotificationPermission(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      await ensureAndroidChannel();
      const status = await LocalNotifications.requestPermissions();
      const granted = status.display === 'granted';
      setAlertNotificationsEnabled(granted);
      return granted;
    } catch {
      return false;
    }
  }
  if (typeof window !== 'undefined' && 'Notification' in window) {
    try {
      if (Notification.permission === 'granted') {
        setAlertNotificationsEnabled(true);
        return true;
      }
      const res = await Notification.requestPermission();
      const granted = res === 'granted';
      setAlertNotificationsEnabled(granted);
      return granted;
    } catch {
      return false;
    }
  }
  return false;
}

export async function dispatchAlertNotification(payload: AlertNotificationPayload): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      await ensureAndroidChannel();
      await LocalNotifications.schedule({
        notifications: [
          {
            id: hashToNotificationId(payload.key),
            title: payload.title,
            body: payload.body,
            channelId: CHANNEL_ID,
            schedule: { at: new Date(Date.now() + 250) },
          },
        ],
      });
      return true;
    } catch {
      return false;
    }
  }
  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(payload.title, { body: payload.body, tag: payload.key });
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export async function notifyUnseenAlerts(items: AlertNotificationPayload[]): Promise<number> {
  if (!isAlertNotificationsEnabled() || items.length === 0) return 0;
  const sent = readSentKeys();
  let dispatched = 0;

  for (const item of items) {
    if (sent.has(item.key)) continue;
    const ok = await dispatchAlertNotification(item);
    if (ok) {
      sent.add(item.key);
      dispatched += 1;
      // Avoid flooding the shade on first enable — cap at 3 per batch
      if (dispatched >= 3) break;
    }
  }

  if (dispatched > 0) {
    writeSentKeys(sent);
  }
  return dispatched;
}

export function clearNotifiedAlertsCache(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SENT_KEY);
  } catch {
    // Ignore storage errors
  }
}
