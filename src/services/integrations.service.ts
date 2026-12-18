import {
  DEMO_EXPIRY_STATUSES,
  DEMO_INTEGRATION_HEALTH,
  DEMO_LOCATIONS,
  DEMO_ORG_ID,
  DEMO_PRODUCT_CONDITIONS,
  DEMO_PRODUCTS,
  isDemoSessionActive,
} from '@/lib/demo/hackathonData';
import { supabase } from '@/lib/supabase/client';

export type CvEventStatus =
  | 'received'
  | 'pending_review'
  | 'approved'
  | 'rejected'
  | 'invalid'
  | 'duplicate';

export interface CvEventRow {
  id: string;
  organization_id: string;
  event_id: string;
  event_type: string;
  product_id: string | null;
  batch_id: string | null;
  warehouse_id: string | null;
  location_id: string | null;
  quantity: number | null;
  direction: 'inbound' | 'outbound' | null;
  confidence: number | null;
  low_confidence_flag: boolean;
  status: CvEventStatus;
  raw_payload: Record<string, unknown>;
  occurred_at: string;
  review_note: string;
  linked_movement_id: string | null;
  created_at: string;
}

export interface BatchExpiryStatusRow {
  batch_id: string;
  organization_id: string;
  expiry_date: string | null;
  status: 'ok' | 'expiring_soon' | 'expired';
  days_remaining: number;
  computed_at: string;
  source_version: string;
}

export type ProductConditionStatus =
  | 'normal'
  | 'damaged'
  | 'requires_inspection'
  | 'quarantined';

export interface ProductConditionRow {
  id: string;
  organization_id: string;
  product_id: string;
  product_name?: string;
  sku?: string;
  batch_id: string | null;
  batch_number?: string | null;
  location_id: string | null;
  location_code?: string | null;
  condition: ProductConditionStatus;
  quantity_affected: number | null;
  source: 'manual' | 'cv_event' | 'inspection';
  cv_event_id: string | null;
  notes: string;
  observed_at: string;
}

export interface IntegrationClientSummary {
  id: string;
  name: string;
  scopes: string[];
  is_active: boolean;
  last_used_at: string | null;
  created_at: string;
}

export interface IntegrationHealthSummary {
  clients: IntegrationClientSummary[];
  cv_events_pending: number;
  cv_events_total: number;
  expiry_tracked_batches: number;
  expiry_expiring_soon: number;
  expiry_expired: number;
  condition_alerts: number;
  checked_at: string;
}

export const integrationKeys = {
  all: ['integrations'] as const,
  cvEvents: (orgId: string, status: string) => ['integrations', 'cv', orgId, status] as const,
  expiry: (orgId: string) => ['integrations', 'expiry', orgId] as const,
  conditions: (orgId: string, productId?: string) =>
    ['integrations', 'conditions', orgId, productId ?? 'all'] as const,
  health: (orgId: string) => ['integrations', 'health', orgId] as const,
};

export async function fetchCvEvents(
  orgId: string,
  status?: CvEventStatus | '',
): Promise<CvEventRow[]> {
  if (isDemoSessionActive()) {
    return [];
  }
  let query = supabase
    .from('cv_events' as never)
    .select('*')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false })
    .limit(100);

  if (status) {
    query = query.eq('status', status);
  }

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as CvEventRow[];
}

export async function approveCvEvent(input: {
  cvEventId: string;
  locationId?: string | null;
  batchId?: string | null;
  quantity?: number | null;
  note?: string;
}): Promise<CvEventRow> {
  const { data, error } = await supabase.rpc('approve_cv_event' as never, {
    p_cv_event_id: input.cvEventId,
    p_location_id: input.locationId ?? null,
    p_batch_id: input.batchId ?? null,
    p_quantity: input.quantity ?? null,
    p_note: input.note ?? 'Approved CV detection',
  } as never);
  if (error) throw error;
  return data as CvEventRow;
}

export async function rejectCvEvent(cvEventId: string, reason: string): Promise<CvEventRow> {
  const { data, error } = await supabase.rpc('reject_cv_event' as never, {
    p_cv_event_id: cvEventId,
    p_reason: reason,
  } as never);
  if (error) throw error;
  return data as CvEventRow;
}

