import { supabase } from '@/lib/supabase/client';
import type { VehicleLocationRecord } from '@/lib/tracking/freshness';

export interface TrackingEventRecord {
  id: string;
  organization_id: string;
  vehicle_id: string;
  shipment_id: string | null;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  source: 'gps_device' | 'driver_mobile' | 'simulated' | 'manual';
  event_identifier: string;
  recorded_at: string;
  received_at: string;
}

export const trackingKeys = {
  all: ['tracking'] as const,
  current: (orgId: string) => ['tracking', 'current', orgId] as const,
  history: (vehicleId: string) => ['tracking', 'history', vehicleId] as const,
};

export async function fetchCurrentLocations(orgId: string): Promise<VehicleLocationRecord[]> {
  const { data, error } = await supabase
    .from('vehicle_current_locations' as never)
    .select('*')
    .eq('organization_id', orgId)
    .order('recorded_at', { ascending: false });
  if (error) {
    throw error;
  }
  return (data ?? []) as VehicleLocationRecord[];
}

export async function fetchTrackingHistory(
  vehicleId: string,
  limit = 50,
): Promise<TrackingEventRecord[]> {
  const { data, error } = await supabase
    .from('tracking_events' as never)
    .select('*')
    .eq('vehicle_id', vehicleId)
    .order('recorded_at', { ascending: true })
    .limit(limit);
  if (error) {
    throw error;
  }
  return (data ?? []) as TrackingEventRecord[];
}

export async function ingestSimulatedLocation(input: {
  vehicleId: string;
  shipmentId?: string | null;
  latitude: number;
  longitude: number;
  eventIdentifier: string;
}): Promise<unknown> {
  const { data, error } = await supabase.rpc('ingest_location_event' as never, {
    p_vehicle_id: input.vehicleId,
    p_latitude: input.latitude,
    p_longitude: input.longitude,
    p_recorded_at: new Date().toISOString(),
    p_source: 'simulated',
    p_event_identifier: input.eventIdentifier,
    p_shipment_id: input.shipmentId ?? null,
    p_accuracy: 10,
  } as never);
  if (error) {
    throw error;
  }
  return data;
}
