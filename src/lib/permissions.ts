export type AppRole =
  | 'admin'
  | 'warehouse_manager'
  | 'inventory_staff'
  | 'logistics_staff'
  | 'viewer';

export type PrimaryRole =
  | 'admin'
  | 'warehouse_manager'
  | 'inventory_staff'
  | 'logistics_staff';

export const PRIMARY_ROLES: readonly PrimaryRole[] = [
  'admin',
  'warehouse_manager',
  'inventory_staff',
  'logistics_staff',
] as const;

export function isPrimaryRole(role: AppRole | null | undefined): role is PrimaryRole {
  return Boolean(role && (PRIMARY_ROLES as readonly string[]).includes(role));
}

export function getRoleDisplayKey(role: AppRole | null | undefined): string {
  switch (role) {
    case 'admin':
      return 'roles.admin';
    case 'warehouse_manager':
      return 'roles.warehouse_manager';
    case 'inventory_staff':
      return 'roles.inventory_staff';
    case 'logistics_staff':
      return 'roles.logistics_staff';
    case 'viewer':
      return 'roles.viewer';
    default:
      return 'roles.inventory_staff';
  }
}

export type Permission =
  // Dashboards
  | 'dashboard:read'
  | 'dashboard:full'
  | 'dashboard:inventory'
  | 'dashboard:logistics'
  // Products & Catalogue
  | 'products:read'
  | 'products:manage'
  // Inventory & Stock Operations
  | 'inventory:read'
  | 'inventory:write'
  | 'inventory:receive'
  | 'inventory:transfer'
  | 'inventory:adjust'
  | 'inventory:reverse'
  // Warehouses & Locations
  | 'warehouse:read'
  | 'warehouse:write'
  // Visibility Subsystems (read-only consumers of Taha's subsystems + condition records)
  | 'expiry:read'
  | 'condition:read'
  | 'condition:write'
  // CV Detections / Scan Handoffs
  | 'detections:read'
  | 'detections:ingest'
  | 'detections:review'
  // Logistics, Shipments, Vehicles, Routes, Tracking
  | 'logistics:read'
  | 'logistics:write'
  | 'shipments:read'
  | 'shipments:write'
  | 'vehicles:manage'
  | 'routes:manage'
  | 'tracking:read'
  | 'tracking:full'
  // Alerts & Reports
  | 'alerts:read'
  | 'reports:read'
  | 'reports:inventory'
  | 'reports:logistics'
  | 'reports:all'
  // Organization, Users & Roles
  | 'settings:org:write'
  | 'settings:users:read'
  | 'settings:users:operational'
  | 'settings:users:write'
  // Technical Administration (Executive / Technical Admin ONLY)
  | 'settings:technical:read'
  | 'settings:technical:write'
  | 'integrations:read'
  | 'integrations:write'
  | 'system:health:read'
  // Audit Logs
  | 'audit:read'
  | 'audit:operational'
  | 'audit:self'
  // Supply Sarthi 2.0: Requests & Tokens
  | 'requests:read'
  | 'requests:create:dispatch'
  | 'requests:create:receiving'
  | 'requests:create:shortage'
  | 'requests:approve'
  // Supply Sarthi 2.0: Location Intelligence & Condition Inspections
  | 'locations:inspect'
  // Supply Sarthi 2.0: QR Code Generation (STRICTLY Admin + Manager ONLY)
  | 'qr:generate'
  // AI Assistant: read-only Gemini Q&A and reorder insights
  | 'ai:read';

/**
 * Centralized 4-role RBAC permission matrix aligned with SUPPLY SARTHI's operational philosophy.
 *
 * - `admin` (Executive / Technical Admin): complete operational + technical ownership.
 * - `warehouse_manager` (Manager): complete operational oversight, zero technical/integration secrets.
 * - `inventory_staff`: products, receiving, storage locations, stock, batches/expiry, conditions, relevant read-only shipment context.
 * - `logistics_staff`: shipments, dispatch, vehicles, routes, live tracking, relevant read-only stock/batch/expiry/condition context.
 * - `viewer` (legacy DB enum compatibility): strictly read-only operational visibility. Retired from primary UI selectors.
 */
