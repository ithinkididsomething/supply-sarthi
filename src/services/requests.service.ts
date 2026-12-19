import { persistDemoDb } from '@/lib/demo/demoStore';
import { DEMO_ORG_ID, isDemoSessionActive } from '@/lib/demo/hackathonData';
import { supabase } from '@/lib/supabase/client';

export type RequestCategory = 'dispatch' | 'receiving' | 'shortage';
export type RequestPriority = 'low' | 'normal' | 'high' | 'urgent';
export type RequestStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'needs_clarification'
  | 'approved'
  | 'rejected'
  | 'in_progress'
  | 'partially_received'
  | 'resolved'
  | 'closed';

export interface RequestComment {
  id: string;
  author_name: string;
  body: string;
  created_at: string;
}

export interface RequestActivityItem {
  id: string;
  actor_name: string;
  action: string;
  created_at: string;
}

export interface OperationalRequest {
  id: string;
  organization_id: string;
  token_code: string;
  category: RequestCategory;
  status: RequestStatus;
  priority: RequestPriority;
  title: string;
  reference_number: string | null;
  requesting_department: string;
  requested_by_name: string;
  destination_or_supplier: string;
  sku: string;
  product_name: string;
  requested_qty: number;
  actual_qty: number | null;
  damaged_qty: number;
  carrier_name: string | null;
  vehicle_registration: string | null;
  tracking_reference: string | null;
  reason: string;
  required_date: string | null;
  created_at: string;
  comments: RequestComment[];
  activity: RequestActivityItem[];
}

const DEMO_NOW = new Date().toISOString();

export const DEMO_REQUESTS: OperationalRequest[] = [
  {
    id: 'req-demo-1',
    organization_id: DEMO_ORG_ID,
    token_code: 'REQ-DSP-2001',
    category: 'dispatch',
    status: 'submitted',
    priority: 'high',
    title: 'Dispatch 40 Wooden Building Blocks Sets to Jaipur Retail Hub',
    reference_number: 'ORD-JAI-884',
    requesting_department: 'Retail Distribution',
    requested_by_name: 'Lakshmi Logistics',
    destination_or_supplier: 'Jaipur Retail Hub, RJ',
    sku: 'SKU-TOYS-01',
    product_name: 'Wooden Building Blocks Set',
    requested_qty: 40,
    actual_qty: null,
    damaged_qty: 0,
    carrier_name: 'Bharat Freight Express',
    vehicle_registration: 'DL-01-FR-4821',
    tracking_reference: 'TRK-88241',
    reason: 'Regional store restock before weekend rush',
    required_date: '2026-12-22',
    created_at: DEMO_NOW,
    comments: [
      {
        id: 'cmt-1',
        author_name: 'Lakshmi Logistics',
        body: 'Vehicle DL-01-FR-4821 ready for loading once Manager approves.',
        created_at: DEMO_NOW,
      },
    ],
    activity: [
      { id: 'act-1', actor_name: 'Lakshmi Logistics', action: 'token.submitted', created_at: DEMO_NOW },
    ],
  },
  {
    id: 'req-demo-2',
    organization_id: DEMO_ORG_ID,
    token_code: 'REQ-RCV-2002',
    category: 'receiving',
    status: 'partially_received',
    priority: 'normal',
    title: 'Inbound Pallet: All-Terrain Radial Tyres (PO-4410)',
    reference_number: 'PO-4410',
    requesting_department: 'Warehouse Receiving',
    requested_by_name: 'Ishaan Inventory',
    destination_or_supplier: 'Apollo Tyre Works, Pune',
    sku: 'SKU-TYRE-02',
    product_name: 'All-Terrain Radial Tyre 17in',
    requested_qty: 100,
    actual_qty: 80,
    damaged_qty: 2,
    carrier_name: 'WestCoast Cargo',
    vehicle_registration: 'MH-12-LG-7734',
    tracking_reference: 'WC-90123',
    reason: 'Quarterly tyre stock replenishment (20 units backordered)',
    required_date: '2026-12-19',
    created_at: DEMO_NOW,
    comments: [
      {
        id: 'cmt-2',
        author_name: 'Ishaan Inventory',
        body: '80 of 100 received at Dock B2; 2 show sidewall scuffing. Variance preserved.',
        created_at: DEMO_NOW,
      },
    ],
    activity: [
      { id: 'act-2', actor_name: 'Ishaan Inventory', action: 'token.submitted', created_at: DEMO_NOW },
      { id: 'act-3', actor_name: 'Ishaan Inventory', action: 'receipt.partial_recorded', created_at: DEMO_NOW },
    ],
  },
  {
    id: 'req-demo-3',
    organization_id: DEMO_ORG_ID,
    token_code: 'REQ-SHRT-2003',
    category: 'shortage',
    status: 'under_review',
    priority: 'urgent',
    title: 'Low Stock Alert: Steel Frame Study Table (45 / 80 units)',
    reference_number: null,
    requesting_department: 'Inventory Operations',
    requested_by_name: 'Ishaan Inventory',
    destination_or_supplier: 'Bengaluru Distribution Hub',
    sku: 'SKU-TABL-03',
    product_name: 'Steel Frame Study Table',
    requested_qty: 60,
    actual_qty: null,
    damaged_qty: 0,
    carrier_name: null,
    vehicle_registration: null,
    tracking_reference: null,
    reason: 'Available stock dropped below minimum reorder level of 80 units',
    required_date: '2026-12-26',
    created_at: DEMO_NOW,
    comments: [],
    activity: [
      { id: 'act-4', actor_name: 'Ishaan Inventory', action: 'shortage.raised', created_at: DEMO_NOW },
    ],
  },
];

