import type { RealtimeChannel } from '@supabase/supabase-js';
import type {
  BatchRow,
  InventoryOverviewRow,
  ProductRow,
  StockMovementPageRow,
} from '@/services/inventory.service';
import type { ShipmentRow } from '@/services/shipment.service';
import type { OperationalRequest } from '@/services/requests.service';
import { supabase } from '@/lib/supabase/client';

export const DEMO_DB_STORAGE_KEY = 'supply-sarthi:demo-db:v2';
export const DEMO_DB_EVENT = 'supply-sarthi:demo-db-updated';

export type DemoDbSlice =
  | 'products'
  | 'batches'
  | 'inventory'
  | 'movements'
  | 'shipments'
  | 'requests'
  | 'all';

export interface DemoDbSnapshot {
  version: 2;
  updatedAt: string;
  senderId?: string;
  products?: ProductRow[];
  batches?: BatchRow[];
  inventoryOverview?: InventoryOverviewRow[];
  movements?: StockMovementPageRow[];
  shipments?: ShipmentRow[];
  requests?: OperationalRequest[];
}

export interface DemoDbTargets {
  products: ProductRow[];
  batches: BatchRow[];
  inventoryOverview: InventoryOverviewRow[];
  movements: StockMovementPageRow[];
  shipments: ShipmentRow[];
  requests: OperationalRequest[];
}

const INSTANCE_SENDER_ID = `tab-${Math.random().toString(36).slice(2, 9)}`;
let registeredTargets: DemoDbTargets | null = null;
let broadcastChannel: RealtimeChannel | null = null;
let hydrated = false;

const isRemoteRealtimeAvailable = Boolean(
  import.meta.env.VITE_SUPABASE_URL &&
    import.meta.env.VITE_SUPABASE_ANON_KEY &&
    !String(import.meta.env.VITE_SUPABASE_URL).includes('127.0.0.1:54321'),
);

function replaceArray<T>(target: T[], next: T[] | undefined): void {
  if (!Array.isArray(next)) return;
  target.splice(0, target.length, ...next);
}

function readSnapshotFromStorage(): DemoDbSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DEMO_DB_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DemoDbSnapshot;
    if (!parsed || parsed.version !== 2) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function registerDemoDbTargets(targets: DemoDbTargets): void {
  registeredTargets = targets;
  if (!hydrated) {
    hydrateDemoDbFromStorage();
  }
}

export function hydrateDemoDbFromStorage(): boolean {
  if (!registeredTargets) return false;
  const snap = readSnapshotFromStorage();
  hydrated = true;
  if (!snap) return false;
  replaceArray(registeredTargets.products, snap.products);
  replaceArray(registeredTargets.batches, snap.batches);
  replaceArray(registeredTargets.inventoryOverview, snap.inventoryOverview);
  replaceArray(registeredTargets.movements, snap.movements);
  replaceArray(registeredTargets.shipments, snap.shipments);
  replaceArray(registeredTargets.requests, snap.requests);
  return true;
}

export function applyRemoteDemoDbSnapshot(snap: DemoDbSnapshot): boolean {
  if (!registeredTargets || !snap || snap.version !== 2) return false;
  if (snap.senderId && snap.senderId === INSTANCE_SENDER_ID) return false;
  replaceArray(registeredTargets.products, snap.products);
  replaceArray(registeredTargets.batches, snap.batches);
  replaceArray(registeredTargets.inventoryOverview, snap.inventoryOverview);
  replaceArray(registeredTargets.movements, snap.movements);
  replaceArray(registeredTargets.shipments, snap.shipments);
  replaceArray(registeredTargets.requests, snap.requests);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(DEMO_DB_STORAGE_KEY, JSON.stringify(snap));
    } catch {
      // Ignore quota errors
    }
    window.dispatchEvent(new CustomEvent(DEMO_DB_EVENT, { detail: { slice: 'all', remote: true } }));
  }
  return true;
}

function buildSnapshot(): DemoDbSnapshot | null {
  if (!registeredTargets) return null;
  return {
    version: 2,
    updatedAt: new Date().toISOString(),
    senderId: INSTANCE_SENDER_ID,
    products: registeredTargets.products,
    batches: registeredTargets.batches,
    inventoryOverview: registeredTargets.inventoryOverview,
    movements: registeredTargets.movements,
    shipments: registeredTargets.shipments,
    requests: registeredTargets.requests,
  };
}

export function persistDemoDb(slice: DemoDbSlice = 'all'): void {
  const snap = buildSnapshot();
  if (!snap || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DEMO_DB_STORAGE_KEY, JSON.stringify(snap));
  } catch {
    // Ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent(DEMO_DB_EVENT, { detail: { slice, remote: false } }));

  if (broadcastChannel) {
    void broadcastChannel
      .send({
        type: 'broadcast',
        event: 'demo-db-sync',
        payload: snap,
      })
      .catch(() => undefined);
  }
}

export function resetDemoDbStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(DEMO_DB_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  window.dispatchEvent(new CustomEvent(DEMO_DB_EVENT, { detail: { slice: 'all', remote: false } }));
}

export function attachDemoDbBroadcast(onRemoteUpdate: () => void): () => void {
  if (!isRemoteRealtimeAvailable) {
    return () => undefined;
  }
  const channel = supabase.channel('demo-db-sync:global', {
    config: { broadcast: { self: false } },
  });
  channel.on('broadcast', { event: 'demo-db-sync' }, (payload) => {
    const snap = payload?.payload as DemoDbSnapshot | undefined;
    if (snap && applyRemoteDemoDbSnapshot(snap)) {
      onRemoteUpdate();
    }
  });
  channel.subscribe();
  broadcastChannel = channel;

  return () => {
    if (broadcastChannel === channel) {
      broadcastChannel = null;
    }
    void supabase.removeChannel(channel);
  };
}
