import { describe, expect, it } from 'vitest';
import { parseGs1 } from './gs1';

describe('scanner/gs1', () => {
  it('parses parenthesized HRI GS1 strings (01, 10, 11, 17, 21)', () => {
    const parsed = parseGs1('(01)08901234567890(17)261231(10)B42(11)260115(21)SN9');
    expect(parsed).toEqual({
      gtin: '08901234567890',
      batchNumber: 'B42',
      mfgDate: '2026-01-15',
      expiryDate: '2026-12-31',
      serial: 'SN9',
      rawAis: {
        '01': '08901234567890',
        '17': '261231',
        '10': 'B42',
        '11': '260115',
        '21': 'SN9',
      },
    });
  });

  it('parses raw FNC1 streams with symbology prefix and day 00 end-of-month rule', () => {
    const raw = ']d201089012345678901728020010LOT99\x1d21SER7';
    const parsed = parseGs1(raw, { contentType: 'GS1', symbologyIdentifier: ']d2' });
    expect(parsed).not.toBeNull();
    expect(parsed?.gtin).toBe('08901234567890');
    expect(parsed?.expiryDate).toBe('2028-02-29'); // leap year Feb 00 -> 29
    expect(parsed?.batchNumber).toBe('LOT99');
    expect(parsed?.serial).toBe('SER7');
  });

  it('returns null for ordinary non-GS1 barcodes', () => {
    expect(parseGs1('12345678')).toBeNull();
    expect(parseGs1('8901234567890')).toBeNull();
    expect(parseGs1('https://example.com')).toBeNull();
  });
});
