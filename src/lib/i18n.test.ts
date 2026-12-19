import { describe, expect, it } from 'vitest';
import {
  buildCsvContent,
  formatDateTime,
  formatNumber,
  sanitizePostgrestFilterTerm,
} from '@/lib/utils/formatters';
import en from '@/locales/en.json';
import hi from '@/locales/hi.json';

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectKeys(v as Record<string, unknown>, full));
    } else {
      keys.push(full);
    }
  }
  return keys.sort();
}

describe('i18n completeness & locale formatters', () => {
  it('has 100% key parity between en and hi locales', () => {
    expect(collectKeys(hi)).toEqual(collectKeys(en));
  });

  it('formats numbers and dates by locale', () => {
    expect(formatNumber(12345, 'en')).toBe('12,345');
    expect(formatNumber(12345, 'hi')).toBe('12,345');
    expect(formatDateTime('2026-12-16T00:00:00Z', 'en').length).toBeGreaterThan(5);
  });

  it('builds escaped and capped CSV content', () => {
    const csv = buildCsvContent(
      ['Name', 'Qty'],
      [
        ['Warehouse, A', 10],
        ['Warehouse B', 20],
      ],
      1,
    );
    expect(csv).toBe('Name,Qty\n"Warehouse, A",10');
  });

  it('neutralizes CSV formula injection prefixes and sanitizes PostgREST filter terms', () => {
    const csv = buildCsvContent(
      ['Formula', 'Safe'],
      [['=cmd|"/c calc"!A0', '+123'], ['-SUM(A1:A2)', '@evil']],
    );
    expect(csv).toBe('Formula,Safe\n"\'=cmd|""/c calc""!A0",\'+123\n\'-SUM(A1:A2),\'@evil');
    expect(sanitizePostgrestFilterTerm('apple,id.neq.null)(')).toBe('apple id.neq.null');
    expect(sanitizePostgrestFilterTerm('  (,*\\)  ')).toBe('');
  });
});
