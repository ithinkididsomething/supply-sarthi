import {
  DEMO_LOCATIONS,
  DEMO_OCCUPANCY,
  DEMO_WAREHOUSES,
  isDemoSessionActive,
} from '@/lib/demo/hackathonData';
import { supabase } from '@/lib/supabase/client';
import type { Database, LocationType, WarehouseStatus } from '@/lib/supabase/database.types';

export type WarehouseRow = Database['public']['Tables']['warehouses']['Row'];
export type LocationRow = Database['public']['Tables']['locations']['Row'];
export type LocationOccupancyRow = Database['public']['Views']['location_occupancy']['Row'];

export const warehouseKeys = {
  all: ['warehouses'] as const,
  list: (orgId: string, page: number, search: string) =>
    ['warehouses', 'list', orgId, page, search] as const,
  locations: (orgId: string, warehouseId?: string) =>
    ['warehouses', 'locations', orgId, warehouseId ?? 'all'] as const,
  occupancy: (orgId: string, warehouseId?: string) =>
    ['warehouses', 'occupancy', orgId, warehouseId ?? 'all'] as const,
};

export async function fetchWarehouses(
  orgId: string,
  page: number,
  pageSize: number,
  search?: string,
): Promise<{ rows: WarehouseRow[]; total: number }> {
  if (isDemoSessionActive()) {
    const q = search?.trim().toLowerCase() ?? '';
    const filtered = q
      ? DEMO_WAREHOUSES.filter(
          (w) => w.name.toLowerCase().includes(q) || w.warehouse_code.toLowerCase().includes(q),
        )
      : DEMO_WAREHOUSES;
    return { rows: filtered, total: filtered.length };
  }
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  let query = supabase
    .from('warehouses')
    .select('*', { count: 'exact' })
    .eq('organization_id', orgId)
    .order('name', { ascending: true })
    .range(from, to);

  if (search && search.trim() !== '') {
    const q = search.trim();
    query = query.or(`name.ilike.%${q}%,warehouse_code.ilike.%${q}%`);
  }

  const { data, error, count } = await query;
  if (error) {
    throw error;
  }
  return { rows: data ?? [], total: count ?? 0 };
}

export async function createWarehouse(input: {
  organization_id: string;
  name: string;
  warehouse_code: string;
  address?: string;
  latitude?: number | null;
  longitude?: number | null;
}): Promise<WarehouseRow> {
  const { data, error } = await supabase.from('warehouses').insert(input).select('*').single();
  if (error) {
    throw error;
  }
  return data;
}

export async function updateWarehouse(
  id: string,
  input: {
    name?: string;
    address?: string;
    latitude?: number | null;
    longitude?: number | null;
    status?: WarehouseStatus;
  },
): Promise<WarehouseRow> {
  const { data, error } = await supabase
    .from('warehouses')
    .update(input)
    .eq('id', id)
    .select('*')
    .single();
  if (error) {
    throw error;
  }
  return data;
}

export async function fetchLocations(orgId: string, warehouseId?: string): Promise<LocationRow[]> {
  if (isDemoSessionActive()) {
    return warehouseId
      ? DEMO_LOCATIONS.filter((l) => l.warehouse_id === warehouseId)
      : DEMO_LOCATIONS;
  }
  let query = supabase
    .from('locations')
    .select('*')
    .eq('organization_id', orgId)
    .order('location_code', { ascending: true });

  if (warehouseId) {
    query = query.eq('warehouse_id', warehouseId);
  }

  const { data, error } = await query;
  if (error) {
    throw error;
  }
  return data ?? [];
}

export async function createLocation(input: {
  organization_id: string;
  warehouse_id: string;
  parent_location_id?: string | null;
  location_code: string;
  location_name: string;
  location_type: LocationType;
  capacity?: number | null;
}): Promise<LocationRow> {
  const { data, error } = await supabase.from('locations').insert(input).select('*').single();
  if (error) {
    throw error;
  }
  return data;
}

export async function fetchLocationOccupancy(
  orgId: string,
  warehouseId?: string,
): Promise<LocationOccupancyRow[]> {
  if (isDemoSessionActive()) {
    return warehouseId
      ? DEMO_OCCUPANCY.filter((o) => o.warehouse_id === warehouseId)
      : DEMO_OCCUPANCY;
  }
  let query = supabase
    .from('location_occupancy')
    .select('*')
    .eq('organization_id', orgId)
    .order('location_code', { ascending: true });

  if (warehouseId) {
    query = query.eq('warehouse_id', warehouseId);
  }

  const { data, error } = await query;
  if (error) {
    throw error;
  }
  return data ?? [];
}