let tokenSeq = 2004;

export const requestKeys = {
  all: ['requests'] as const,
  list: (orgId: string, category: string) => ['requests', 'list', orgId, category] as const,
};

export async function fetchOperationalRequests(
  orgId: string,
  category?: RequestCategory | 'all',
): Promise<OperationalRequest[]> {
  if (isDemoSessionActive()) {
    const rows =
      category && category !== 'all'
        ? DEMO_REQUESTS.filter((r) => r.category === category)
        : DEMO_REQUESTS;
    return rows.map((r) => ({ ...r }));
  }
  let query = supabase
    .from('operational_requests' as never)
    .select('*')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false })
    .limit(100);
  if (category && category !== 'all') {
    query = query.eq('category', category);
  }
  const { data, error } = await query;
  if (error) {
    throw error;
  }
  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    organization_id: String(row.organization_id),
    token_code: String(row.token_code),
    category: row.category as RequestCategory,
    status: row.status as RequestStatus,
    priority: row.priority as RequestPriority,
    title: String(row.title),
    reference_number: row.reference_number ? String(row.reference_number) : null,
    requesting_department: String(row.requesting_department ?? ''),
    requested_by_name: 'Staff',
    destination_or_supplier: String(row.destination_or_supplier ?? ''),
    sku: String(row.reference_number ?? ''),
    product_name: String(row.title),
    requested_qty: 0,
    actual_qty: null,
    damaged_qty: 0,
    carrier_name: row.carrier_name ? String(row.carrier_name) : null,
    vehicle_registration: row.vehicle_registration ? String(row.vehicle_registration) : null,
    tracking_reference: row.tracking_reference ? String(row.tracking_reference) : null,
    reason: String(row.reason ?? ''),
    required_date: row.required_date ? String(row.required_date) : null,
    created_at: String(row.created_at),
    comments: [],
    activity: [],
  }));
}

