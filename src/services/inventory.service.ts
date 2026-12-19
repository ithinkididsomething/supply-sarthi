import { persistDemoDb } from '@/lib/demo/demoStore';
import {
  DEMO_BATCHES,
  DEMO_INVENTORY_OVERVIEW,
  DEMO_LOCATIONS,
  DEMO_MOVEMENTS,
  DEMO_ORG_ID,
  DEMO_PRODUCTS,
  DEMO_WAREHOUSES,
  isDemoSessionActive,
} from '@/lib/demo/hackathonData';
import { supabase } from '@/lib/supabase/client';
import type { Database, MovementType } from '@/lib/supabase/database.types';
import { sanitizePostgrestFilterTerm } from '@/lib/utils/formatters';

export type ProductRow = Database['public']['Tables']['products']['Row'];
export type BatchRow = Database['public']['Tables']['batches']['Row'];
export type StockMovementRow = Database['public']['Tables']['stock_movements']['Row'];
export type InventoryOverviewRow = Database['public']['Views']['inventory_overview']['Row'];
export type StockMovementPageRow =
  Database['public']['Functions']['stock_movements_page']['Returns'][number];

export const inventoryKeys = {
  all: ['inventory'] as const,
  products: (orgId: string, page: number, search: string) =>
    ['inventory', 'products', orgId, page, search] as const,
  productDetail: (productId: string) => ['inventory', 'product', productId] as const,
  batches: (orgId: string, productId?: string) =>
    ['inventory', 'batches', orgId, productId ?? 'all'] as const,
  overview: (orgId: string, page: number, search: string) =>
    ['inventory', 'overview', orgId, page, search] as const,
  movements: (
    orgId: string,
    page: number,
    productId: string | null,
    movementType: MovementType | null,
  ) => ['inventory', 'movements', orgId, page, productId ?? 'all', movementType ?? 'all'] as const,
};

export async function fetchProducts(
  orgId: string,
  page: number,
  pageSize: number,
  search?: string,
): Promise<{ rows: ProductRow[]; total: number }> {
  if (isDemoSessionActive()) {
    const q = search?.trim().toLowerCase() ?? '';
    const rows = q
      ? DEMO_PRODUCTS.filter(
          (p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q),
        )
      : DEMO_PRODUCTS;
    return { rows, total: rows.length };
  }
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  let query = supabase
    .from('products')
    .select('*', { count: 'exact' })
    .eq('organization_id', orgId)
    .order('name', { ascending: true })
    .range(from, to);

  const q = sanitizePostgrestFilterTerm(search ?? '');
  if (q !== '') {
    query = query.or(`name.ilike.%${q}%,sku.ilike.%${q}%`);
  }

  const { data, error, count } = await query;
  if (error) {
    throw error;
  }
  return { rows: data ?? [], total: count ?? 0 };
}

export async function fetchProductById(id: string): Promise<ProductRow | null> {
  if (isDemoSessionActive()) {
    return DEMO_PRODUCTS.find((p) => p.id === id) ?? null;
  }
  const { data, error } = await supabase.from('products').select('*').eq('id', id).maybeSingle();
  if (error) {
    throw error;
  }
  return data;
}

