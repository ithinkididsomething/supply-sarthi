export const SUPPLY_SARTHI_QR_FORMAT = 'supply-sarthi-product' as const;
export const SUPPLY_SARTHI_QR_VERSION = 1 as const;

export interface QrStorageSpec {
  min_temperature?: number;
  max_temperature?: number;
  min_humidity?: number;
  max_humidity?: number;
  handling_instructions?: string;
}

export interface QrShelfLifeSpec {
  value: number;
  unit: 'days' | 'weeks' | 'months' | 'years';
}

export interface QrProductSpec {
  name: string;
  sku: string;
  barcode?: string;
  brand?: string;
  category?: string;
  description?: string;
  unit?: string;
  reorder_level?: number;
  storage?: QrStorageSpec;
  shelf_life?: QrShelfLifeSpec;
}

export interface QrBatchSpec {
  batch_number: string;
  manufacturing_date?: string;
  expiry_date?: string;
}

export interface SupplySarthiProductQrPayload {
  format: typeof SUPPLY_SARTHI_QR_FORMAT;
  version: typeof SUPPLY_SARTHI_QR_VERSION;
  product: QrProductSpec;
  batch?: QrBatchSpec;
}

export type QrParseResult =
  | { ok: true; payload: SupplySarthiProductQrPayload }
  | { ok: false; errorCode: 'not_json' | 'wrong_format' | 'unsupported_version' | 'invalid_fields' | 'forbidden_fields'; message: string };

const FORBIDDEN_KEY_PATTERN = /(password|secret|token|api[_-]?key|credential|authorization)/i;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const VALID_SHELF_UNITS = new Set(['days', 'weeks', 'months', 'years']);

function containsForbiddenKey(obj: unknown): boolean {
  if (!obj || typeof obj !== 'object') return false;
  if (Array.isArray(obj)) {
    return obj.some(containsForbiddenKey);
  }
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (FORBIDDEN_KEY_PATTERN.test(k)) return true;
    if (containsForbiddenKey(v)) return true;
  }
  return false;
}

function isValidIsoDate(val: unknown): val is string {
  if (typeof val !== 'string' || !ISO_DATE_PATTERN.test(val)) return false;
  const parsed = Date.parse(`${val}T00:00:00Z`);
  return !Number.isNaN(parsed);
}

/**
 * Parses and strictly validates a self-contained SUPPLY SARTHI JSON QR payload.
 * Never trusts unvalidated payloads and rejects any credential/secret keys.
 */
export function parseSupplySarthiQr(raw: string): QrParseResult {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) {
    return {
      ok: false,
      errorCode: 'not_json',
      message: 'QR payload is not a Supply Sarthi JSON object.',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return {
      ok: false,
      errorCode: 'not_json',
      message: 'QR payload contains malformed JSON.',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      errorCode: 'wrong_format',
      message: 'QR payload must be a JSON object.',
    };
  }

  if (containsForbiddenKey(parsed)) {
    return {
      ok: false,
      errorCode: 'forbidden_fields',
      message: 'QR payload contains disallowed credential or secret fields.',
    };
  }

  const root = parsed as Record<string, unknown>;
  if (root.format !== SUPPLY_SARTHI_QR_FORMAT) {
    return {
      ok: false,
      errorCode: 'wrong_format',
      message: `Unsupported QR format. Expected "${SUPPLY_SARTHI_QR_FORMAT}".`,
    };
  }

  if (root.version !== SUPPLY_SARTHI_QR_VERSION) {
    return {
      ok: false,
      errorCode: 'unsupported_version',
      message: `Unsupported QR schema version "${String(root.version)}". Expected version 1.`,
    };
  }

  const productRaw = root.product as Record<string, unknown> | undefined;
  if (!productRaw || typeof productRaw !== 'object') {
    return {
      ok: false,
      errorCode: 'invalid_fields',
      message: 'Missing required "product" object.',
    };
  }

  const name = typeof productRaw.name === 'string' ? productRaw.name.trim() : '';
  const sku = typeof productRaw.sku === 'string' ? productRaw.sku.trim() : '';
  if (!name || !sku) {
    return {
      ok: false,
      errorCode: 'invalid_fields',
      message: 'Product "name" and "sku" are required.',
    };
  }

  const product: QrProductSpec = { name, sku };
  if (typeof productRaw.barcode === 'string' && productRaw.barcode.trim()) {
    product.barcode = productRaw.barcode.trim();
  }
  if (typeof productRaw.brand === 'string' && productRaw.brand.trim()) {
    product.brand = productRaw.brand.trim();
  }
  if (typeof productRaw.category === 'string' && productRaw.category.trim()) {
    product.category = productRaw.category.trim();
  }
  if (typeof productRaw.description === 'string' && productRaw.description.trim()) {
    product.description = productRaw.description.trim();
  }
  if (typeof productRaw.unit === 'string' && productRaw.unit.trim()) {
    product.unit = productRaw.unit.trim();
  }
  if (typeof productRaw.reorder_level === 'number' && Number.isFinite(productRaw.reorder_level) && productRaw.reorder_level >= 0) {
    product.reorder_level = productRaw.reorder_level;
  }

  if (productRaw.storage && typeof productRaw.storage === 'object') {
    const s = productRaw.storage as Record<string, unknown>;
    const storage: QrStorageSpec = {};
    for (const key of ['min_temperature', 'max_temperature', 'min_humidity', 'max_humidity'] as const) {
      if (s[key] !== undefined && s[key] !== null) {
        if (typeof s[key] !== 'number' || !Number.isFinite(s[key])) {
          return {
            ok: false,
            errorCode: 'invalid_fields',
            message: `Invalid numeric value for storage.${key}.`,
          };
        }
        storage[key] = s[key];
      }
    }
    if (typeof s.handling_instructions === 'string' && s.handling_instructions.trim()) {
      storage.handling_instructions = s.handling_instructions.trim();
    }
    if (Object.keys(storage).length > 0) {
      product.storage = storage;
    }
  }

  if (productRaw.shelf_life && typeof productRaw.shelf_life === 'object') {
    const sl = productRaw.shelf_life as Record<string, unknown>;
    if (
      typeof sl.value !== 'number' ||
      !Number.isFinite(sl.value) ||
      sl.value <= 0 ||
      typeof sl.unit !== 'string' ||
      !VALID_SHELF_UNITS.has(sl.unit)
    ) {
      return {
        ok: false,
        errorCode: 'invalid_fields',
        message: 'Invalid shelf_life specification.',
      };
    }
    product.shelf_life = {
      value: sl.value,
      unit: sl.unit as QrShelfLifeSpec['unit'],
    };
  }

  const payload: SupplySarthiProductQrPayload = {
    format: SUPPLY_SARTHI_QR_FORMAT,
    version: SUPPLY_SARTHI_QR_VERSION,
    product,
  };

  if (root.batch !== undefined && root.batch !== null) {
    if (typeof root.batch !== 'object' || Array.isArray(root.batch)) {
      return {
        ok: false,
        errorCode: 'invalid_fields',
        message: 'Invalid batch object.',
      };
    }
    const b = root.batch as Record<string, unknown>;
    const batchNumber = typeof b.batch_number === 'string' ? b.batch_number.trim() : '';
    if (!batchNumber) {
      return {
        ok: false,
        errorCode: 'invalid_fields',
        message: 'batch.batch_number is required when batch is provided.',
      };
    }
    const batch: QrBatchSpec = { batch_number: batchNumber };
    if (b.manufacturing_date !== undefined && b.manufacturing_date !== null && b.manufacturing_date !== '') {
      if (!isValidIsoDate(b.manufacturing_date)) {
        return {
          ok: false,
          errorCode: 'invalid_fields',
          message: 'batch.manufacturing_date must be YYYY-MM-DD.',
        };
      }
      batch.manufacturing_date = b.manufacturing_date;
    }
    if (b.expiry_date !== undefined && b.expiry_date !== null && b.expiry_date !== '') {
      if (!isValidIsoDate(b.expiry_date)) {
        return {
          ok: false,
          errorCode: 'invalid_fields',
          message: 'batch.expiry_date must be YYYY-MM-DD.',
        };
      }
      batch.expiry_date = b.expiry_date;
    }
    payload.batch = batch;
  }

  return { ok: true, payload };
}

