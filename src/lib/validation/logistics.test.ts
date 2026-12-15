import { describe, expect, it } from 'vitest';
import {
  canCancelShipment,
  canTransitionShipment,
  getAllowedNextStatuses,
  isVehicleEligibleForShipment,
  validateShipmentDestination,
} from '@/lib/validation/logistics';

describe('logistics transition & wizard validation', () => {
  it('enforces allowed shipment transitions', () => {
    expect(canTransitionShipment('draft', 'ready')).toBe(true);
    expect(canTransitionShipment('draft', 'delivered')).toBe(false);
    expect(canTransitionShipment('delivery_failed', 'in_transit')).toBe(true);
    expect(getAllowedNextStatuses('in_transit')).toEqual(['delivered', 'delivery_failed']);
  });

  it('allows cancel only before dispatch', () => {
    expect(canCancelShipment('draft')).toBe(true);
    expect(canCancelShipment('ready')).toBe(true);
    expect(canCancelShipment('assigned')).toBe(true);
    expect(canCancelShipment('dispatched')).toBe(false);
    expect(canCancelShipment('delivered')).toBe(false);
  });

  it('checks vehicle eligibility by status and capacity', () => {
    expect(isVehicleEligibleForShipment('available', 100, 80)).toBe(true);
    expect(isVehicleEligibleForShipment('available', 50, 80)).toBe(false);
    expect(isVehicleEligibleForShipment('assigned', 100, 20)).toBe(false);
    expect(isVehicleEligibleForShipment('available', null, 500)).toBe(true);
  });

  it('validates destination address', () => {
    expect(validateShipmentDestination('ab')).toBe('validation.destinationRequired');
    expect(validateShipmentDestination('Bhopal Hub')).toBeNull();
  });
});