export async function createOperationalRequest(input: {
  orgId: string;
  category: RequestCategory;
  priority: RequestPriority;
  title: string;
  destinationOrSupplier: string;
  sku: string;
  productName: string;
  requestedQty: number;
  reason: string;
  referenceNumber?: string;
  requiredDate?: string;
  carrierName?: string;
  vehicleRegistration?: string;
  actorName: string;
}): Promise<OperationalRequest> {
  // Duplicate guard for open shortage tokens on the same SKU
  if (input.category === 'shortage' && isDemoSessionActive()) {
    const existing = DEMO_REQUESTS.find(
      (r) =>
        r.category === 'shortage' &&
        r.sku.toLowerCase() === input.sku.trim().toLowerCase() &&
        !['resolved', 'closed', 'rejected'].includes(r.status),
    );
    if (existing) {
      throw new Error(`Open shortage token ${existing.token_code} already exists for ${input.sku}.`);
    }
  }

  const prefix =
    input.category === 'dispatch' ? 'DSP' : input.category === 'receiving' ? 'RCV' : 'SHRT';
  const tokenCode = `REQ-${prefix}-${tokenSeq++}`;
  const nowIso = new Date().toISOString();

  if (isDemoSessionActive()) {
    const created: OperationalRequest = {
      id: `req-${Date.now()}`,
      organization_id: input.orgId,
      token_code: tokenCode,
      category: input.category,
      status: 'submitted',
      priority: input.priority,
      title: input.title.trim(),
      reference_number: input.referenceNumber?.trim() || null,
      requesting_department:
        input.category === 'dispatch' ? 'Logistics Operations' : 'Inventory Operations',
      requested_by_name: input.actorName,
      destination_or_supplier: input.destinationOrSupplier.trim(),
      sku: input.sku.trim(),
      product_name: input.productName.trim(),
      requested_qty: input.requestedQty,
      actual_qty: null,
      damaged_qty: 0,
      carrier_name: input.carrierName?.trim() || null,
      vehicle_registration: input.vehicleRegistration?.trim() || null,
      tracking_reference: null,
      reason: input.reason.trim(),
      required_date: input.requiredDate || null,
      created_at: nowIso,
      comments: [],
      activity: [{ id: `act-${Date.now()}`, actor_name: input.actorName, action: 'token.submitted', created_at: nowIso }],
    };
    DEMO_REQUESTS.unshift(created);
    persistDemoDb('requests');
    return created;
  }

  const { data, error } = await supabase
    .from('operational_requests' as never)
    .insert({
      organization_id: input.orgId,
      token_code: tokenCode,
      category: input.category,
      status: 'submitted',
      priority: input.priority,
      title: input.title.trim(),
      reference_number: input.referenceNumber?.trim() || null,
      destination_or_supplier: input.destinationOrSupplier.trim(),
      reason: input.reason.trim(),
      required_date: input.requiredDate || null,
      carrier_name: input.carrierName?.trim() || null,
      vehicle_registration: input.vehicleRegistration?.trim() || null,
    } as never)
    .select('*')
    .single();
  if (error) throw error;
  return data as unknown as OperationalRequest;
}

export async function updateRequestStatus(input: {
  id: string;
  status: RequestStatus;
  actorName: string;
  comment?: string;
  actualQty?: number | null;
  damagedQty?: number;
}): Promise<void> {
  const nowIso = new Date().toISOString();
  if (isDemoSessionActive()) {
    const idx = DEMO_REQUESTS.findIndex((r) => r.id === input.id);
    if (idx < 0) {
      throw new Error(`Token ${input.id} not found.`);
    }
    const existing = DEMO_REQUESTS[idx]!;
    const nextActivity = Array.isArray(existing.activity) ? [...existing.activity] : [];
    const nextComments = Array.isArray(existing.comments) ? [...existing.comments] : [];
    nextActivity.unshift({
      id: `act-${Date.now()}`,
      actor_name: input.actorName,
      action: `status.${input.status}`,
      created_at: nowIso,
    });
    if (input.comment?.trim()) {
      nextComments.push({
        id: `cmt-${Date.now()}`,
        author_name: input.actorName,
        body: input.comment.trim(),
        created_at: nowIso,
      });
    }
    DEMO_REQUESTS[idx] = {
      ...existing,
      status: input.status,
      actual_qty: input.actualQty !== undefined ? input.actualQty : existing.actual_qty,
      damaged_qty: input.damagedQty !== undefined ? input.damagedQty : existing.damaged_qty,
      activity: nextActivity,
      comments: nextComments,
    };
    persistDemoDb('requests');
    return;
  }

  const { error } = await supabase
    .from('operational_requests' as never)
    .update({ status: input.status, updated_at: nowIso } as never)
    .eq('id', input.id);
  if (error) throw error;
}
