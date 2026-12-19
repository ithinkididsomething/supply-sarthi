import {
  DEMO_ALERTS,
  DEMO_INVENTORY_OVERVIEW,
  DEMO_LOW_STOCK,
  DEMO_MOVEMENTS,
  DEMO_PRODUCTS,
  DEMO_SHIPMENT_COUNTS,
  DEMO_SHIPMENTS,
  DEMO_STOCK_BY_WH,
  DEMO_TREND,
  DEMO_VEHICLES,
  isDemoSessionActive,
  searchDemoEntities,
} from '@/lib/demo/hackathonData';
import { supabase } from '@/lib/supabase/client';
import type { ShipmentStatus } from '@/lib/validation/logistics';

export interface DashboardKpis {
  total_products: number;
  total_units: number;
  available_units: number;
  incoming_units: number;
  outgoing_units: number;
  active_shipments: number;
  active_vehicles: number;
  recent_movements: number;
}

export interface StockByWarehouseItem {
  warehouse_id: string;
  warehouse_name: string;
  total_on_hand: number;
  total_available: number;
}

export interface MovementTrendItem {
  bucket_date: string;
  receipts: number;
  dispatches: number;
  transfers: number;
}

export interface ShipmentStatusCountItem {
  status: ShipmentStatus;
  count: number;
}

export interface LowStockItem {
  product_id: string;
  sku: string;
  product_name: string;
  reorder_level: number;
  total_available: number;
}

export interface AlertFeedItem {
  alert_id: string;
  alert_type: string;
  severity: 'warning' | 'critical' | 'info';
  title: string;
  entity_type: string;
  entity_id: string;
  created_at: string;
}

export interface GlobalSearchResult {
  entity_type: 'product' | 'shipment' | 'location';
  entity_id: string;
  title: string;
  subtitle: string;
  route: string;
}

export const analyticsKeys = {
  all: ['analytics'] as const,
  kpis: (orgId: string, whId?: string) => ['analytics', 'kpis', orgId, whId ?? 'all'] as const,
  stockByWh: (orgId: string) => ['analytics', 'stock-by-wh', orgId] as const,
  trend: (orgId: string, days: number) => ['analytics', 'trend', orgId, days] as const,
  shipmentCounts: (orgId: string) => ['analytics', 'shipment-counts', orgId] as const,
  lowStock: (orgId: string) => ['analytics', 'low-stock', orgId] as const,
  alerts: (orgId: string) => ['analytics', 'alerts', orgId] as const,
  search: (orgId: string, q: string) => ['analytics', 'search', orgId, q] as const,
};

export async function fetchDashboardKpis(
  orgId: string,
  warehouseId?: string,
): Promise<DashboardKpis> {
  if (isDemoSessionActive()) {
    const scopedInv = warehouseId
      ? DEMO_INVENTORY_OVERVIEW.filter((r) => r.warehouse_id === warehouseId)
      : DEMO_INVENTORY_OVERVIEW;
    return {
      total_products: DEMO_PRODUCTS.length,
      total_units: scopedInv.reduce((sum, r) => sum + r.quantity_on_hand, 0),
      available_units: scopedInv.reduce((sum, r) => sum + r.quantity_available, 0),
      incoming_units: scopedInv.reduce((sum, r) => sum + r.quantity_incoming, 0),
      outgoing_units: scopedInv.reduce((sum, r) => sum + r.quantity_reserved, 0),
      active_shipments: DEMO_SHIPMENTS.filter(
        (s) => s.shipment_status !== 'delivered' && s.shipment_status !== 'cancelled',
      ).length,
      active_vehicles: DEMO_VEHICLES.length,
      recent_movements: DEMO_MOVEMENTS.length,
    };
  }
  const { data, error } = await supabase.rpc('dashboard_kpis' as never, {
    p_org_id: orgId,
    p_warehouse_id: warehouseId ?? null,
  } as never);
  if (error) throw error;
  return data as DashboardKpis;
}

export async function fetchStockByWarehouse(orgId: string): Promise<StockByWarehouseItem[]> {
  if (isDemoSessionActive()) return DEMO_STOCK_BY_WH;
  const { data, error } = await supabase.rpc('stock_by_warehouse' as never, {
    p_org_id: orgId,
  } as never);
  if (error) throw error;
  return (data ?? []) as StockByWarehouseItem[];
}

export async function fetchMovementTrend(
  orgId: string,
  days = 14,
): Promise<MovementTrendItem[]> {
  if (isDemoSessionActive()) return DEMO_TREND;
  const { data, error } = await supabase.rpc('movement_trend' as never, {
    p_org_id: orgId,
    p_days: days,
  } as never);
  if (error) throw error;
  return (data ?? []) as MovementTrendItem[];
}

export async function fetchShipmentStatusCounts(
  orgId: string,
): Promise<ShipmentStatusCountItem[]> {
  if (isDemoSessionActive()) return DEMO_SHIPMENT_COUNTS;
  const { data, error } = await supabase.rpc('shipment_status_counts' as never, {
    p_org_id: orgId,
  } as never);
  if (error) throw error;
  return (data ?? []) as ShipmentStatusCountItem[];
}

export async function fetchLowStock(orgId: string): Promise<LowStockItem[]> {
  if (isDemoSessionActive()) return DEMO_LOW_STOCK;
  const { data, error } = await supabase.rpc('low_stock' as never, {
    p_org_id: orgId,
    p_limit: 20,
  } as never);
  if (error) throw error;
  return (data ?? []) as LowStockItem[];
}

export async function fetchAlertsFeed(orgId: string): Promise<AlertFeedItem[]> {
  if (isDemoSessionActive()) return DEMO_ALERTS;
  const { data, error } = await supabase.rpc('alerts_feed' as never, {
    p_org_id: orgId,
    p_limit: 50,
  } as never);
  if (error) throw error;
  return (data ?? []) as AlertFeedItem[];
}

export async function runGlobalSearch(
  orgId: string,
  query: string,
): Promise<GlobalSearchResult[]> {
  if (!query.trim()) {
    return [];
  }
  if (isDemoSessionActive()) return searchDemoEntities(query);
  const { data, error } = await supabase.rpc('global_search' as never, {
    p_org_id: orgId,
    p_query: query.trim(),
    p_limit: 15,
  } as never);
  if (error) throw error;
  return (data ?? []) as GlobalSearchResult[];
}
