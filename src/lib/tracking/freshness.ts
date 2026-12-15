export type FreshnessState = 'live' | 'delayed' | 'stale' | 'offline';

export interface FreshnessThresholds {
  liveMaxSeconds: number;
  delayedMaxSeconds: number;
  staleMaxSeconds: number;
}

export const DEFAULT_FRESHNESS_THRESHOLDS: FreshnessThresholds = {
  liveMaxSeconds: 60,
  delayedMaxSeconds: 300,
  staleMaxSeconds: 1800,
};

export function classifyFreshness(
  recordedAtIso: string | null | undefined,
  nowMs: number = Date.now(),
  thresholds: FreshnessThresholds = DEFAULT_FRESHNESS_THRESHOLDS,
): FreshnessState {
  if (!recordedAtIso) {
    return 'offline';
  }
  const recordedMs = Date.parse(recordedAtIso);
  if (Number.isNaN(recordedMs)) {
    return 'offline';
  }
  const ageSeconds = Math.max(0, (nowMs - recordedMs) / 1000);
  if (ageSeconds <= thresholds.liveMaxSeconds) {
    return 'live';
  }
  if (ageSeconds <= thresholds.delayedMaxSeconds) {
    return 'delayed';
  }
  if (ageSeconds <= thresholds.staleMaxSeconds) {
    return 'stale';
  }
  return 'offline';
}

export interface VehicleLocationRecord {
  vehicle_id: string;
  organization_id: string;
  shipment_id: string | null;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  source: 'gps_device' | 'driver_mobile' | 'simulated' | 'manual';
  recorded_at: string;
  received_at: string;
}

export function applyRealtimeLocationUpdate(
  currentList: readonly VehicleLocationRecord[],
  incoming: VehicleLocationRecord,
): VehicleLocationRecord[] {
  const existing = currentList.find((item) => item.vehicle_id === incoming.vehicle_id);
  if (!existing) {
    return [...currentList, incoming];
  }
  const existingMs = Date.parse(existing.recorded_at);
  const incomingMs = Date.parse(incoming.recorded_at);
  if (!Number.isNaN(existingMs) && !Number.isNaN(incomingMs) && incomingMs <= existingMs) {
    return [...currentList];
  }
  return currentList.map((item) =>
    item.vehicle_id === incoming.vehicle_id ? incoming : item,
  );
}
