import { describe, expect, it } from 'vitest';
import {
  buildSupplySarthiQrPayload,
  parseSupplySarthiQr,
  resolveQrAgainstCatalog,
} from '@/lib/qr/productQrSchema';

describe('Supply Sarthi self-contained JSON QR schema', () => {
  it('round-trips a valid product + batch payload', () => {
    const built = buildSupplySarthiQrPayload(
      {
        name: 'Wooden Building Blocks Set',
        sku: 'SKU-TOYS-01',
        brand: 'KiddoCraft',
        category: 'Toys & Games',
        unit: 'unit',
        storage: { min_temperature: 10, max_temperature: 35, handling_instructions: 'Keep dry' },
        shelf_life: { value: 365, unit: 'days' },
      },
      { batch_number: 'B-TOYS-2612', manufacturing_date: '2026-10-01' },
    );
    const parsed = parseSupplySarthiQr(JSON.stringify(built));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.payload.format).toBe('supply-sarthi-product');
      expect(parsed.payload.version).toBe(1);
      expect(parsed.payload.product.sku).toBe('SKU-TOYS-01');
      expect(parsed.payload.batch?.batch_number).toBe('B-TOYS-2612');
    }
  });

  it('rejects malformed JSON, unsupported version, and credential fields', () => {
    expect(parseSupplySarthiQr('8901234567890').ok).toBe(false);
    expect(parseSupplySarthiQr('{bad json}').ok).toBe(false);

    const wrongVer = parseSupplySarthiQr(
      JSON.stringify({
        format: 'supply-sarthi-product',
        version: 99,
        product: { name: 'Item', sku: 'X-1' },
      }),
    );
    expect(wrongVer.ok).toBe(false);
    if (!wrongVer.ok) expect(wrongVer.errorCode).toBe('unsupported_version');

    const withSecret = parseSupplySarthiQr(
      JSON.stringify({
        format: 'supply-sarthi-product',
        version: 1,
        product: { name: 'Item', sku: 'X-1', api_key: 'should-fail' },
      }),
    );
    expect(withSecret.ok).toBe(false);
    if (!withSecret.ok) expect(withSecret.errorCode).toBe('forbidden_fields');
  });

  it('resolves new product, known product + new batch, and existing product + batch cleanly', () => {
    const products = [{ id: 'p1', sku: 'SKU-TOYS-01', name: 'Wooden Blocks' }];
    const batches = [{ id: 'b1', product_id: 'p1', batch_number: 'B-01' }];

    const pNew = buildSupplySarthiQrPayload({ name: 'Table', sku: 'SKU-TABL-09' });
    expect(resolveQrAgainstCatalog(pNew, products, batches).scenario).toBe('new_product');

    const pKnownNewBatch = buildSupplySarthiQrPayload(
      { name: 'Wooden Blocks', sku: 'SKU-TOYS-01' },
      { batch_number: 'B-99' },
    );
    expect(resolveQrAgainstCatalog(pKnownNewBatch, products, batches).scenario).toBe(
      'known_product_new_batch',
    );

    const pExisting = buildSupplySarthiQrPayload(
      { name: 'Wooden Blocks', sku: 'SKU-TOYS-01' },
      { batch_number: 'B-01' },
    );
    expect(resolveQrAgainstCatalog(pExisting, products, batches).scenario).toBe(
      'existing_product_and_batch',
    );
  });
});