export async function createProduct(input: {
  organization_id: string;
  sku: string;
  name: string;
  category?: string;
  description?: string;
  unit_of_measurement?: string;
  barcode?: string | null;
  reorder_level?: number | null;
}): Promise<ProductRow> {
  if (isDemoSessionActive()) {
    const existing = DEMO_PRODUCTS.find(
      (p) => p.sku.toLowerCase() === input.sku.trim().toLowerCase(),
    );
    if (existing) {
      throw new Error(`Product with SKU "${input.sku}" already exists.`);
    }
    const now = new Date().toISOString();
    const created: ProductRow = {
      id: `prod-${Date.now()}`,
      organization_id: input.organization_id || DEMO_ORG_ID,
      sku: input.sku.trim(),
      name: input.name.trim(),
      category: input.category?.trim() || 'General',
      description: input.description?.trim() ?? '',
      unit_of_measurement: input.unit_of_measurement?.trim() || 'unit',
      barcode: input.barcode?.trim() || null,
      image_url: null,
      reorder_level: input.reorder_level ?? 0,
      is_active: true,
      created_at: now,
      updated_at: now,
    };
    DEMO_PRODUCTS.unshift(created);
    const defaultWh = DEMO_WAREHOUSES[0];
    const defaultLoc = DEMO_LOCATIONS[0];
    DEMO_INVENTORY_OVERVIEW.unshift({
      organization_id: created.organization_id,
      product_id: created.id,
      sku: created.sku,
      product_name: created.name,
      reorder_level: created.reorder_level ?? 0,
      warehouse_id: defaultWh?.id ?? 'wh-del',
      warehouse_name: defaultWh?.name ?? 'Delhi NCR Central Hub',
      location_id: defaultLoc?.id ?? 'loc-1',
      location_code: defaultLoc?.location_code ?? 'DEL-RACK-A1',
      batch_id: `batch-init-${created.id}`,
      batch_number: 'PENDING-RCV',
      expiry_date: null,
      quantity_on_hand: 0,
      quantity_reserved: 0,
      quantity_available: 0,
      quantity_incoming: 0,
    });
    persistDemoDb('products');
    return created;
  }
  const { data, error } = await supabase.from('products').insert(input).select('*').single();
  if (error) {
    throw error;
  }
  return data;
}

export async function deleteProductBySku(orgId: string, sku: string): Promise<void> {
  const normalized = sku.trim().toLowerCase();
  if (!normalized) return;
  if (isDemoSessionActive()) {
    const prod = DEMO_PRODUCTS.find((p) => p.sku.toLowerCase() === normalized);
    if (!prod) return;
    const pIdx = DEMO_PRODUCTS.findIndex((p) => p.id === prod.id);
    if (pIdx >= 0) DEMO_PRODUCTS.splice(pIdx, 1);
    for (let i = DEMO_BATCHES.length - 1; i >= 0; i -= 1) {
      if (DEMO_BATCHES[i]?.product_id === prod.id) {
        DEMO_BATCHES.splice(i, 1);
      }
    }
    for (let i = DEMO_INVENTORY_OVERVIEW.length - 1; i >= 0; i -= 1) {
      if (DEMO_INVENTORY_OVERVIEW[i]?.product_id === prod.id) {
        DEMO_INVENTORY_OVERVIEW.splice(i, 1);
      }
    }
    persistDemoDb('all');
    return;
  }
  const { error } = await supabase
    .from('products')
    .delete()
    .eq('organization_id', orgId)
    .eq('sku', sku.trim());
  if (error) throw error;
}

export async function updateProduct(
  id: string,
  input: {
    name?: string;
    category?: string;
    description?: string;
    unit_of_measurement?: string;
    barcode?: string | null;
    reorder_level?: number | null;
    is_active?: boolean;
  },
): Promise<ProductRow> {
  const { data, error } = await supabase
    .from('products')
    .update(input)
    .eq('id', id)
    .select('*')
    .single();
  if (error) {
    throw error;
  }
  return data;
}

export async function fetchBatches(orgId: string, productId?: string): Promise<BatchRow[]> {
  if (isDemoSessionActive()) {
    return productId ? DEMO_BATCHES.filter((b) => b.product_id === productId) : DEMO_BATCHES;
  }
  let query = supabase
    .from('batches')
    .select('*')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false });

  if (productId) {
    query = query.eq('product_id', productId);
  }

  const { data, error } = await query;
  if (error) {
    throw error;
  }
  return data ?? [];
}

