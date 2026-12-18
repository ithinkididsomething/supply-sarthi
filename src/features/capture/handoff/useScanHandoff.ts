import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import { isHandoffExpired, type ScanHandoffRow } from './handoff.service';

function playSubtleCue() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 660;
    gain.gain.value = 0.04;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.14);
  } catch {
    // Ignore autoplay/audio restriction errors
  }
}

function maybeShowBrowserNotification(barcode: string) {
  try {
    if (
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted' &&
      document.hidden
    ) {
      new Notification('SUPPLY SARTHI', {
        body: barcode,
      });
    }
  } catch {
    // Ignore notification restrictions
  }
}

export function shouldShowIncomingHandoff(
  row: ScanHandoffRow,
  orgId: string,
  selfDeviceId: string,
): boolean {
  if (!row || row.organization_id !== orgId) {
    return false;
  }
  if (row.source_device_id === selfDeviceId) {
    return false;
  }
  if (row.status !== 'pending' && row.status !== 'claimed') {
    return false;
  }
  if (isHandoffExpired(row)) {
    return false;
  }
  if (row.target_device_ids.length > 0 && !row.target_device_ids.includes(selfDeviceId)) {
    return false;
  }
  return true;
}

/**
 * Listens for incoming/updated `scan_handoffs` for the current user's profile and active org.
 * Mounted once in `AppLayoutShell` so desktop users receive handoffs on any page.
 */
export function useScanHandoffListener(
  orgId: string,
  profileId: string | null,
  selfDeviceId: string,
): {
  incomingHandoff: ScanHandoffRow | null;
  dismissIncoming: () => void;
} {
  const [incomingHandoff, setIncomingHandoff] = useState<ScanHandoffRow | null>(null);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set());

  const dismissIncoming = useCallback(() => {
    setIncomingHandoff((prev) => {
      if (prev) {
        setDismissedIds((ids) => {
          const next = new Set(ids);
          next.add(prev.id);
          return next;
        });
      }
      return null;
    });
  }, []);

  useEffect(() => {
    if (!orgId || !profileId) {
      return;
    }

    const channel = supabase
      .channel(`handoffs:${orgId}:${profileId}:${selfDeviceId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'scan_handoffs',
          filter: `created_by=eq.${profileId}`,
        },
        (payload) => {
          const row = payload.new as ScanHandoffRow | undefined;
          if (!row?.id) {
            return;
          }
          if (payload.eventType === 'INSERT') {
            if (!shouldShowIncomingHandoff(row, orgId, selfDeviceId)) {
              return;
            }
            setDismissedIds((ids) => {
              if (ids.has(row.id)) {
                return ids;
              }
              setIncomingHandoff(row);
              playSubtleCue();
              maybeShowBrowserNotification(row.barcode);
              return ids;
            });
            return;
          }

          if (payload.eventType === 'UPDATE') {
            setIncomingHandoff((prev) => {
              if (!prev || prev.id !== row.id) {
                return prev;
              }
              if (
                row.status === 'completed' ||
                row.status === 'cancelled' ||
                isHandoffExpired(row)
              ) {
                return null;
              }
              return row;
            });
          }
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [orgId, profileId, selfDeviceId]);

  const visibleIncoming =
    incomingHandoff &&
    incomingHandoff.organization_id === orgId &&
    !dismissedIds.has(incomingHandoff.id) &&
    !isHandoffExpired(incomingHandoff)
      ? incomingHandoff
      : null;

  return {
    incomingHandoff: orgId && profileId ? visibleIncoming : null,
    dismissIncoming,
  };
}
