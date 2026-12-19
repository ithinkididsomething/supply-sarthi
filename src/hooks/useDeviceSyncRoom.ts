import type { RealtimeChannel } from '@supabase/supabase-js';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  appendDetectHistory,
  type DetectHistoryEntry,
} from '@/lib/qr/detectHistory';
import { parseSupplySarthiQr } from '@/lib/qr/productQrSchema';
import { supabase } from '@/lib/supabase/client';

export type SyncRoomStatus = 'disconnected' | 'connecting' | 'connected' | 'local';

const SYNC_CODE_STORAGE_KEY = 'supply-sarthi:sync-code:v1';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SYNC_CODE_LENGTH = 8;
const MAX_REMOTE_PAYLOAD_CHARS = 8192;

export function normalizeSyncCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16);
}

export function generateSyncCode(): string {
  const bytes = new Uint8Array(SYNC_CODE_LENGTH);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < SYNC_CODE_LENGTH; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < SYNC_CODE_LENGTH; i += 1) {
    suffix += CODE_ALPHABET[bytes[i]! % CODE_ALPHABET.length];
  }
  return `SS-${suffix}`;
}

function readStoredCode(): string {
  if (typeof window === 'undefined') return '';
  try {
    return normalizeSyncCode(window.localStorage.getItem(SYNC_CODE_STORAGE_KEY) ?? '');
  } catch {
    return '';
  }
}

function writeStoredCode(code: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (code) {
      window.localStorage.setItem(SYNC_CODE_STORAGE_KEY, code);
    } else {
      window.localStorage.removeItem(SYNC_CODE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

const isRemoteSupabaseConfigured = Boolean(
  import.meta.env.VITE_SUPABASE_URL &&
    import.meta.env.VITE_SUPABASE_ANON_KEY &&
    !String(import.meta.env.VITE_SUPABASE_URL).includes('127.0.0.1:54321'),
);

/**
 * Cross-account, account-agnostic Device Link powered by Supabase Realtime Broadcast.
 * Works identically between same accounts, different accounts, or Demo Mode.
 */
export function useDeviceSyncRoom(onRemoteDetection?: (entry: DetectHistoryEntry) => void) {
  const hookId = useId().replace(/:/g, '');
  const senderIdRef = useRef<string>(`dev-${hookId}`);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const onRemoteRef = useRef(onRemoteDetection);

  useEffect(() => {
    onRemoteRef.current = onRemoteDetection;
  }, [onRemoteDetection]);

  useEffect(() => {
    if (typeof window !== 'undefined' && senderIdRef.current === `dev-${hookId}`) {
      senderIdRef.current = `dev-${hookId}-${Math.random().toString(36).slice(2, 7)}`;
    }
  }, [hookId]);

  const [syncCode, setSyncCode] = useState<string>(() => readStoredCode());
  const [channelStatus, setChannelStatus] = useState<'connecting' | 'connected' | 'local'>('connecting');
  const [lastReceivedAt, setLastReceivedAt] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const pendingQueueRef = useRef<DetectHistoryEntry[]>([]);
  const isSubscribedRef = useRef(false);

  const status: SyncRoomStatus = !syncCode
    ? 'disconnected'
    : !isRemoteSupabaseConfigured
      ? 'local'
      : channelStatus;

  useEffect(() => {
    if (!syncCode || !isRemoteSupabaseConfigured) {
      isSubscribedRef.current = false;
      return;
    }

    let disposed = false;
    let retryTimer: number | null = null;
    isSubscribedRef.current = false;
    const channelName = `sync-room:${syncCode}`;
    const channel = supabase.channel(channelName, {
      config: { broadcast: { self: false, ack: false } },
    });

    channel.on('broadcast', { event: 'detection' }, (payload) => {
      const data = payload?.payload as
        | { senderId?: string; entry?: Partial<DetectHistoryEntry> }
        | undefined;
      if (
        !data?.entry?.raw ||
        typeof data.entry.raw !== 'string' ||
        data.entry.raw.length > MAX_REMOTE_PAYLOAD_CHARS ||
        data.senderId === senderIdRef.current
      ) {
        return;
      }

      const format = data.entry.format ?? 'QR_JSON_V1';
      if (format === 'QR_JSON_V1' && !parseSupplySarthiQr(data.entry.raw).ok) {
        return;
      }

      const saved = appendDetectHistory({
        raw: data.entry.raw,
        format,
        sku: typeof data.entry.sku === 'string' ? data.entry.sku.slice(0, 80) : undefined,
        name: typeof data.entry.name === 'string' ? data.entry.name.slice(0, 160) : undefined,
        barcode:
          typeof data.entry.barcode === 'string' ? data.entry.barcode.slice(0, 80) : undefined,
        batchNumber:
          typeof data.entry.batchNumber === 'string'
            ? data.entry.batchNumber.slice(0, 80)
            : undefined,
        scenario: data.entry.scenario,
        source: 'linked',
      });
      setLastReceivedAt(new Date().toISOString());
      if (saved && onRemoteRef.current) {
        onRemoteRef.current(saved);
      }
    });

    channel.subscribe((subStatus) => {
      if (disposed) return;
      if (subStatus === 'SUBSCRIBED') {
        isSubscribedRef.current = true;
        setChannelStatus('connected');
        // Flush any detections queued while connecting
        const queued = pendingQueueRef.current.splice(0);
        for (const item of queued) {
          void channel
            .send({
              type: 'broadcast',
              event: 'detection',
              payload: { senderId: senderIdRef.current, entry: item },
            })
            .catch(() => undefined);
        }
      } else if (subStatus === 'CHANNEL_ERROR' || subStatus === 'TIMED_OUT' || subStatus === 'CLOSED') {
        isSubscribedRef.current = false;
        setChannelStatus('local');
        if (retryTimer === null && !disposed) {
          retryTimer = window.setTimeout(() => {
            if (!disposed) {
              setChannelStatus('connecting');
              setRetryTick((n) => n + 1);
            }
          }, 5_000);
        }
      }
    });

    channelRef.current = channel;

    return () => {
      disposed = true;
      isSubscribedRef.current = false;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [syncCode, retryTick]);

  const joinRoom = useCallback((rawCode: string) => {
    const normalized = normalizeSyncCode(rawCode);
    if (!normalized) return '';
    writeStoredCode(normalized);
    setChannelStatus('connecting');
    setSyncCode(normalized);
    return normalized;
  }, []);

  const createRoom = useCallback(() => {
    const code = generateSyncCode();
    writeStoredCode(code);
    setChannelStatus('connecting');
    setSyncCode(code);
    return code;
  }, []);

  const leaveRoom = useCallback(() => {
    writeStoredCode('');
    setSyncCode('');
    setChannelStatus('connecting');
    setLastReceivedAt(null);
  }, []);

  const broadcastDetection = useCallback(async (entry: DetectHistoryEntry) => {
    const channel = channelRef.current;
    if (!syncCode) return false;
    if (!channel || !isSubscribedRef.current) {
      // Queue up to 10 items so they flush as soon as the Realtime channel connects
      if (pendingQueueRef.current.length < 10) {
        pendingQueueRef.current.push(entry);
      }
      return false;
    }
    try {
      const res = await channel.send({
        type: 'broadcast',
        event: 'detection',
        payload: {
          senderId: senderIdRef.current,
          entry,
        },
      });
      return res === 'ok';
    } catch {
      return false;
    }
  }, [syncCode]);

  return {
    syncCode,
    status,
    lastReceivedAt,
    createRoom,
    joinRoom,
    leaveRoom,
    broadcastDetection,
  };
}
