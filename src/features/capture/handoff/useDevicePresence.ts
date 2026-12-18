import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import type { DeviceInfo } from './handoff.service';

const HEARTBEAT_MS = 25_000;

/**
 * Tracks online devices for the same user + org via Supabase Realtime Presence.
 * Presence strictly carries device metadata only (never scan/product data).
 */
export function useDevicePresence(
  orgId: string,
  profileId: string | null,
  selfDevice: DeviceInfo,
): DeviceInfo[] {
  const [otherDevices, setOtherDevices] = useState<DeviceInfo[]>([]);

  useEffect(() => {
    if (!orgId || !profileId) {
      return;
    }

    const channel = supabase.channel(`devices:${orgId}:${profileId}`, {
      config: { presence: { key: selfDevice.device_id } },
    });

    const syncPeers = () => {
      const state = channel.presenceState<DeviceInfo>();
      const peers: DeviceInfo[] = [];
      const seen = new Set<string>();
      for (const entries of Object.values(state)) {
        for (const item of entries) {
          if (!item?.device_id || item.device_id === selfDevice.device_id || seen.has(item.device_id)) {
            continue;
          }
          seen.add(item.device_id);
          peers.push({
            device_id: item.device_id,
            label: item.label || 'Device',
            type: item.type === 'phone' ? 'phone' : 'desktop',
            last_seen: item.last_seen || new Date().toISOString(),
          });
        }
      }
      peers.sort((a, b) => a.label.localeCompare(b.label));
      setOtherDevices(peers);
    };

    const trackSelf = () => {
      void channel.track({
        device_id: selfDevice.device_id,
        label: selfDevice.label,
        type: selfDevice.type,
        last_seen: new Date().toISOString(),
      });
    };

    channel
      .on('presence', { event: 'sync' }, syncPeers)
      .on('presence', { event: 'join' }, syncPeers)
      .on('presence', { event: 'leave' }, syncPeers)
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          trackSelf();
        }
      });

    const heartbeat = window.setInterval(trackSelf, HEARTBEAT_MS);

    return () => {
      window.clearInterval(heartbeat);
      void supabase.removeChannel(channel);
    };
  }, [orgId, profileId, selfDevice.device_id, selfDevice.label, selfDevice.type]);

  return orgId && profileId ? otherDevices : [];
}
