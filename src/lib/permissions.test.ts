import { describe, expect, it } from 'vitest';
import { hasAnyPermission, hasPermission, ROLE_PERMISSIONS } from '@/lib/permissions';

describe('permissions matrix', () => {
  it('grants admin full settings and audit permissions', () => {
    expect(hasPermission('admin', 'settings:users:write')).toBe(true);
    expect(hasPermission('admin', 'settings:org:write')).toBe(true);
    expect(hasPermission('admin', 'audit:read')).toBe(true);
  });

  it('denies viewer write and admin permissions', () => {
    expect(hasPermission('viewer', 'dashboard:read')).toBe(true);
    expect(hasPermission('viewer', 'inventory:write')).toBe(false);
    expect(hasPermission('viewer', 'logistics:write')).toBe(false);
    expect(hasPermission('viewer', 'settings:users:write')).toBe(false);
  });

  it('handles null/undefined roles safely', () => {
    expect(hasPermission(null, 'dashboard:read')).toBe(false);
    expect(hasAnyPermission(undefined, ['dashboard:read'])).toBe(false);
    expect(Object.keys(ROLE_PERMISSIONS)).toHaveLength(5);
  });
});
