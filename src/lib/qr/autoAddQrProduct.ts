import {
  parseSupplySarthiQr,
  resolveQrAgainstCatalog,
} from '@/lib/qr/productQrSchema';
import {
  createBatch,
  createProduct,
  fetchBatches,
  fetchProducts,
} from '@/services/inventory.service';

export type AutoAddQrResult =
  | {
      status: 'product_created';
      name: string;
      sku: string;
      batchNumber?: string;
    }
  | {
      status: 'batch_created';
      name: string;
      sku: string;
      batchNumber: string;
    }
  | {
      status: 'already_exists';
      name: string;
      sku: string;
      batchNumber?: string;
      productId?: string;
    }
  | {
      status: 'invalid';
    };

/**
 * Parses a scanned/received Supply Sarthi JSON QR payload and automatically creates
 * the new product (and optional batch) directly in the active catalog.
 */
export async function autoAddQrPayload(orgId: string, raw: string): Promise<AutoAddQrResult> {
  if (!orgId) return { status: 'invalid' };
  const parsed = parseSupplySarthiQr(raw);
  if (!parsed.ok) return { status: 'invalid' };

  const { product, batch } = parsed.payload;
  const [{ rows: products }, batches] = await Promise.all([
    fetchProducts(orgId, 1, 200),
    fetchBatches(orgId),
  ]);

  const resolved = resolveQrAgainstCatalog(parsed.payload, products, batches);

  if (resolved.scenario === 'new_product') {
    const created = await createProduct({
      organization_id: orgId,
      sku: product.sku,
      name: product.name,
      category: product.category ?? 'General',
      description: product.brand
        ? `Brand: ${product.brand}${product.description ? ` | ${product.description}` : ''}`
        : (product.description ?? ''),
      unit_of_measurement: product.unit ?? 'unit',
      barcode: product.barcode ?? null,
      reorder_level: product.reorder_level ?? 0,
    });
    if (batch?.batch_number) {
      await createBatch({
        organization_id: orgId,
        product_id: created.id,
        batch_number: batch.batch_number,
        manufacturing_date: batch.manufacturing_date ?? null,
        expiry_date: batch.expiry_date ?? null,
      });
    }
    return {
      status: 'product_created',
      name: created.name,
      sku: created.sku,
      batchNumber: batch?.batch_number,
    };
  }

  if (
    resolved.scenario === 'known_product_new_batch' &&
    resolved.matchedProduct &&
    batch?.batch_number
  ) {
    await createBatch({
      organization_id: orgId,
      product_id: resolved.matchedProduct.id,
      batch_number: batch.batch_number,
      manufacturing_date: batch.manufacturing_date ?? null,
      expiry_date: batch.expiry_date ?? null,
    });
    return {
      status: 'batch_created',
      name: resolved.matchedProduct.name,
      sku: resolved.matchedProduct.sku,
      batchNumber: batch.batch_number,
    };
  }

  return {
    status: 'already_exists',
    name: product.name,
    sku: product.sku,
    batchNumber: batch?.batch_number,
    productId: resolved.matchedProduct?.id,
  };
}