export async function createBatch(input: {
  organization_id: string;
  product_id: string;
  batch_number: string;
  manufacturing_date?: string | null;
  expiry_date?: string | null;
}): Promise<BatchRow> {
  if (isDemoSessionActive()) {
    const existing = DEMO_BATCHES.find(
      (b) =>
        b.product_id === input.product_id &&
        b.batch_number.toLowerCase() === input.batch_number.trim().toLowerCase(),
    );
    if (existing) {
      throw new Error(`Batch "${input.batch_number}" already exists for this product.`);
    }
    const now = new Date().toISOString();
    const created: BatchRow = {
      id: `batch-${Date.now()}`,
      organization_id: input.organization_id || DEMO_ORG_ID,
      product_id: input.product_id,
      batch_number: input.batch_number.trim(),
      manufacturing_date: input.manufacturing_date ?? null,
      expiry_date: input.expiry_date ?? null,
      created_at: now,
      updated_at: now,
    };
    DEMO_BATCHES.unshift(created);
    const prod = DEMO_PRODUCTS.find((p) => p.id === input.product_id);
    const pendingOvIdx = DEMO_INVENTORY_OVERVIEW.findIndex(
      (r) => r.product_id === input.product_id && r.batch_number === 'PENDING-RCV',
    );
    if (pendingOvIdx >= 0 && DEMO_INVENTORY_OVERVIEW[pendingOvIdx]) {
      DEMO_INVENTORY_OVERVIEW[pendingOvIdx] = {
        ...DEMO_INVENTORY_OVERVIEW[pendingOvIdx],
        batch_id: created.id,
        batch_number: created.batch_number,
        expiry_date: created.expiry_date,
      };
    } else if (prod) {
      const defaultWh = DEMO_WAREHOUSES[0];
      const defaultLoc = DEMO_LOCATIONS[0];
      DEMO_INVENTORY_OVERVIEW.unshift({
        organization_id: created.organization_id,
        product_id: prod.id,
        sku: prod.sku,
        product_name: prod.name,
        reorder_level: prod.reorder_level ?? 0,
        warehouse_id: defaultWh?.id ?? 'wh-del',
        warehouse_name: defaultWh?.name ?? 'Delhi NCR Central Hub',
        location_id: defaultLoc?.id ?? 'loc-1',
        location_code: defaultLoc?.location_code ?? 'DEL-RACK-A1',
        batch_id: created.id,
        batch_number: created.batch_number,
        expiry_date: created.expiry_date,
        quantity_on_hand: 0,
        quantity_reserved: 0,
        quantity_available: 0,
        quantity_incoming: 0,
      });
    }
    persistDemoDb('batches');
    return created;
  }
  const { data, error } = await supabase.from('batches').insert(input).select('*').single();
  if (error) {
    throw error;
  }
  return data;
}

export async function fetchInventoryOverview(
  orgId: string,
  page: number,
  pageSize: number,
  search?: string,
): Promise<{ rows: InventoryOverviewRow[]; total: number }> {
  if (isDemoSessionActive()) {
    const q = search?.trim().toLowerCase() ?? '';
    const rows = q
      ? DEMO_INVENTORY_OVERVIEW.filter(
          (r) =>
            r.product_name.toLowerCase().includes(q) ||
            r.sku.toLowerCase().includes(q) ||
            r.batch_number.toLowerCase().includes(q),
        )
      : DEMO_INVENTORY_OVERVIEW;
    return { rows, total: rows.length };
  }
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  let query = supabase
    .from('inventory_overview')
    .select('*', { count: 'exact' })
    .eq('organization_id', orgId)
    .order('product_name', { ascending: true })
    .range(from, to);

  const q = sanitizePostgrestFilterTerm(search ?? '');
  if (q !== '') {
    query = query.or(`product_name.ilike.%${q}%,sku.ilike.%${q}%,batch_number.ilike.%${q}%`);
  }

  const { data, error, count } = await query;
  if (error) {
    throw error;
  }
  return { rows: data ?? [], total: count ?? 0 };
}