export const ROLE_PERMISSIONS: Record<AppRole, readonly Permission[]> = {
  admin: [
    'dashboard:read',
    'dashboard:full',
    'dashboard:inventory',
    'dashboard:logistics',
    'products:read',
    'products:manage',
    'inventory:read',
    'inventory:write',
    'inventory:receive',
    'inventory:transfer',
    'inventory:adjust',
    'inventory:reverse',
    'warehouse:read',
    'warehouse:write',
    'expiry:read',
    'condition:read',
    'condition:write',
    'detections:read',
    'detections:ingest',
    'detections:review',
    'logistics:read',
    'logistics:write',
    'shipments:read',
    'shipments:write',
    'vehicles:manage',
    'routes:manage',
    'tracking:read',
    'tracking:full',
    'alerts:read',
    'reports:read',
    'reports:inventory',
    'reports:logistics',
    'reports:all',
    'settings:org:write',
    'settings:users:read',
    'settings:users:operational',
    'settings:users:write',
    'settings:technical:read',
    'settings:technical:write',
    'integrations:read',
    'integrations:write',
    'system:health:read',
    'audit:read',
    'audit:operational',
    'audit:self',
    'requests:read',
    'requests:create:dispatch',
    'requests:create:receiving',
    'requests:create:shortage',
    'requests:approve',
    'locations:inspect',
    'qr:generate',
    'ai:read',
  ],
  warehouse_manager: [
    'dashboard:read',
    'dashboard:full',
    'dashboard:inventory',
    'dashboard:logistics',
    'products:read',
    'products:manage',
    'inventory:read',
    'inventory:write',
    'inventory:receive',
    'inventory:transfer',
    'inventory:adjust',
    'inventory:reverse',
    'warehouse:read',
    'warehouse:write',
    'expiry:read',
    'condition:read',
    'condition:write',
    'detections:read',
    'detections:ingest',
    'detections:review',
    'logistics:read',
    'logistics:write',
    'shipments:read',
    'shipments:write',
    'vehicles:manage',
    'routes:manage',
    'tracking:read',
    'tracking:full',
    'alerts:read',
    'reports:read',
    'reports:inventory',
    'reports:logistics',
    'reports:all',
    'settings:users:read',
    'settings:users:operational',
    'audit:read',
    'audit:operational',
    'audit:self',
    'requests:read',
    'requests:create:dispatch',
    'requests:create:receiving',
    'requests:create:shortage',
    'requests:approve',
    'locations:inspect',
    'qr:generate',
    'ai:read',
  ],
  inventory_staff: [
    'dashboard:read',
    'dashboard:inventory',
    'products:read',
    'products:manage',
    'inventory:read',
    'inventory:write',
    'inventory:receive',
    'inventory:transfer',
    'warehouse:read',
    'warehouse:write',
    'expiry:read',
    'condition:read',
    'condition:write',
    'detections:read',
    'detections:ingest',
    // Cross-visibility: read-only shipments & live tracking context
    'shipments:read',
    'tracking:read',
    'alerts:read',
    'reports:read',
    'reports:inventory',
    'requests:read',
    'requests:create:receiving',
    'requests:create:shortage',
    'locations:inspect',
    'ai:read',
  ],
  logistics_staff: [
    'dashboard:read',
    'dashboard:logistics',
    // Cross-visibility: read-only product, stock, warehouse, expiry & condition context
    'products:read',
    'inventory:read',
    'warehouse:read',
    'expiry:read',
    'condition:read',
    'logistics:read',
    'logistics:write',
    'shipments:read',
    'shipments:write',
    'vehicles:manage',
    'routes:manage',
    'tracking:read',
    'tracking:full',
    'alerts:read',
    'reports:read',
    'reports:logistics',
    'requests:read',
    'requests:create:dispatch',
    'qr:generate',
  ],
  viewer: [
    'dashboard:read',
    'products:read',
    'inventory:read',
    'warehouse:read',
    'expiry:read',
    'condition:read',
    'logistics:read',
    'shipments:read',
    'tracking:read',
    'alerts:read',
    'reports:read',
  ],
};

export function hasPermission(role: AppRole | null | undefined, permission: Permission): boolean {
  if (!role) {
    return false;
  }
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function hasAnyPermission(
  role: AppRole | null | undefined,
  permissions: readonly Permission[],
): boolean {
  return permissions.some((p) => hasPermission(role, p));
}