export function buildSupplySarthiQrPayload(
  product: QrProductSpec,
  batch?: QrBatchSpec | null,
): SupplySarthiProductQrPayload {
  const cleanProduct: QrProductSpec = {
    name: product.name.trim(),
    sku: product.sku.trim(),
  };
  if (product.barcode?.trim()) cleanProduct.barcode = product.barcode.trim();
  if (product.brand?.trim()) cleanProduct.brand = product.brand.trim();
  if (product.category?.trim()) cleanProduct.category = product.category.trim();
  if (product.description?.trim()) cleanProduct.description = product.description.trim();
  if (product.unit?.trim()) cleanProduct.unit = product.unit.trim();
  if (typeof product.reorder_level === 'number' && Number.isFinite(product.reorder_level) && product.reorder_level >= 0) {
    cleanProduct.reorder_level = product.reorder_level;
  }
  if (product.storage && Object.keys(product.storage).length > 0) {
    cleanProduct.storage = product.storage;
  }
  if (product.shelf_life && product.shelf_life.value > 0) {
    cleanProduct.shelf_life = product.shelf_life;
  }

  const out: SupplySarthiProductQrPayload = {
    format: SUPPLY_SARTHI_QR_FORMAT,
    version: SUPPLY_SARTHI_QR_VERSION,
    product: cleanProduct,
  };

  if (batch && batch.batch_number.trim()) {
    const cleanBatch: QrBatchSpec = { batch_number: batch.batch_number.trim() };
    if (batch.manufacturing_date) cleanBatch.manufacturing_date = batch.manufacturing_date;
    if (batch.expiry_date) cleanBatch.expiry_date = batch.expiry_date;
    out.batch = cleanBatch;
  }
  return out;
}

export type ScanResolutionScenario =
  | 'new_product'
  | 'known_product_new_batch'
  | 'existing_product_and_batch';

export function resolveQrAgainstCatalog(
  payload: SupplySarthiProductQrPayload,
  products: ReadonlyArray<{ id: string; sku: string; name: string }>,
  batches: ReadonlyArray<{ id: string; product_id: string; batch_number: string }>,
): {
  scenario: ScanResolutionScenario;
  matchedProduct: { id: string; sku: string; name: string } | null;
  matchedBatch: { id: string; product_id: string; batch_number: string } | null;
} {
  const skuLower = payload.product.sku.toLowerCase();
  const matchedProduct = products.find((p) => p.sku.toLowerCase() === skuLower) ?? null;
  if (!matchedProduct) {
    return { scenario: 'new_product', matchedProduct: null, matchedBatch: null };
  }
  if (!payload.batch) {
    return { scenario: 'known_product_new_batch', matchedProduct, matchedBatch: null };
  }
  const bnLower = payload.batch.batch_number.toLowerCase();
  const matchedBatch =
    batches.find(
      (b) => b.product_id === matchedProduct.id && b.batch_number.toLowerCase() === bnLower,
    ) ?? null;
  if (!matchedBatch) {
    return { scenario: 'known_product_new_batch', matchedProduct, matchedBatch: null };
  }
  return { scenario: 'existing_product_and_batch', matchedProduct, matchedBatch };
}
