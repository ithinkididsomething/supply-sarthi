import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import {
  attachDemoDbBroadcast,
  DEMO_DB_EVENT,
  DEMO_DB_STORAGE_KEY,
  hydrateDemoDbFromStorage,
  registerDemoDbTargets,
} from '@/lib/demo/demoStore';
import {
  DEMO_BATCHES,
  DEMO_INVENTORY_OVERVIEW,
  DEMO_MOVEMENTS,
  DEMO_PRODUCTS,
  DEMO_SHIPMENTS,
  isDemoSessionActive,
} from '@/lib/demo/hackathonData';
import { analyticsKeys } from '@/services/analytics.service';
import { integrationKeys } from '@/services/integrations.service';
import { inventoryKeys } from '@/services/inventory.service';
import { DEMO_REQUESTS, requestKeys } from '@/services/requests.service';
import { shipmentKeys } from '@/services/shipment.service';

// Ensure targets are registered as early as this module loads
registerDemoDbTargets({
  products: DEMO_PRODUCTS,
  batches: DEMO_BATCHES,
  inventoryOverview: DEMO_INVENTORY_OVERVIEW,
  movements: DEMO_MOVEMENTS,
  shipments: DEMO_SHIPMENTS,
  requests: DEMO_REQUESTS,
});

/**
 * Keeps Demo Mode backed by a persistent localStorage database and synchronized
 * live across browser tabs and across devices via Supabase Realtime Broadcast.
 */
export function useDemoDbSync(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    const invalidateAll = () => {
      void queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
      void queryClient.invalidateQueries({ queryKey: analyticsKeys.all });
      void queryClient.invalidateQueries({ queryKey: shipmentKeys.all });
      void queryClient.invalidateQueries({ queryKey: requestKeys.all });
      void queryClient.invalidateQueries({ queryKey: integrationKeys.all });
    };

    const onLocalEvent = () => {
      if (isDemoSessionActive()) {
        invalidateAll();
      }
    };

    const onStorageEvent = (e: StorageEvent) => {
      if (e.key === DEMO_DB_STORAGE_KEY) {
        hydrateDemoDbFromStorage();
        if (isDemoSessionActive()) {
          invalidateAll();
        }
      }
    };

    window.addEventListener(DEMO_DB_EVENT, onLocalEvent);
    window.addEventListener('storage', onStorageEvent);
    const detachBroadcast = attachDemoDbBroadcast(() => {
      invalidateAll();
    });

    return () => {
      window.removeEventListener(DEMO_DB_EVENT, onLocalEvent);
      window.removeEventListener('storage', onStorageEvent);
      detachBroadcast();
    };
  }, [queryClient]);
}
