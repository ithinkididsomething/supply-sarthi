import { DEMO_AUDIT_LOGS, isDemoSessionActive } from '@/lib/demo/hackathonData';
import type { AppRole } from '@/lib/permissions';
import { supabase } from '@/lib/supabase/client';

export interface AuditLogEntry {
  id: string;
  organization_id: string;
  user_id: string | null;
  actor_name: string;
  actor_email: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export const auditKeys = {
  all: ['audit'] as const,
  list: (orgId: string, role: AppRole | null, limit: number) =>
    ['audit', 'list', orgId, role ?? 'none', limit] as const,
};

export async function fetchAuditLogs(
  orgId: string,
  role: AppRole | null,
  limit = 50,
  offset = 0,
): Promise<AuditLogEntry[]> {
  if (isDemoSessionActive()) {
    const filtered = DEMO_AUDIT_LOGS.filter((entry) => {
      if (role === 'admin') return true;
      if (role === 'warehouse_manager') {
        return !['integration_client', 'system_setting', 'api_key'].includes(entry.entity_type);
      }
      if (role === 'inventory_staff') {
        return [
          'product',
          'batch',
          'stock_movement',
          'product_condition',
          'location',
          'cv_event',
        ].includes(entry.entity_type);
      }
      if (role === 'logistics_staff') {
        return ['shipment', 'vehicle', 'tracking_event', 'route'].includes(entry.entity_type);
      }
      return false;
    });
    return filtered.slice(offset, offset + limit);
  }

  const { data, error } = await supabase.rpc('list_audit_logs' as never, {
    p_org_id: orgId,
    p_limit: limit,
    p_offset: offset,
  } as never);

  if (error) {
    throw error;
  }
  return (data ?? []) as AuditLogEntry[];
}
