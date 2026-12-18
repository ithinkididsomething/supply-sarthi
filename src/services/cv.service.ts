export type CvScanType = 'barcode' | 'packaging' | 'scale';

export interface CvHealthResponse {
  status: 'ok';
  service: string;
  version: string;
  environment: string;
  confidence_threshold: number;
  expiring_soon_days: number;
  auto_approve: false;
  vlm_fallback_enabled: boolean;
  supported_scan_types: CvScanType[];
}

export interface SymbolBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Gs1Fields {
  gtin: string | null;
  batch_number: string | null;
  mfg_date: string | null;
  expiry_date: string | null;
  serial: string | null;
  raw_ais: Record<string, string>;
  confidence: number;
}

export type BarcodeFailureReason =
  'too_small' | 'too_blurry' | 'too_dark' | 'time_budget_exceeded' | 'no_barcode_found';

export interface BarcodeCandidate {
  value: string;
  text: string;
  format: string;
  confidence: number;
  preprocessing_pass: string;
  stage: string;
  position?: SymbolBox | null;
  content_type?: string | null;
  symbology_identifier?: string | null;
  check_digit_valid?: boolean | null;
  lookup_variants?: string[];
  gs1?: Gs1Fields | null;
}

export interface CvProductMatch {
  id: string;
  organization_id: string;
  sku: string;
  name: string;
  category: string;
  unit_of_measurement: string;
  barcode: string | null;
  is_active: boolean;
}

export interface WebProductSuggestion {
  source: 'openfoodfacts';
  suggestion_only: true;
  barcode: string;
  name: string | null;
  brand: string | null;
  quantity_label: string | null;
  categories: string | null;
  confidence: number;
}

export interface ParsedWeight {
  raw: string;
  value: number;
  unit: 'g' | 'kg' | 'ml' | 'l' | 'pcs';
  normalized_value: number;
  normalized_unit: 'kg' | 'l' | 'pcs';
  warning: 'pack_size_only_not_stock_quantity';
}

export interface PackagingFields {
  product_name: string | null;
  net_weight: ParsedWeight | null;
  mfg_date: string | null;
  expiry_date: string | null;
  batch_number: string | null;
  expiry_derived_from_best_before: boolean;
  field_confidences: Record<string, number>;
}

export interface CrossCheckResult {
  barcode_value: string | null;
  reference_name: string | null;
  ocr_name: string | null;
  name_similarity: number | null;
  mismatch_warning: boolean;
  message: string;
}

export interface ScaleConsensus {
  weight_kg: number | null;
  raw_text: string | null;
  unit: 'kg' | 'g';
  total_frames: number;
  valid_frames: number;
  agreed_frames: number;
  agreement_ratio: number;
  confidence: number;
}

export interface ConfidenceGateResult {
  threshold: number;
  overall_confidence: number;
  low_confidence_flag: boolean;
  flagged_fields: string[];
  reasons: string[];
}

export interface AnalyzeResponse {
  scan_id: string;
  scan_type: CvScanType;
  storage_path: string;
  barcodes: BarcodeCandidate[];
  symbols?: BarcodeCandidate[];
  selected_barcode: string | null;
  failure_reason?: BarcodeFailureReason | null;
  decode_ms?: number | null;
  gs1_suggestions?: Gs1Fields | null;
  product_matches: CvProductMatch[];
  web_suggestion: WebProductSuggestion | null;
  packaging: PackagingFields | null;
  cross_check: CrossCheckResult | null;
  scale: ScaleConsensus | null;
  field_confidences: Record<string, number>;
  confidence_gate: ConfidenceGateResult;
  low_confidence_flag: boolean;
  needs_human_confirmation: true;
  auto_approve: false;
  confidence_threshold: number;
}

export interface ConfirmScanInput {
  organization_id: string;
  product_id: string;
  warehouse_id: string;
  quantity: number;
  direction: 'inbound' | 'outbound';
  batch_id?: string | null;
  location_id?: string | null;
  confirmed_barcode?: string | null;
  confirmed_fields?: Record<string, unknown>;
  notes?: string;
}

export interface ConfirmScanResponse {
  scan_id: string;
  cv_event: {
    deduplicated: boolean;
    id: string | null;
    status: string;
    low_confidence_flag: boolean | null;
    auto_approve: boolean;
  };
  user_corrections: Record<string, { suggested: unknown; confirmed: unknown }>;
  auto_approve: false;
}