export async function fetchStockMovementsPage(params: {
  orgId: string;
  productId?: string | null;
  movementType?: MovementType | null;
  page: number;
  pageSize: number;
}): Promise<{ rows: StockMovementPageRow[]; total: number }> {
  if (isDemoSessionActive()) {
    const filtered = DEMO_MOVEMENTS.filter(
      (m) =>
        (!params.productId || m.product_id === params.productId) &&
        (!params.movementType || m.movement_type === params.movementType),
    );
    return { rows: filtered, total: filtered.length };
  }
  const { data, error } = await supabase.rpc('stock_movements_page', {
    p_org_id: params.orgId,
    p_product_id: params.productId ?? null,
    p_movement_type: params.movementType ?? null,
    p_limit: params.pageSize,
    p_offset: (params.page - 1) * params.pageSize,
  });

  if (error) {
    throw error;
  }
  const rows = data ?? [];
  const total = rows[0]?.total_count ?? 0;
  return { rows, total: Number(total) };
}

export async function receiveStock(input: {
  productId: string;
  batchId: string;
  locationId: string;
  quantity: number;
  operationId: string;
  reason?: string;
}): Promise<StockMovementRow> {
  if (isDemoSessionActive()) {
    const ov = DEMO_INVENTORY_OVERVIEW.find(
      (r) => r.product_id === input.productId && r.batch_id === input.batchId,
    );
    if (ov) {
      ov.quantity_on_hand += input.quantity;
      ov.quantity_available += input.quantity;
    }
    persistDemoDb('inventory');
    return {
      id: `mov-${Date.now()}`,
      organization_id: DEMO_ORG_ID,
      product_id: input.productId,
      batch_id: input.batchId,
      source_location_id: null,
      destination_location_id: input.locationId,
      reference_type: 'demo_scan',
      reference_id: null,
      reversed_movement_id: null,
      movement_type: 'receipt',
      quantity: input.quantity,
      operation_id: input.operationId,
      reason: input.reason ?? 'Demo Receive',
      performed_by: null,
      created_at: new Date().toISOString(),
    };
  }
  const { data, error } = await supabase.rpc('receive_stock', {
    p_product_id: input.productId,
    p_batch_id: input.batchId,
    p_location_id: input.locationId,
    p_quantity: input.quantity,
    p_operation_id: input.operationId,
    p_reason: input.reason ?? '',
  });

  if (error) {
    throw error;
  }
  return data;
}

export async function transferStock(input: {
  sourceLocationId: string;
  destinationLocationId: string;
  batchId: string;
  quantity: number;
  operationId: string;
  reason?: string;
}): Promise<StockMovementRow> {
  const { data, error } = await supabase.rpc('transfer_stock', {
    p_source_location_id: input.sourceLocationId,
    p_destination_location_id: input.destinationLocationId,
    p_batch_id: input.batchId,
    p_quantity: input.quantity,
    p_operation_id: input.operationId,
    p_reason: input.reason ?? '',
  });

  if (error) {
    throw error;
  }
  return data;
}

export async function adjustStock(input: {
  locationId: string;
  batchId: string;
  delta: number;
  operationId: string;
  reason: string;
}): Promise<StockMovementRow> {
  const { data, error } = await supabase.rpc('adjust_stock', {
    p_location_id: input.locationId,
    p_batch_id: input.batchId,
    p_delta: input.delta,
    p_operation_id: input.operationId,
    p_reason: input.reason,
  });

  if (error) {
    throw error;
  }
  return data;
}

export async function reverseMovement(input: {
  movementId: string;
  operationId: string;
  reason: string;
}): Promise<StockMovementRow> {
  const { data, error } = await supabase.rpc('reverse_movement', {
    p_movement_id: input.movementId,
    p_operation_id: input.operationId,
    p_reason: input.reason,
  });

  if (error) {
    throw error;
  }
  return data;
}
