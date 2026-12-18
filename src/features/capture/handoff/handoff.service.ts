import { supabase } from '@/lib/supabase/client';
import type { Gs1Fields } from '../scanner/types';

export type DeviceKind = 'phone' | 'desktop';

export interface DeviceInfo {
  device_id: string;
  label: string;
  type: DeviceKind;
  last_seen: string;
}

export type HandoffStatus = 'pending' | 'claimed' | 'completed' | 'cancelled' | 'expired';

export interface ScanHandoffDraft {
  productId?: string;
  warehouseId?: string;
  batchId?: string;
  locationId?: string;
  quantity?: string;
  direction?: 'inbound' | 'outbound';
  confirmedBatch?: string;
  notes?: string;
  newSku?: string;
  newName?: string;
  newUnit?: string;
  [key: string]: unknown;
}

export interface ScanHandoffRow {
  id: string;
  organization_id: string;
  created_by: string;
  source_device_id: string;
  target_device_ids: string[];
  barcode: string;
  format: string;
  gs1: Gs1Fields | null;
  matched_product_ids: string[];
  draft: ScanHandoffDraft;
  draft_version: number;
  status: HandoffStatus;
  claimed_by_device: string | null;
  completed_by_device: string | null;
  resulting_scan_id: string | null;
  expires_at: string;
  created_at: string;
  updated_at: string;
}

export function isHandoffExpired(handoff: Pick<ScanHandoffRow, 'status' | 'expires_at'>): boolean {
  if (handoff.status === 'expired') {
    return true;
  }
  const expiresMs = Date.parse(handoff.expires_at);
  return Number.isFinite(expiresMs) && expiresMs <= Date.now();
}

export function isAlreadyCompletedError(err: unknown): boolean {
  const message =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'message' in err
        ? String((err as { message: unknown }).message)
        : '';
  return message.includes('already_completed');
}

export function isVersionConflictError(err: unknown): boolean {
  const errObj = err as { code?: string; message?: string } | null;
  return (
    errObj?.code === '40001' || Boolean(errObj?.message && errObj.message.includes('version_conflict'))
  );
}

export function formatDeviceLabelFromRow(
  deviceId: string | null,
  knownDevices: readonly DeviceInfo[],
  fallbackLabel: string,
): string {
  if (!deviceId) {
    return fallbackLabel;
  }
  const match = knownDevices.find((d) => d.device_id === deviceId);
  if (match) {
    return match.label;
  }
  return fallbackLabel;
}

export async function createScanHandoff(input: {
  orgId: string;
  barcode: string;
  format: string;
  gs1: Gs1Fields | null;
  sourceDeviceId: string;
  targetDeviceIds: string[];
  matchedProductIds: string[];
}): Promise<ScanHandoffRow> {
  const { data, error } = await supabase.rpc('create_scan_handoff' as never, {
    p_org_id: input.orgId,
    p_barcode: input.barcode,
    p_format: input.format,
    p_gs1: input.gs1,
    p_source_device: input.sourceDeviceId,
    p_target_devices: input.targetDeviceIds,
    p_matched_product_ids: input.matchedProductIds,
  } as never);
  if (error) {
    throw error;
  }
  return data as ScanHandoffRow;
}

export async function fetchScanHandoff(handoffId: string): Promise<ScanHandoffRow | null> {
  const { data, error } = await supabase
    .from('scan_handoffs' as never)
    .select('*')
    .eq('id', handoffId)
    .maybeSingle();
  if (error) {
    throw error;
  }
  return (data as ScanHandoffRow | null) ?? null;
}

export async function updateScanHandoffDraft(input: {
  handoffId: string;
  draft: ScanHandoffDraft;
  expectedVersion: number;
}): Promise<ScanHandoffRow> {
  const { data, error } = await supabase.rpc('update_scan_handoff_draft' as never, {
    p_handoff_id: input.handoffId,
    p_draft: input.draft,
    p_expected_version: input.expectedVersion,
  } as never);
  if (error) {
    throw error;
  }
  return data as ScanHandoffRow;
}

export async function claimScanHandoff(
  handoffId: string,
  deviceId: string,
): Promise<ScanHandoffRow> {
  const { data, error } = await supabase.rpc('claim_scan_handoff' as never, {
    p_handoff_id: handoffId,
    p_device_id: deviceId,
  } as never);
  if (error) {
    throw error;
  }
  return data as ScanHandoffRow;
}

export async function completeScanHandoff(
  handoffId: string,
  deviceId: string,
  resultingScanId?: string | null,
): Promise<ScanHandoffRow> {
  const { data, error } = await supabase.rpc('complete_scan_handoff' as never, {
    p_handoff_id: handoffId,
    p_device_id: deviceId,
    p_resulting_scan_id: resultingScanId ?? null,
  } as never);
  if (error) {
    throw error;
  }
  return data as ScanHandoffRow;
}

export async function cancelScanHandoff(handoffId: string): Promise<ScanHandoffRow> {
  const { data, error } = await supabase.rpc('cancel_scan_handoff' as never, {
    p_handoff_id: handoffId,
  } as never);
  if (error) {
    throw error;
  }
  return data as ScanHandoffRow;
}
