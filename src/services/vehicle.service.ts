import { DEMO_VEHICLES, isDemoSessionActive } from '@/lib/demo/hackathonData';
import { supabase } from '@/lib/supabase/client';
import { sanitizePostgrestFilterTerm } from '@/lib/utils/formatters';
import type { VehicleOperationalStatus } from '@/lib/validation/logistics';

export interface VehicleRow {
  id: string;
  organization_id: string;
  vehicle_number: string;
  vehicle_type: string;
  capacity: number | null;
  operational_status: VehicleOperationalStatus;
  created_at: string;
  updated_at: string;
}

export const vehicleKeys = {
  all: ['vehicles'] as const,
  list: (orgId: string, page: number, search: string) =>
    ['vehicles', 'list', orgId, page, search] as const,
  available: (orgId: string) => ['vehicles', 'available', orgId] as const,
};

export async function fetchVehicles(
  orgId: string,
  page: number,
  pageSize: number,
  search?: string,
): Promise<{ rows: VehicleRow[]; total: number }> {
  if (isDemoSessionActive()) {
    const q = search?.trim().toLowerCase() ?? '';
    const filtered = q
      ? DEMO_VEHICLES.filter(
          (v) =>
            v.vehicle_number.toLowerCase().includes(q) ||
            v.vehicle_type.toLowerCase().includes(q),
        )
      : DEMO_VEHICLES;
    return { rows: filtered, total: filtered.length };
  }
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  let query = supabase
    .from('vehicles' as never)
    .select('*', { count: 'exact' })
    .eq('organization_id', orgId)
    .order('vehicle_number', { ascending: true })
    .range(from, to);

  const q = sanitizePostgrestFilterTerm(search ?? '');
  if (q !== '') {
    query = query.or(`vehicle_number.ilike.%${q}%,vehicle_type.ilike.%${q}%`);
  }

  const { data, error, count } = await query;
  if (error) {
    throw error;
  }
  return { rows: (data ?? []) as VehicleRow[], total: count ?? 0 };
}

export async function createVehicle(input: {
  organization_id: string;
  vehicle_number: string;
  vehicle_type: string;
  capacity?: number | null;
}): Promise<VehicleRow> {
  const { data, error } = await supabase
    .from('vehicles' as never)
    .insert(input as never)
    .select('*')
    .single();
  if (error) {
    throw error;
  }
  return data as VehicleRow;
}

export async function updateVehicleStatus(
  id: string,
  operational_status: VehicleOperationalStatus,
): Promise<VehicleRow> {
  const { data, error } = await supabase
    .from('vehicles' as never)
    .update({ operational_status } as never)
    .eq('id', id)
    .select('*')
    .single();
  if (error) {
    throw error;
  }
  return data as VehicleRow;
}
