import {
  DEMO_BATCHES,
  DEMO_ORG_ID,
  DEMO_PRODUCTS,
  DEMO_SHIPMENT_HISTORY,
  DEMO_SHIPMENT_ITEMS,
  DEMO_SHIPMENTS,
  isDemoSessionActive,
} from '@/lib/demo/hackathonData';
import { supabase } from '@/lib/supabase/client';
import type { ShipmentStatus } from '@/lib/validation/logistics';

export interface ShipmentRow {
  id: string;
  organization_id: string;
  warehouse_id: string;
  vehicle_id: string | null;
  shipment_number: string;
  destination_address: string;
  destination_latitude: number | null;
  destination_longitude: number | null;
  shipment_status: ShipmentStatus;
  scheduled_dispatch: string | null;
  actual_dispatch: string | null;
  delivered_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ShipmentItemDetail {
  id: string;
  shipment_id: string;
  product_id: string;
  batch_id: string;
  quantity: number;
  product: { id: string; sku: string; name: string } | null;
  batch: { id: string; batch_number: string } | null;
}

export interface ShipmentHistoryRow {
  id: string;
  shipment_id: string;
  from_status: ShipmentStatus | null;
  to_status: ShipmentStatus;
  note: string;
  created_at: string;
}

export interface ProductShipmentLink {
  id: string;
  quantity: number;
  shipment: ShipmentRow | null;
}

export const shipmentKeys = {
  all: ['shipments'] as const,
  list: (orgId: string, page: number, status: string, warehouseId: string) =>
    ['shipments', 'list', orgId, page, status, warehouseId] as const,
  detail: (id: string) => ['shipments', 'detail', id] as const,
  byProduct: (productId: string) => ['shipments', 'product', productId] as const,
};

export async function fetchShipments(params: {
  orgId: string;
  page: number;
  pageSize: number;
  status?: ShipmentStatus | '';
  warehouseId?: string;
}): Promise<{ rows: ShipmentRow[]; total: number }> {
  if (isDemoSessionActive()) {
    const filtered = DEMO_SHIPMENTS.filter(
      (s) =>
        (!params.status || s.shipment_status === params.status) &&
        (!params.warehouseId || s.warehouse_id === params.warehouseId),
    );
    return { rows: filtered, total: filtered.length };
  }
  const from = (params.page - 1) * params.pageSize;
  const to = from + params.pageSize - 1;
  let query = supabase
    .from('shipments' as never)
    .select('*', { count: 'exact' })
    .eq('organization_id', params.orgId)
    .order('created_at', { ascending: false })
    .range(from, to);

  if (params.status) {
    query = query.eq('shipment_status', params.status);
  }
  if (params.warehouseId) {
    query = query.eq('warehouse_id', params.warehouseId);
  }

  const { data, error, count } = await query;
  if (error) {
    throw error;
  }
  return { rows: (data ?? []) as ShipmentRow[], total: count ?? 0 };
}

export async function fetchShipmentDetail(id: string): Promise<{
  shipment: ShipmentRow | null;
  items: ShipmentItemDetail[];
  history: ShipmentHistoryRow[];
}> {
  if (isDemoSessionActive()) {
    return {
      shipment: DEMO_SHIPMENTS.find((s) => s.id === id) ?? null,
      items: DEMO_SHIPMENT_ITEMS[id] ?? [],
      history: DEMO_SHIPMENT_HISTORY[id] ?? [],
    };
  }
  const [shpRes, itemsRes, histRes] = await Promise.all([
    supabase.from('shipments' as never).select('*').eq('id', id).maybeSingle(),
    supabase
      .from('shipment_items' as never)
      .select('id, shipment_id, product_id, batch_id, quantity, product:products(id, sku, name), batch:batches(id, batch_number)')
      .eq('shipment_id', id),
    supabase
      .from('shipment_status_history' as never)
      .select('*')
      .eq('shipment_id', id)
      .order('created_at', { ascending: true }),
  ]);

  if (shpRes.error) throw shpRes.error;
  if (itemsRes.error) throw itemsRes.error;
  if (histRes.error) throw histRes.error;

  return {
    shipment: (shpRes.data ?? null) as ShipmentRow | null,
    items: (itemsRes.data ?? []) as unknown as ShipmentItemDetail[],
    history: (histRes.data ?? []) as ShipmentHistoryRow[],
  };
}

export async function fetchProductShipments(productId: string): Promise<ProductShipmentLink[]> {
  if (isDemoSessionActive()) {
    const links: ProductShipmentLink[] = [];
    for (const [shpId, items] of Object.entries(DEMO_SHIPMENT_ITEMS)) {
      for (const it of items) {
        if (it.product_id === productId) {
          links.push({
            id: it.id,
            quantity: it.quantity,
            shipment: DEMO_SHIPMENTS.find((s) => s.id === shpId) ?? null,
          });
        }
      }
    }
    return links;
  }
  const { data, error } = await supabase
    .from('shipment_items' as never)
    .select('id, quantity, shipment:shipments(*)')
    .eq('product_id', productId);
  if (error) {
    throw error;
  }
  return (data ?? []) as unknown as ProductShipmentLink[];
}

export async function createShipment(input: {
  warehouseId: string;
  destinationAddress: string;
  destLat?: number | null;
  destLng?: number | null;
  scheduledDispatch?: string | null;
}): Promise<ShipmentRow> {
  if (isDemoSessionActive()) {
    const now = new Date().toISOString();
    const created: ShipmentRow = {
      id: `shp-${Date.now()}`,
      organization_id: DEMO_ORG_ID,
      warehouse_id: input.warehouseId,
      vehicle_id: null,
      shipment_number: `SHP-HACK-${1005 + DEMO_SHIPMENTS.length}`,
      destination_address: input.destinationAddress,
      destination_latitude: input.destLat ?? null,
      destination_longitude: input.destLng ?? null,
      shipment_status: 'draft',
      scheduled_dispatch: input.scheduledDispatch ?? now,
      actual_dispatch: null,
      delivered_at: null,
      created_at: now,
      updated_at: now,
    };
    DEMO_SHIPMENTS.unshift(created);
    DEMO_SHIPMENT_ITEMS[created.id] = [];
    DEMO_SHIPMENT_HISTORY[created.id] = [
      {
        id: `sh-${Date.now()}`,
        shipment_id: created.id,
        from_status: null,
        to_status: 'draft',
        note: 'Created in Hackathon Showcase',
        created_at: now,
      },
    ];
    return created;
  }
  const { data, error } = await supabase.rpc('create_shipment' as never, {
    p_warehouse_id: input.warehouseId,
    p_destination_address: input.destinationAddress,
    p_dest_lat: input.destLat ?? null,
    p_dest_lng: input.destLng ?? null,
    p_scheduled_dispatch: input.scheduledDispatch ?? null,
  } as never);
  if (error) throw error;
  return data as ShipmentRow;
}

export async function addShipmentItem(input: {
  shipmentId: string;
  productId: string;
  batchId: string;
  quantity: number;
}): Promise<void> {
  if (isDemoSessionActive()) {
    const prod = DEMO_PRODUCTS.find((p) => p.id === input.productId);
    const batch = DEMO_BATCHES.find((b) => b.id === input.batchId);
    const list = DEMO_SHIPMENT_ITEMS[input.shipmentId] ?? [];
    list.push({
      id: `si-${Date.now()}-${list.length}`,
      shipment_id: input.shipmentId,
      product_id: input.productId,
      batch_id: input.batchId,
      quantity: input.quantity,
      product: prod ? { id: prod.id, sku: prod.sku, name: prod.name } : null,
      batch: batch ? { id: batch.id, batch_number: batch.batch_number } : null,
    });
    DEMO_SHIPMENT_ITEMS[input.shipmentId] = list;
    return;
  }
  const { error } = await supabase.rpc('add_shipment_item' as never, {
    p_shipment_id: input.shipmentId,
    p_product_id: input.productId,
    p_batch_id: input.batchId,
    p_quantity: input.quantity,
  } as never);
  if (error) throw error;
}

export async function removeShipmentItem(shipmentId: string, itemId: string): Promise<void> {
  const { error } = await supabase.rpc('remove_shipment_item' as never, {
    p_shipment_id: shipmentId,
    p_item_id: itemId,
  } as never);
  if (error) throw error;
}

export async function markShipmentReady(shipmentId: string): Promise<ShipmentRow> {
  if (isDemoSessionActive()) {
    const shp = DEMO_SHIPMENTS.find((s) => s.id === shipmentId);
    if (shp) shp.shipment_status = 'ready';
    return shp!;
  }
  const { data, error } = await supabase.rpc('mark_shipment_ready' as never, {
    p_shipment_id: shipmentId,
  } as never);
  if (error) throw error;
  return data as ShipmentRow;
}

export async function assignVehicle(shipmentId: string, vehicleId: string): Promise<ShipmentRow> {
  if (isDemoSessionActive()) {
    const shp = DEMO_SHIPMENTS.find((s) => s.id === shipmentId);
    if (shp) {
      shp.vehicle_id = vehicleId;
      if (shp.shipment_status === 'ready') shp.shipment_status = 'assigned';
    }
    return shp!;
  }
  const { data, error } = await supabase.rpc('assign_vehicle' as never, {
    p_shipment_id: shipmentId,
    p_vehicle_id: vehicleId,
  } as never);
  if (error) throw error;
  return data as ShipmentRow;
}

export async function dispatchShipment(
  shipmentId: string,
  operationId: string,
): Promise<ShipmentRow> {
  if (isDemoSessionActive()) {
    const shp = DEMO_SHIPMENTS.find((s) => s.id === shipmentId);
    if (shp) {
      shp.shipment_status = 'dispatched';
      shp.actual_dispatch = new Date().toISOString();
    }
    return shp!;
  }
  const { data, error } = await supabase.rpc('dispatch_shipment' as never, {
    p_shipment_id: shipmentId,
    p_operation_id: operationId,
  } as never);
  if (error) throw error;
  return data as ShipmentRow;
}

export async function transitionShipment(
  rpcName: 'mark_in_transit' | 'mark_delivery_failed' | 'retry_delivery' | 'deliver_shipment' | 'cancel_shipment',
  shipmentId: string,
  note?: string,
): Promise<ShipmentRow> {
  if (isDemoSessionActive()) {
    const shp = DEMO_SHIPMENTS.find((s) => s.id === shipmentId);
    if (shp) {
      shp.shipment_status =
        rpcName === 'mark_in_transit'
          ? 'in_transit'
          : rpcName === 'mark_delivery_failed'
            ? 'delivery_failed'
            : rpcName === 'deliver_shipment'
              ? 'delivered'
              : rpcName === 'cancel_shipment'
                ? 'cancelled'
                : 'ready';
    }
    return shp!;
  }
  const { data, error } = await supabase.rpc(rpcName as never, {
    p_shipment_id: shipmentId,
    p_note: note ?? '',
  } as never);
  if (error) throw error;
  return data as ShipmentRow;
}