export async function fetchBatchExpiryStatuses(orgId: string): Promise<BatchExpiryStatusRow[]> {
  if (isDemoSessionActive()) {
    return DEMO_EXPIRY_STATUSES;
  }
  const { data, error } = await supabase
    .from('batch_expiry_status' as never)
    .select('*')
    .eq('organization_id', orgId);
  if (error) throw error;
  return (data ?? []) as BatchExpiryStatusRow[];
}

export async function fetchProductConditions(
  orgId: string,
  productId?: string,
): Promise<ProductConditionRow[]> {
  if (isDemoSessionActive()) {
    return productId
      ? DEMO_PRODUCT_CONDITIONS.filter((c) => c.product_id === productId)
      : [...DEMO_PRODUCT_CONDITIONS];
  }

  let query = supabase
    .from('product_conditions' as never)
    .select(
      'id, organization_id, product_id, batch_id, location_id, condition, quantity_affected, source, cv_event_id, notes, observed_at, product:products(name, sku), batch:batches(batch_number), location:locations(location_code)',
    )
    .eq('organization_id', orgId)
    .order('observed_at', { ascending: false })
    .limit(100);

  if (productId) {
    query = query.eq('product_id', productId);
  }

  const { data, error } = await query;
  if (error) throw error;
  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
    const product = row.product as { name?: string; sku?: string } | null;
    const batch = row.batch as { batch_number?: string } | null;
    const location = row.location as { location_code?: string } | null;
    return {
      id: String(row.id),
      organization_id: String(row.organization_id),
      product_id: String(row.product_id),
      product_name: product?.name,
      sku: product?.sku,
      batch_id: row.batch_id ? String(row.batch_id) : null,
      batch_number: batch?.batch_number ?? null,
      location_id: row.location_id ? String(row.location_id) : null,
      location_code: location?.location_code ?? null,
      condition: row.condition as ProductConditionStatus,
      quantity_affected:
        row.quantity_affected === null || row.quantity_affected === undefined
          ? null
          : Number(row.quantity_affected),
      source: row.source as 'manual' | 'cv_event' | 'inspection',
      cv_event_id: row.cv_event_id ? String(row.cv_event_id) : null,
      notes: String(row.notes ?? ''),
      observed_at: String(row.observed_at),
    };
  });
}

export async function recordProductCondition(input: {
  orgId: string;
  productId: string;
  condition: ProductConditionStatus;
  batchId?: string | null;
  locationId?: string | null;
  quantityAffected?: number | null;
  source?: 'manual' | 'cv_event' | 'inspection';
  notes?: string;
}): Promise<ProductConditionRow> {
  if (isDemoSessionActive()) {
    const prod = DEMO_PRODUCTS.find((p) => p.id === input.productId);
    const loc = DEMO_LOCATIONS.find((l) => l.id === input.locationId);
    const created = {
      id: `cond-${Date.now()}`,
      organization_id: DEMO_ORG_ID,
      product_id: input.productId,
      product_name: prod?.name ?? 'Product',
      sku: prod?.sku ?? '',
      batch_id: input.batchId ?? null,
      batch_number: null,
      location_id: input.locationId ?? null,
      location_code: loc?.location_code ?? null,
      condition: input.condition,
      quantity_affected: input.quantityAffected ?? null,
      source: input.source ?? 'manual',
      cv_event_id: null,
      notes: input.notes ?? '',
      observed_at: new Date().toISOString(),
    };
    DEMO_PRODUCT_CONDITIONS.unshift(created);
    return created;
  }

  const { data, error } = await supabase.rpc('record_product_condition' as never, {
    p_org_id: input.orgId,
    p_product_id: input.productId,
    p_condition: input.condition,
    p_batch_id: input.batchId ?? null,
    p_location_id: input.locationId ?? null,
    p_quantity_affected: input.quantityAffected ?? null,
    p_source: input.source ?? 'manual',
    p_notes: input.notes ?? '',
  } as never);

  if (error) throw error;
  return data as ProductConditionRow;
}

export async function fetchIntegrationHealthSummary(
  orgId: string,
): Promise<IntegrationHealthSummary> {
  if (isDemoSessionActive()) {
    return {
      ...DEMO_INTEGRATION_HEALTH,
      condition_alerts: DEMO_PRODUCT_CONDITIONS.filter((c) => c.condition !== 'normal').length,
      checked_at: new Date().toISOString(),
    };
  }

  const { data, error } = await supabase.rpc('get_integration_health_summary' as never, {
    p_org_id: orgId,
  } as never);

  if (error) throw error;
  return data as IntegrationHealthSummary;
}
