import { useQuery } from '@tanstack/react-query';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { fetchWarehouses, type WarehouseRow, warehouseKeys } from '@/services/warehouse.service';

interface WarehouseScopeContextValue {
  warehouseId: string | undefined;
  warehouses: WarehouseRow[];
  isLoading: boolean;
  setWarehouseId: (id: string | undefined) => void;
  selectedWarehouse: WarehouseRow | undefined;
}

const WarehouseScopeContext = createContext<WarehouseScopeContextValue | null>(null);

function readStoredWarehouse(storageKey: string, orgId: string): string | undefined {
  if (typeof window === 'undefined' || !orgId) return undefined;
  try {
    const raw = window.localStorage.getItem(storageKey);
    return raw && raw !== 'all' ? raw : undefined;
  } catch {
    return undefined;
  }
}

export function WarehouseScopeProvider({ children }: { children: ReactNode }) {
  const { activeOrg } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const orgId = activeOrg?.id ?? '';

  const storageKey = orgId ? `ss_warehouse_${orgId}` : 'ss_warehouse_default';

  const urlWarehouse = searchParams.get('warehouse') ?? undefined;

  const { data, isLoading } = useQuery({
    queryKey: warehouseKeys.list(orgId, 1, ''),
    queryFn: () => fetchWarehouses(orgId, 1, 50),
    enabled: Boolean(orgId),
    staleTime: 60_000,
  });

  const warehouses = useMemo(() => data?.rows ?? [], [data?.rows]);

  const [storedByOrg, setStoredByOrg] = useState<Record<string, string | undefined>>({});
  const storedWarehouse =
    storageKey in storedByOrg
      ? storedByOrg[storageKey]
      : readStoredWarehouse(storageKey, orgId);

  const warehouseId = urlWarehouse === 'all' ? undefined : (urlWarehouse ?? storedWarehouse);

  useEffect(() => {
    if (!urlWarehouse && storedWarehouse) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('warehouse', storedWarehouse);
          return next;
        },
        { replace: true },
      );
    }
  }, [urlWarehouse, storedWarehouse, setSearchParams]);

  const setWarehouseId = useCallback(
    (id: string | undefined) => {
      if (typeof window !== 'undefined' && orgId) {
        try {
          window.localStorage.setItem(storageKey, id ?? 'all');
        } catch {
          // Ignore storage errors
        }
      }
      setStoredByOrg((prev) => ({ ...prev, [storageKey]: id }));
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        if (id) {
          next.set('warehouse', id);
        } else {
          next.delete('warehouse');
        }
        return next;
      });
    },
    [orgId, setSearchParams, storageKey],
  );

  const selectedWarehouse = useMemo(
    () => warehouses.find((w) => w.id === warehouseId),
    [warehouses, warehouseId],
  );

  return (
    <WarehouseScopeContext.Provider
      value={{ warehouseId, warehouses, isLoading, setWarehouseId, selectedWarehouse }}
    >
      {children}
    </WarehouseScopeContext.Provider>
  );
}

export function useWarehouseScope(): WarehouseScopeContextValue {
  const ctx = useContext(WarehouseScopeContext);
  if (!ctx) {
    return {
      warehouseId: undefined,
      warehouses: [],
      isLoading: false,
      setWarehouseId: () => undefined,
      selectedWarehouse: undefined,
    };
  }
  return ctx;
}
