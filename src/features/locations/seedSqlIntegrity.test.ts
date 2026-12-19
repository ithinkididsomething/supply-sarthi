import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const seedPath = path.resolve(process.cwd(), 'supabase/seed_operational_demo.sql');
const verifyPath = path.resolve(process.cwd(), 'supabase/verify_operational_demo.sql');

function extractQuotedUuids(section: string): string[] {
  return [...section.matchAll(/'([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})'/gi)].map(
    (m) => (m[1] ?? '').toLowerCase(),
  );
}

describe('supabase/seed_operational_demo.sql static integrity', () => {
  const sql = readFileSync(seedPath, 'utf8');
  const verifySql = readFileSync(verifyPath, 'utf8');

  it('uses an isolated demo org and never touches auth.users or secrets', () => {
    expect(sql).toContain('dddddddd-0000-0000-0000-000000000001');
    expect(sql).toContain('org-demo-ops');
    expect(sql).not.toMatch(/INSERT\s+INTO\s+auth\.users/i);
    expect(sql).not.toMatch(/UPDATE\s+auth\.users/i);
    expect(sql).not.toMatch(/encrypted_password/i);
    expect(sql).not.toMatch(/service_role/i);
  });

  it('is idempotent with ON CONFLICT guards and derives stock_balances from movements', () => {
    const insertCount = (sql.match(/\bINSERT\s+INTO\s+public\./gi) ?? []).length;
    const conflictCount = (sql.match(/\bON\s+CONFLICT\b/gi) ?? []).length;
    expect(insertCount).toBeGreaterThanOrEqual(15);
    expect(conflictCount).toBeGreaterThanOrEqual(insertCount);
    expect(sql).toMatch(/INSERT\s+INTO\s+public\.stock_balances/i);
    expect(sql).toMatch(/FROM\s+net_balances/i);
  });

  it('has unique operation_ids across all stock_movements rows', () => {
    const match = sql.match(/INSERT\s+INTO\s+public\.stock_movements\s*\([\s\S]*?ON\s+CONFLICT/i);
    expect(match).not.toBeNull();
    const block = match![0];
    const opIds = extractQuotedUuids(block).filter((id) => id.startsWith('d5100000-'));
    expect(opIds.length).toBeGreaterThanOrEqual(30);
    expect(new Set(opIds).size).toBe(opIds.length);
  });

  it('has unique row IDs for warehouses, bins, products, and batches', () => {
    const whIds = [...sql.matchAll(/v_wh_\w+\s+uuid\s*:=\s*'(d1000000-[0-9a-f-]{27})'/gi)].map((m) =>
      (m[1] ?? '').toLowerCase(),
    );
    expect(whIds.length).toBe(3);
    expect(new Set(whIds).size).toBe(3);

    const blocks: Array<{ table: string; prefix: string; expected: number }> = [
      { table: 'products', prefix: 'd3000000-', expected: 21 },
      { table: 'batches', prefix: 'd4000000-', expected: 25 },
      { table: 'product_storage_requirements', prefix: 'd3000000-', expected: 11 },
    ];
    for (const { table, prefix, expected } of blocks) {
      const m = sql.match(new RegExp(`INSERT\\s+INTO\\s+public\\.${table}[\\s\\S]*?ON\\s+CONFLICT`, 'i'));
      expect(m).not.toBeNull();
      const ids = [...m![0].matchAll(new RegExp(`\\('${prefix}[0-9a-f-]{27}'`, 'gi'))].map((x) =>
        x[0].toLowerCase(),
      );
      expect(ids.length).toBe(expected);
      expect(new Set(ids).size).toBe(expected);
    }

    for (const prefix of ['d2400001-', 'd2400002-', 'd2400003-']) {
      const ids = [...sql.matchAll(new RegExp(`\\('${prefix}[0-9a-f-]{27}'`, 'gi'))].map((x) =>
        x[0].toLowerCase(),
      );
      expect(ids.length).toBeGreaterThan(0);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('has unique SKUs and barcodes across the 21 seeded products', () => {
    const skuMatches = [...sql.matchAll(/'((?:RAW|FIN|PKG|ELC|FOD|IND|CON)-[A-Z0-9-]+)'/g)].map(
      (m) => m[1],
    );
    const uniqueSkusInProducts = new Set(skuMatches);
    expect(uniqueSkusInProducts.size).toBe(21);

    const barcodeMatches = [...sql.matchAll(/'(890100\d{7})'/g)].map((m) => m[1]);
    expect(barcodeMatches.length).toBe(21);
    expect(new Set(barcodeMatches).size).toBe(21);
  });

  it('includes a read-only reconciliation verification script', () => {
    expect(verifySql).toContain('Stock Balance vs. Stock Movement Ledger Reconciliation');
    expect(verifySql).toContain('org_id');
    expect(verifySql).not.toMatch(/\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE)\b/i);
  });
});
