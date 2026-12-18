import { type QueryKey, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState } from 'react';
import { isDemoSessionActive } from '@/lib/demo/hackathonData';
import { supabase } from '@/lib/supabase/client';
import { analyticsKeys } from '@/services/analytics.service';
import { cvQueryKeys } from '@/services/cv.service';
import { integrationKeys } from '@/services/integrations.service';
import { inventoryKeys } from '@/services/inventory.service';
import { shipmentKeys } from '@/services/shipment.service';
import { trackingKeys } from '@/services/tracking.service';
import { vehicleKeys } from '@/services/vehicle.service';
import { warehouseKeys } from '@/services/warehouse.service';

export type RealtimeConnectionState = 'live' | 'reconnecting' | 'offline';

export const REALTIME_DEBOUNCE_MS = 300;
export const ON_DEVICE_SCANS_QUERY_KEY_PREFIX = ['cv', 'on-device-scans'] as const;

export const REALTIME_SYNC_TABLES = [
  'products',
  'batches',
  'stock_balances',
  'stock_movements',
  'warehouses',
  'locations',
  'vehicles',
  'shipments',
  'expected_receipts',
  'cv_scans',
  'cv_events',
] as const;

export type RealtimeSyncTable = (typeof REALTIME_SYNC_TABLES)[number];

export function getQueryKeysForTable(table: RealtimeSyncTable, orgId: string): QueryKey[] {
  switch (table) {
    case 'products':
    case 'batches':
    case 'stock_balances':
    case 'stock_movements':
    case 'expected_receipts':
      return [inventoryKeys.all, analyticsKeys.all];
    case 'warehouses':
    case 'locations':
      return [warehouseKeys.all, inventoryKeys.all, analyticsKeys.all];
    case 'vehicles':
      return [vehicleKeys.all, trackingKeys.current(orgId), analyticsKeys.all];
    case 'shipments':
      return [shipmentKeys.all, inventoryKeys.all, analyticsKeys.all];
    case 'cv_scans':
      return [
        cvQueryKeys.scans(orgId),
        cvQueryKeys.metrics(orgId),
        [...ON_DEVICE_SCANS_QUERY_KEY_PREFIX, orgId],
      ];
    case 'cv_events':
      return [integrationKeys.all, analyticsKeys.all];
  }
}

export function getAllOrgScopedQueryKeys(orgId: string): QueryKey[] {
  return [
    inventoryKeys.all,
    warehouseKeys.all,
    vehicleKeys.all,
    shipmentKeys.all,
    trackingKeys.current(orgId),
    analyticsKeys.all,
    integrationKeys.all,
    cvQueryKeys.scans(orgId),
    cvQueryKeys.metrics(orgId),
    [...ON_DEVICE_SCANS_QUERY_KEY_PREFIX, orgId],
  ];
}

function serializeKey(key: QueryKey): string {
  return JSON.stringify(key);
}

export function useOrgRealtimeSync(orgId: string): RealtimeConnectionState {
  const queryClient = useQueryClient();
  const instanceId = useId();
  const [connectionState, setConnectionState] = useState<RealtimeConnectionState>(() => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return 'offline';
    }
    return orgId ? 'reconnecting' : 'offline';
  });

  const flushTimerRef = useRef<number | null>(null);
  const hadSubscribedRef = useRef(false);
  const wasDisconnectedRef = useRef(false);

  useEffect(() => {
    if (!orgId || isDemoSessionActive()) {
      return;
    }

    const pendingKeys = new Map<string, QueryKey>();

    const flushInvalidations = () => {
      flushTimerRef.current = null;
      const entries = Array.from(pendingKeys.values());
      pendingKeys.clear();
      for (const queryKey of entries) {
        void queryClient.invalidateQueries({ queryKey });
      }
    };

    const scheduleInvalidation = (keys: QueryKey[]) => {
      for (const key of keys) {
        pendingKeys.set(serializeKey(key), key);
      }
      if (flushTimerRef.current !== null) {
        return;
      }
      flushTimerRef.current = window.setTimeout(flushInvalidations, REALTIME_DEBOUNCE_MS);
    };

    const invalidateAllNow = () => {
      scheduleInvalidation(getAllOrgScopedQueryKeys(orgId));
    };

    let channel = supabase.channel(`org-sync:${orgId}:${instanceId}`);
    for (const table of REALTIME_SYNC_TABLES) {
      channel = channel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table,
          filter: `organization_id=eq.${orgId}`,
        },
        () => {
          scheduleInvalidation(getQueryKeysForTable(table, orgId));
        },
      );
    }

    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        setConnectionState('live');
        if (hadSubscribedRef.current && wasDisconnectedRef.current) {
          wasDisconnectedRef.current = false;
          invalidateAllNow();
        }
        hadSubscribedRef.current = true;
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        wasDisconnectedRef.current = true;
        setConnectionState(
          typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'reconnecting',
        );
      } else {
        wasDisconnectedRef.current = true;
        setConnectionState('reconnecting');
      }
    });

    const onOnline = () => {
      setConnectionState('reconnecting');
      invalidateAllNow();
    };
    const onOffline = () => {
      wasDisconnectedRef.current = true;
      setConnectionState('offline');
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        invalidateAllNow();
      }
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      if (flushTimerRef.current !== null) {
        window.clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      pendingKeys.clear();
      hadSubscribedRef.current = false;
      wasDisconnectedRef.current = false;
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      void supabase.removeChannel(channel);
    };
  }, [instanceId, orgId, queryClient]);

  if (!orgId) {
    return typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'reconnecting';
  }
  if (isDemoSessionActive()) {
    return typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'live';
  }
  return connectionState;
}
