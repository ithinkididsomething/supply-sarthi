export type AppRole =
  | 'admin'
  | 'warehouse_manager'
  | 'inventory_staff'
  | 'logistics_staff'
  | 'viewer';

export type Permission =
  | 'dashboard:read'
  | 'inventory:read'
  | 'inventory:write'
  | 'warehouse:read'
  | 'warehouse:write'
  | 'logistics:read'
  | 'logistics:write'
  | 'alerts:read'
  | 'reports:read'
  | 'settings:org:write'
  | 'settings:users:read'
  | 'settings:users:write'
  | 'audit:read';

export const ROLE_PERMISSIONS: Record<AppRole, readonly Permission[]> = {
  admin: [
    'dashboard:read',
    'inventory:read',
    'inventory:write',
    'warehouse:read',
    'warehouse:write',
    'logistics:read',
    'logistics:write',
    'alerts:read',
    'reports:read',
    'settings:org:write',
    'settings:users:read',
    'settings:users:write',
    'audit:read',
  ],
  warehouse_manager: [
    'dashboard:read',
    'inventory:read',
    'inventory:write',
    'warehouse:read',
    'warehouse:write',
    'logistics:read',
    'logistics:write',
    'alerts:read',
    'reports:read',
    'settings:users:read',
    'audit:read',
  ],
  inventory_staff: [
    'dashboard:read',
    'inventory:read',
    'inventory:write',
    'warehouse:read',
    'alerts:read',
  ],
  logistics_staff: [
    'dashboard:read',
    'inventory:read',
    'warehouse:read',
    'logistics:read',
    'logistics:write',
    'alerts:read',
  ],
  viewer: [
    'dashboard:read',
    'inventory:read',
    'warehouse:read',
    'logistics:read',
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
