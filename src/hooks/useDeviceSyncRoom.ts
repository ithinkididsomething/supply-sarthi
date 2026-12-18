import type { RealtimeChannel } from '@supabase/supabase-js';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  appendDetectHistory,
  type DetectHistoryEntry,
} from '@/lib/qr/detectHistory';
import { supabase } from '@/lib/supabase/client';

export type SyncRoomStatus = 'disconnected' | 'connecting' | 'connected' | 'local';

const SYNC_CODE_STORAGE_KEY = 'supply-sarthi:sync-code:v1';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function normalizeSyncCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12);
}

export function generateSyncCode(): string {
  let suffix = '';
  for (let i = 0; i < 4; i += 1) {
    suffix += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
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

  const status: SyncRoomStatus = !syncCode
    ? 'disconnected'
    : !isRemoteSupabaseConfigured
      ? 'local'
      : channelStatus;

  useEffect(() => {
    if (!syncCode || !isRemoteSupabaseConfigured) {
      return;
    }

    const channelName = `sync-room:${syncCode}`;
    const channel = supabase.channel(channelName, {
      config: { broadcast: { self: false } },
    });

    channel.on('broadcast', { event: 'detection' }, (payload) => {
      const data = payload?.payload as
        | { senderId?: string; entry?: Partial<DetectHistoryEntry> }
        | undefined;
      if (!data?.entry?.raw || data.senderId === senderIdRef.current) {
        return;
      }

      const saved = appendDetectHistory({
        raw: data.entry.raw,
        format: data.entry.format ?? 'QR_JSON_V1',
        sku: data.entry.sku,
        name: data.entry.name,
        barcode: data.entry.barcode,
        batchNumber: data.entry.batchNumber,
        scenario: data.entry.scenario,
        source: 'linked',
      });
      setLastReceivedAt(new Date().toISOString());
      if (saved && onRemoteRef.current) {
        onRemoteRef.current(saved);
      }
    });

    channel.subscribe((subStatus) => {
      if (subStatus === 'SUBSCRIBED') {
        setChannelStatus('connected');
      } else if (subStatus === 'CHANNEL_ERROR' || subStatus === 'TIMED_OUT') {
        setChannelStatus('local');
      }
    });

    channelRef.current = channel;

    return () => {
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [syncCode]);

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
    if (!channel || !syncCode) return false;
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
