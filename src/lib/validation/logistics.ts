export type ShipmentStatus =
  | 'draft'
  | 'ready'
  | 'assigned'
  | 'dispatched'
  | 'in_transit'
  | 'delivery_failed'
  | 'delivered'
  | 'cancelled';

export type VehicleOperationalStatus =
  | 'available'
  | 'assigned'
  | 'in_transit'
  | 'maintenance'
  | 'inactive';

export const SHIPMENT_LIFECYCLE_STEPS: readonly ShipmentStatus[] = [
  'draft',
  'ready',
  'assigned',
  'dispatched',
  'in_transit',
  'delivered',
];

const ALLOWED_TRANSITIONS: Record<ShipmentStatus, readonly ShipmentStatus[]> = {
  draft: ['ready', 'cancelled'],
  ready: ['assigned', 'cancelled'],
  assigned: ['dispatched', 'cancelled'],
  dispatched: ['in_transit'],
  in_transit: ['delivered', 'delivery_failed'],
  delivery_failed: ['in_transit'],
  delivered: [],
  cancelled: [],
};

export function canTransitionShipment(from: ShipmentStatus, to: ShipmentStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function getAllowedNextStatuses(from: ShipmentStatus): readonly ShipmentStatus[] {
  return ALLOWED_TRANSITIONS[from];
}

export function canCancelShipment(status: ShipmentStatus): boolean {
  return canTransitionShipment(status, 'cancelled');
}

export function isVehicleEligibleForShipment(
  vehicleStatus: VehicleOperationalStatus,
  vehicleCapacity: number | null,
  shipmentTotalQty: number,
): boolean {
  if (vehicleStatus !== 'available') {
    return false;
  }
  if (vehicleCapacity !== null && shipmentTotalQty > vehicleCapacity) {
    return false;
  }
  return true;
}

export function validateShipmentDestination(address: string): string | null {
  if (address.trim().length < 3) {
    return 'validation.destinationRequired';
  }
  return null;
}
