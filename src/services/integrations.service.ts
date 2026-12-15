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

export const integrationKeys = {
  all: ['integrations'] as const,
  cvEvents: (orgId: string, status: string) => ['integrations', 'cv', orgId, status] as const,
  expiry: (orgId: string) => ['integrations', 'expiry', orgId] as const,
};

export async function fetchCvEvents(
  orgId: string,
  status?: CvEventStatus | '',
): Promise<CvEventRow[]> {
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
  const { data, error } = await supabase
    .from('batch_expiry_status' as never)
    .select('*')
    .eq('organization_id', orgId);
  if (error) throw error;
  return (data ?? []) as BatchExpiryStatusRow[];
}
