import { supabase } from '@/lib/supabase/client';
import type { ProductRow } from '@/services/inventory.service';
import type { Gs1Fields, ScannerEngineId } from './types';

export interface CvScanMetadataRow {
  id: string;
  organization_id: string;
  scan_type: string;
  storage_path: string | null;
  low_confidence_flag: boolean;
  raw_fields: Record<string, unknown>;
  user_corrections: Record<string, unknown>;
  linked_cv_event_id: string | null;
  created_at: string;
}

export interface SubmitScanEventInput {
  scanId?: string;
  eventId?: string;
  organizationId: string;
  profileId: string | null;
  productId: string;
  warehouseId: string;
  batchId?: string | null;
  locationId?: string | null;
  quantity: number;
  direction: 'inbound' | 'outbound';
  suggestedBarcode: string | null;
  confirmedBarcode: string;
  format: string;
  engine: ScannerEngineId | 'manual';
  decodeMs: number | null;
  stage: string | null;
  checkDigitValid: boolean | null;
  gs1: Gs1Fields | null;
  notes: string;
}

export interface SubmitScanEventResult {
  scanId: string;
  eventId: string | null;
  status: string;
  autoApprove: false;
  corrections: Record<string, { suggested: string | null; confirmed: string }>;
}

/**
 * Lookup products in caller's org using Supabase RLS across all normalized barcode variants.
 * Handles 0, 1, or many matches (`products.barcode` is non-unique).
 */
export async function lookupProductsByBarcodeVariants(
  orgId: string,
  variants: readonly string[],
): Promise<ProductRow[]> {
  const unique = Array.from(new Set(variants.map((v) => v.trim()).filter(Boolean)));
  if (!orgId || unique.length === 0) {
    return [];
  }
  const { data, error } = await supabase
    .from('products')
    .select('*')
    .eq('organization_id', orgId)
    .in('barcode', unique)
    .order('name', { ascending: true });
  if (error) {
    throw error;
  }
  return data ?? [];
}

/**
 * Save a zero-image `cv_scans` metadata row (`storage_path: null`, Decision CV-D33)
 * and forward contract 1.0 `pending_review` event to `ingest-cv-event` under caller JWT.
 */
export async function submitOnDeviceScanEvent(
  input: SubmitScanEventInput,
): Promise<SubmitScanEventResult> {
  const cleanSuggested = input.suggestedBarcode?.trim() || null;
  const cleanConfirmed = input.confirmedBarcode.trim();
  const corrections: Record<string, { suggested: string | null; confirmed: string }> = {};
  if (cleanSuggested !== cleanConfirmed) {
    corrections.barcode = { suggested: cleanSuggested, confirmed: cleanConfirmed };
  }

  const confidence = input.engine === 'manual' ? 1.0 : input.checkDigitValid === false ? 0.6 : 0.92;
  const lowConfidence = input.checkDigitValid === false || Boolean(corrections.barcode);
  const scanId = input.scanId ?? crypto.randomUUID();
  const eventId = input.eventId ?? crypto.randomUUID();

  const rawFields: Record<string, unknown> = {
    decoded_text: cleanSuggested,
    confirmed_barcode: cleanConfirmed,
    format: input.format,
    engine: input.engine,
    decode_ms: input.decodeMs,
    stage: input.stage,
    check_digit_valid: input.checkDigitValid,
    gs1: input.gs1,
    notes: input.notes.trim(),
  };

  // Decision CV-D33: images are NEVER uploaded or stored by default (`storage_path: null`).
  // When using a deterministic handoff scanId, ignore duplicate primary key (23505) on retries.
  const { error: insertErr } = await supabase.from('cv_scans' as never).insert({
    id: scanId,
    organization_id: input.organizationId,
    uploaded_by: input.profileId,
    scan_type: 'barcode',
    storage_path: null,
    raw_fields: rawFields,
    field_confidences: { barcode: confidence },
    user_corrections: corrections,
    low_confidence_flag: lowConfidence,
  } as never);
  if (insertErr && (insertErr as { code?: string }).code !== '23505') {
    throw insertErr;
  }

  const payload = {
    contract_version: '1.0',
    organization_id: input.organizationId,
    event_id: eventId,
    event_type: 'barcode_scan',
    product_id: input.productId,
    batch_id: input.batchId ?? null,
    quantity: input.quantity,
    direction: input.direction,
    warehouse_id: input.warehouseId,
    location_id: input.locationId ?? null,
    occurred_at: new Date().toISOString(),
    confidence,
    cv_metadata: {
      scan_id: scanId,
      scan_type: 'barcode',
      storage_path: null,
      barcode: cleanConfirmed,
      format: input.format,
      engine: input.engine,
      decode_ms: input.decodeMs,
      has_corrections: Object.keys(corrections).length > 0,
      notes: input.notes.trim(),
    },
  };

  const { data: fnData, error: fnErr } = await supabase.functions.invoke('ingest-cv-event', {
    body: payload,
  });
  if (fnErr) {
    throw fnErr;
  }
  const resp = (fnData ?? {}) as { id?: string | null; status?: string };
  const linkedEventId = resp.id ?? null;

  if (linkedEventId) {
    await supabase
      .from('cv_scans' as never)
      .update({ linked_cv_event_id: linkedEventId } as never)
      .eq('id', scanId);
  }

  return {
    scanId,
    eventId: linkedEventId,
    status: resp.status ?? 'pending_review',
    autoApprove: false,
    corrections,
  };
}

export async function fetchRecentCvScans(orgId: string, limit = 10): Promise<CvScanMetadataRow[]> {
  if (!orgId) {
    return [];
  }
  const { data, error } = await supabase
    .from('cv_scans' as never)
    .select(
      'id, organization_id, scan_type, storage_path, low_confidence_flag, raw_fields, user_corrections, linked_cv_event_id, created_at',
    )
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) {
    throw error;
  }
  return (data ?? []) as CvScanMetadataRow[];
}
