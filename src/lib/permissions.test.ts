import { describe, expect, it } from 'vitest';
import {
  hasAnyPermission,
  hasPermission,
  PRIMARY_ROLES,
  ROLE_PERMISSIONS,
} from '@/lib/permissions';

describe('4-role centralized permissions matrix', () => {
  it('exposes exactly four primary application roles', () => {
    expect(PRIMARY_ROLES).toEqual([
      'admin',
      'warehouse_manager',
      'inventory_staff',
      'logistics_staff',
    ]);
    expect(Object.keys(ROLE_PERMISSIONS)).toContain('viewer');
  });

  it('grants Executive / Technical Admin full operational and technical control', () => {
    expect(hasPermission('admin', 'settings:users:write')).toBe(true);
    expect(hasPermission('admin', 'settings:org:write')).toBe(true);
    expect(hasPermission('admin', 'settings:technical:write')).toBe(true);
    expect(hasPermission('admin', 'integrations:write')).toBe(true);
    expect(hasPermission('admin', 'system:health:read')).toBe(true);
    expect(hasPermission('admin', 'audit:read')).toBe(true);
    expect(hasPermission('admin', 'inventory:adjust')).toBe(true);
    expect(hasPermission('admin', 'shipments:write')).toBe(true);
    expect(hasPermission('admin', 'qr:generate')).toBe(true);
    expect(hasPermission('admin', 'requests:approve')).toBe(true);
    expect(hasPermission('admin', 'ai:read')).toBe(true);
  });

  it('grants Manager full operational oversight while blocking technical administration', () => {
    expect(hasPermission('warehouse_manager', 'dashboard:full')).toBe(true);
    expect(hasPermission('warehouse_manager', 'inventory:adjust')).toBe(true);
    expect(hasPermission('warehouse_manager', 'inventory:reverse')).toBe(true);
    expect(hasPermission('warehouse_manager', 'detections:review')).toBe(true);
    expect(hasPermission('warehouse_manager', 'shipments:write')).toBe(true);
    expect(hasPermission('warehouse_manager', 'reports:all')).toBe(true);
    expect(hasPermission('warehouse_manager', 'audit:operational')).toBe(true);
    expect(hasPermission('warehouse_manager', 'settings:users:operational')).toBe(true);
    expect(hasPermission('warehouse_manager', 'qr:generate')).toBe(true);
    expect(hasPermission('warehouse_manager', 'requests:approve')).toBe(true);
    expect(hasPermission('warehouse_manager', 'ai:read')).toBe(true);

    // Explicitly excluded technical foundation controls
    expect(hasPermission('warehouse_manager', 'settings:org:write')).toBe(false);
    expect(hasPermission('warehouse_manager', 'settings:users:write')).toBe(false);
    expect(hasPermission('warehouse_manager', 'settings:technical:read')).toBe(false);
    expect(hasPermission('warehouse_manager', 'settings:technical:write')).toBe(false);
    expect(hasPermission('warehouse_manager', 'integrations:read')).toBe(false);
    expect(hasPermission('warehouse_manager', 'integrations:write')).toBe(false);
    expect(hasPermission('warehouse_manager', 'system:health:read')).toBe(false);
  });

  it('scopes Inventory Staff to stock/warehouse with read-only shipment context', () => {
    expect(hasPermission('inventory_staff', 'dashboard:inventory')).toBe(true);
    expect(hasPermission('inventory_staff', 'inventory:receive')).toBe(true);
    expect(hasPermission('inventory_staff', 'inventory:transfer')).toBe(true);
    expect(hasPermission('inventory_staff', 'warehouse:write')).toBe(true);
    expect(hasPermission('inventory_staff', 'condition:write')).toBe(true);
    expect(hasPermission('inventory_staff', 'detections:ingest')).toBe(true);
    expect(hasPermission('inventory_staff', 'reports:inventory')).toBe(true);
    expect(hasPermission('inventory_staff', 'shipments:read')).toBe(true);

    // Blocked controls
    expect(hasPermission('inventory_staff', 'inventory:adjust')).toBe(false);
    expect(hasPermission('inventory_staff', 'detections:review')).toBe(false);
    expect(hasPermission('inventory_staff', 'shipments:write')).toBe(false);
    expect(hasPermission('inventory_staff', 'vehicles:manage')).toBe(false);
    expect(hasPermission('inventory_staff', 'routes:manage')).toBe(false);
    expect(hasPermission('inventory_staff', 'integrations:read')).toBe(false);
    expect(hasPermission('inventory_staff', 'settings:users:write')).toBe(false);
    expect(hasPermission('inventory_staff', 'audit:read')).toBe(false);
    expect(hasPermission('inventory_staff', 'audit:operational')).toBe(false);
    expect(hasPermission('inventory_staff', 'audit:self')).toBe(false);
    expect(hasPermission('inventory_staff', 'qr:generate')).toBe(false);
    expect(hasPermission('inventory_staff', 'requests:create:receiving')).toBe(true);
    expect(hasPermission('inventory_staff', 'requests:create:shortage')).toBe(true);
    expect(hasPermission('inventory_staff', 'requests:approve')).toBe(false);
    expect(hasPermission('inventory_staff', 'locations:inspect')).toBe(true);
    expect(hasPermission('inventory_staff', 'ai:read')).toBe(true);
  });

  it('scopes Logistics Staff to transportation with read-only stock/expiry/condition context', () => {
    expect(hasPermission('logistics_staff', 'dashboard:logistics')).toBe(true);
    expect(hasPermission('logistics_staff', 'shipments:write')).toBe(true);
    expect(hasPermission('logistics_staff', 'vehicles:manage')).toBe(true);
    expect(hasPermission('logistics_staff', 'routes:manage')).toBe(true);
    expect(hasPermission('logistics_staff', 'tracking:full')).toBe(true);
    expect(hasPermission('logistics_staff', 'reports:logistics')).toBe(true);
    // Read-only visibility across boundaries
    expect(hasPermission('logistics_staff', 'inventory:read')).toBe(true);
    expect(hasPermission('logistics_staff', 'expiry:read')).toBe(true);
    expect(hasPermission('logistics_staff', 'condition:read')).toBe(true);

    // Blocked stock & technical controls
    expect(hasPermission('logistics_staff', 'inventory:write')).toBe(false);
    expect(hasPermission('logistics_staff', 'inventory:receive')).toBe(false);
    expect(hasPermission('logistics_staff', 'inventory:transfer')).toBe(false);
    expect(hasPermission('logistics_staff', 'warehouse:write')).toBe(false);
    expect(hasPermission('logistics_staff', 'detections:review')).toBe(false);
    expect(hasPermission('logistics_staff', 'integrations:read')).toBe(false);
    expect(hasPermission('logistics_staff', 'settings:users:write')).toBe(false);
    expect(hasPermission('logistics_staff', 'audit:read')).toBe(false);
    expect(hasPermission('logistics_staff', 'audit:operational')).toBe(false);
    expect(hasPermission('logistics_staff', 'audit:self')).toBe(false);
    expect(hasPermission('logistics_staff', 'qr:generate')).toBe(true);
    expect(hasPermission('logistics_staff', 'requests:create:dispatch')).toBe(true);
    expect(hasPermission('logistics_staff', 'requests:create:shortage')).toBe(false);
    expect(hasPermission('logistics_staff', 'requests:approve')).toBe(false);
    expect(hasPermission('logistics_staff', 'ai:read')).toBe(false);
  });

  it('denies legacy viewer write and admin permissions and handles null roles safely', () => {
    expect(hasPermission('viewer', 'dashboard:read')).toBe(true);
    expect(hasPermission('viewer', 'ai:read')).toBe(false);
    expect(hasPermission('viewer', 'inventory:write')).toBe(false);
    expect(hasPermission('viewer', 'logistics:write')).toBe(false);
    expect(hasPermission('viewer', 'settings:users:write')).toBe(false);
    expect(hasPermission(null, 'dashboard:read')).toBe(false);
    expect(hasAnyPermission(undefined, ['dashboard:read'])).toBe(false);
  });
});
