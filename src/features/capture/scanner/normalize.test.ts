import { describe, expect, it } from 'vitest';
import {
  classifyCameraError,
  expandUpceToUpca,
  generateLookupVariants,
  hasFullNativeBarcodeSupport,
  REQUIRED_NATIVE_FORMATS,
  shouldAcceptReadImmediately,
  validateEanUpcCheckDigit,
} from './normalize';

describe('scanner/normalize', () => {
  it('enables native BarcodeDetector only when all 12 required formats are supported', () => {
    expect(hasFullNativeBarcodeSupport(['qr_code', 'ean_13', 'code_128'])).toBe(false);
    expect(hasFullNativeBarcodeSupport(REQUIRED_NATIVE_FORMATS)).toBe(true);
    expect(hasFullNativeBarcodeSupport([...REQUIRED_NATIVE_FORMATS, 'codabar'])).toBe(true);
  });

  it('validates EAN/UPC check digits and flags invalid values without discarding', () => {
    expect(validateEanUpcCheckDigit('8901234567890', 'EAN13')).toBe(true);
    expect(validateEanUpcCheckDigit('8901234567891', 'EAN13')).toBe(false);
    expect(validateEanUpcCheckDigit('12345670', 'EAN8')).toBe(true);
    expect(validateEanUpcCheckDigit('12345678', 'EAN8')).toBe(false);
    expect(validateEanUpcCheckDigit('036000291452', 'UPCA')).toBe(true);
    expect(expandUpceToUpca('04252614')).toBe('042100005264');
    expect(validateEanUpcCheckDigit('0042100005264', 'UPCE')).toBe(true);
    expect(validateEanUpcCheckDigit('12345678', 'Code128')).toBeNull();
  });

  it('generates normalized lookup variants for UPC-A, EAN-13, GTIN-14, and raw 1D/2D text', () => {
    expect(generateLookupVariants('036000291452', 'UPCA')).toEqual([
      '036000291452',
      '0036000291452',
      '00036000291452',
    ]);
    expect(generateLookupVariants('08901234567890', 'GTIN14')).toEqual([
      '08901234567890',
      '8901234567890',
    ]);
    expect(generateLookupVariants('12345678', 'Code128')).toEqual(['12345678']);
  });

  it('accepts checksum-validated codes immediately and requires 2 frames otherwise', () => {
    expect(shouldAcceptReadImmediately('8901234567890', 'EAN13')).toBe(true);
    expect(shouldAcceptReadImmediately('8901234567891', 'EAN13')).toBe(false);
    expect(shouldAcceptReadImmediately('12345678', 'Code128')).toBe(false);
    expect(shouldAcceptReadImmediately('12345678', 'QRCode')).toBe(false);
  });

  it('classifies camera permission and missing device errors cleanly', () => {
    expect(classifyCameraError({ name: 'NotAllowedError' })).toBe('permissionDenied');
    expect(classifyCameraError({ name: 'NotFoundError' })).toBe('noCamera');
    expect(classifyCameraError(new Error('other'))).toBe('cameraError');
  });
});
