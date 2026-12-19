import { describe, expect, it } from 'vitest';
import {
  buildLocationPath,
  buildWarehouseInventoryMap,
  classifyMapStatus,
} from '@/features/locations/inventoryMapModel';
import {
  DEMO_BATCHES,
  DEMO_INVENTORY_OVERVIEW,
  DEMO_LOCATIONS,
  DEMO_OCCUPANCY,
  DEMO_PRODUCTS,
  DEMO_WAREHOUSES,
} from '@/lib/demo/hackathonData';

describe('inventoryMapModel', () => {
  it('classifies map statuses with expired/critical > warning > movement > green > grey', () => {
    expect(
      classifyMapStatus({
        isActive: true,
        totalOnHand: 0,
        occupancyPct: 0,
        expiredCount: 0,
        expiringSoonCount: 0,
        conditionAlertCount: 0,
        reservedUnits: 0,
        incomingUnits: 0,
      }),
    ).toBe('grey');

    expect(
      classifyMapStatus({
        isActive: true,
        totalOnHand: 100,
        occupancyPct: 40,
        expiredCount: 1,
        expiringSoonCount: 0,
        conditionAlertCount: 0,
        reservedUnits: 0,
        incomingUnits: 0,
      }),
    ).toBe('red');

    expect(
      classifyMapStatus({
        isActive: true,
        totalOnHand: 100,
        occupancyPct: 80,
        expiredCount: 0,
        expiringSoonCount: 0,
        conditionAlertCount: 0,
        reservedUnits: 0,
        incomingUnits: 0,
      }),
    ).toBe('yellow');

    expect(
      classifyMapStatus({
        isActive: true,
        totalOnHand: 100,
        occupancyPct: 40,
        expiredCount: 0,
        expiringSoonCount: 0,
        conditionAlertCount: 0,
        reservedUnits: 10,
        incomingUnits: 0,
      }),
    ).toBe('blue');
  });

  it('builds hierarchical warehouse map summaries from real seed records', () => {
    const summaries = buildWarehouseInventoryMap({
      warehouses: DEMO_WAREHOUSES,
      locations: DEMO_LOCATIONS,
      occupancy: DEMO_OCCUPANCY,
      inventory: DEMO_INVENTORY_OVERVIEW,
      products: DEMO_PRODUCTS,
      batches: DEMO_BATCHES,
    });

    expect(summaries).toHaveLength(DEMO_WAREHOUSES.length);
    const delhi = summaries.find((s) => s.warehouse.id === 'wh-del')!;
    expect(delhi.skuCount).toBeGreaterThan(0);
    expect(delhi.locationCount).toBeGreaterThan(0);
    expect(delhi.occupiedCapacity).toBeGreaterThan(0);
  });

  it('highlights matching locations across search queries and resolves parent chains', () => {
    const summaries = buildWarehouseInventoryMap({
      warehouses: DEMO_WAREHOUSES,
      locations: DEMO_LOCATIONS,
      occupancy: DEMO_OCCUPANCY,
      inventory: DEMO_INVENTORY_OVERVIEW,
      products: DEMO_PRODUCTS,
      batches: DEMO_BATCHES,
      filters: { query: 'MUM-QUAR-Q1' },
    });

    const mumbai = summaries.find((s) => s.warehouse.id === 'wh-mum')!;
    expect(mumbai.matchedLocations).toBeGreaterThanOrEqual(1);

    const path = buildLocationPath('loc-5', DEMO_LOCATIONS);
    expect(path.map((l) => l.location_code)).toContain('DEL-SHELF-A3');
  });
});