export interface CvScanSummaryRow {
  id: string;
  scan_type: string;
  storage_path: string | null;
  low_confidence_flag: boolean;
  user_corrections: Record<string, unknown>;
  linked_cv_event_id: string | null;
  created_at: string;
}

export interface CorrectionMetrics {
  total_scans: number;
  flagged_count: number;
  flagged_rate: number;
  corrected_scan_count: number;
  correction_rate: number;
  corrections_by_field: Record<string, number>;
  scans_by_type: Record<string, number>;
}

export interface RecomputeExpiryResponse {
  total_batches: number;
  updated_count: number;
  skipped_no_expiry: number;
  counts: Record<string, number>;
  expiring_soon_days: number;
}

export class CvApiError extends Error {
  readonly kind: string;

  constructor(kind: string, message: string) {
    super(message);
    this.kind = kind;
  }
}

export function getCvServiceBaseUrl(): string {
  const configured = import.meta.env.VITE_CV_SERVICE_URL as string | undefined;
  return (configured && configured.trim() ? configured.trim() : '/cv-api').replace(/\/+$/, '');
}

async function parseError(response: Response): Promise<CvApiError> {
  try {
    const json = (await response.json()) as { error?: { kind?: string; message?: string } };
    if (json.error?.message) {
      return new CvApiError(json.error.kind ?? 'external', json.error.message);
    }
  } catch {
    // Fall through to generic safe error
  }
  if (response.status === 401) {
    return new CvApiError('auth', 'Authentication failed.');
  }
  if (response.status === 403) {
    return new CvApiError('permission', 'Permission denied.');
  }
  return new CvApiError('external', 'CV service request failed.');
}

export const cvQueryKeys = {
  health: ['cv', 'health'] as const,
  scans: (orgId: string) => ['cv', 'scans', orgId] as const,
  metrics: (orgId: string) => ['cv', 'metrics', orgId] as const,
};

export async function fetchCvHealth(): Promise<CvHealthResponse> {
  const response = await fetch(`${getCvServiceBaseUrl()}/health`);
  if (!response.ok) {
    throw await parseError(response);
  }
  return (await response.json()) as CvHealthResponse;
}

export async function analyzeCvImages(input: {
  accessToken: string;
  organizationId: string;
  scanType: CvScanType;
  files: File[];
  barcodeHint?: string;
  unitHint?: 'kg' | 'g';
}): Promise<AnalyzeResponse> {
  const form = new FormData();
  form.append('organization_id', input.organizationId);
  form.append('scan_type', input.scanType);
  if (input.barcodeHint?.trim()) {
    form.append('barcode_hint', input.barcodeHint.trim());
  }
  if (input.scanType === 'scale') {
    form.append('unit_hint', input.unitHint ?? 'kg');
    for (const file of input.files) {
      form.append('files', file);
    }
  } else if (input.files[0]) {
    form.append('file', input.files[0]);
  }

  const response = await fetch(`${getCvServiceBaseUrl()}/v1/analyze`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${input.accessToken}` },
    body: form,
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  return (await response.json()) as AnalyzeResponse;
}

export async function confirmCvScan(
  accessToken: string,
  scanId: string,
  body: ConfirmScanInput,
): Promise<ConfirmScanResponse> {
  const response = await fetch(`${getCvServiceBaseUrl()}/v1/scans/${scanId}/confirm`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  return (await response.json()) as ConfirmScanResponse;
}

export async function fetchCvScans(
  accessToken: string,
  organizationId: string,
  limit = 20,
): Promise<CvScanSummaryRow[]> {
  const params = new URLSearchParams({
    organization_id: organizationId,
    limit: String(limit),
  });
  const response = await fetch(`${getCvServiceBaseUrl()}/v1/scans?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  return (await response.json()) as CvScanSummaryRow[];
}

export async function fetchCorrectionMetrics(
  accessToken: string,
  organizationId: string,
): Promise<CorrectionMetrics> {
  const params = new URLSearchParams({ organization_id: organizationId });
  const response = await fetch(
    `${getCvServiceBaseUrl()}/v1/metrics/corrections?${params.toString()}`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!response.ok) {
    throw await parseError(response);
  }
  return (await response.json()) as CorrectionMetrics;
}

export async function recomputeExpiryStatuses(
  accessToken: string,
  organizationId: string,
): Promise<RecomputeExpiryResponse> {
  const response = await fetch(`${getCvServiceBaseUrl()}/v1/expiry/recompute`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ organization_id: organizationId }),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  return (await response.json()) as RecomputeExpiryResponse;
}
