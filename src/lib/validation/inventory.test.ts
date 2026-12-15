import { describe, expect, it } from 'vitest';
import {
  computeAvailableQty,
  formatLocationCode,
  validateBatchDates,
  validateNonZeroDelta,
  validatePositiveQty,
  validateReason,
} from '@/lib/validation/inventory';

describe('inventory validation & helpers', () => {
  it('computes non-negative available quantity', () => {
    expect(computeAvailableQty(100, 25)).toBe(75);
    expect(computeAvailableQty(10, 15)).toBe(0);
  });

  it('formats location codes cleanly', () => {
    expect(formatLocationCode(['z1', 'a 2', 'b01'])).toBe('Z1-A-2-B01');
  });

  it('validates quantities, deltas, reasons, and batch dates', () => {
    expect(validatePositiveQty(10)).toBeNull();
    expect(validatePositiveQty(0)).toBe('validation.positiveQuantity');
    expect(validateNonZeroDelta(0)).toBe('validation.nonZeroDelta');
    expect(validateNonZeroDelta(-5)).toBeNull();
    expect(validateReason('ab')).toBe('validation.reasonRequired');
    expect(validateReason('Cycle count')).toBeNull();
    expect(validateBatchDates('2026-06-01', '2026-05-01')).toBe('validation.expiryBeforeMfg');
    expect(validateBatchDates('2026-01-01', '2026-05-01')).toBeNull();
  });
});
