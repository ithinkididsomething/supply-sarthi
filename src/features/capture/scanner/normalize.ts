import type { CameraErrorKind } from './types';

export const REQUIRED_ZXING_FORMATS = [
  'EAN13',
  'EAN8',
  'UPCA',
  'UPCE',
  'Code128',
  'Code39',
  'ITF',
  'Code93',
  'QRCode',
  'DataMatrix',
  'PDF417',
  'Aztec',
] as const;

export type RequiredBarcodeFormat = (typeof REQUIRED_ZXING_FORMATS)[number];

export const NATIVE_FORMAT_MAP: Record<RequiredBarcodeFormat, string> = {
  EAN13: 'ean_13',
  EAN8: 'ean_8',
  UPCA: 'upc_a',
  UPCE: 'upc_e',
  Code128: 'code_128',
  Code39: 'code_39',
  ITF: 'itf',
  Code93: 'code_93',
  QRCode: 'qr_code',
  DataMatrix: 'data_matrix',
  PDF417: 'pdf417',
  Aztec: 'aztec',
};

export const REQUIRED_NATIVE_FORMATS = Object.values(NATIVE_FORMAT_MAP);

const NATIVE_TO_CANONICAL: Record<string, string> = Object.fromEntries(
  Object.entries(NATIVE_FORMAT_MAP).map(([canonical, nativeName]) => [nativeName, canonical]),
);

export function normalizeNativeFormatName(nativeName: string): string {
  return NATIVE_TO_CANONICAL[nativeName.toLowerCase()] ?? nativeName;
}

export function hasFullNativeBarcodeSupport(supportedFormats: readonly string[]): boolean {
  const lowered = new Set(supportedFormats.map((f) => f.toLowerCase()));
  return REQUIRED_NATIVE_FORMATS.every((req) => lowered.has(req));
}

/** Trim surrounding whitespace/CR/LF while keeping internal GS1 FNC1 separators (`\x1d`). */
export function normalizeBarcodeText(value: string): string {
  return value.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '');
}

export function computeGs1CheckDigit(bodyDigits: string): number {
  let total = 0;
  for (let i = 0; i < bodyDigits.length; i++) {
    const ch = bodyDigits.charCodeAt(bodyDigits.length - 1 - i) - 48;
    total += ch * (i % 2 === 0 ? 3 : 1);
  }
  return (10 - (total % 10)) % 10;
}

export function expandUpceToUpca(upce: string): string | null {
  if (!/^[01]\d{7}$/.test(upce)) {
    return null;
  }
  const ns = upce[0]!;
  const d1 = upce[1]!;
  const d2 = upce[2]!;
  const d3 = upce[3]!;
  const d4 = upce[4]!;
  const d5 = upce[5]!;
  const d6 = upce[6]!;
  const chk = upce[7]!;
  let body = '';
  if (d6 === '0' || d6 === '1' || d6 === '2') {
    body = `${ns}${d1}${d2}${d6}0000${d3}${d4}${d5}`;
  } else if (d6 === '3') {
    body = `${ns}${d1}${d2}${d3}00000${d4}${d5}`;
  } else if (d6 === '4') {
    body = `${ns}${d1}${d2}${d3}${d4}00000${d5}`;
  } else {
    body = `${ns}${d1}${d2}${d3}${d4}${d5}0000${d6}`;
  }
  return `${body}${chk}`;
}

export function validateEanUpcCheckDigit(text: string, format: string): boolean | null {
  const cleaned = normalizeBarcodeText(text);
  const fmtKey = format.trim().toUpperCase().replaceAll('-', '').replaceAll('_', '');
  const expectedLengths: Record<string, number> = {
    EAN13: 13,
    EAN8: 8,
    UPCA: 12,
    GTIN14: 14,
    ITF14: 14,
  };
  const expectedLen = expectedLengths[fmtKey];
  if (expectedLen !== undefined) {
    if (cleaned.length !== expectedLen || !/^\d+$/.test(cleaned)) {
      return false;
    }
    return computeGs1CheckDigit(cleaned.slice(0, -1)) === Number(cleaned.slice(-1));
  }
  if (fmtKey === 'UPCE') {
    if ((cleaned.length === 12 || cleaned.length === 13) && /^\d+$/.test(cleaned)) {
      return computeGs1CheckDigit(cleaned.slice(0, -1)) === Number(cleaned.slice(-1));
    }
    const expanded = expandUpceToUpca(cleaned);
    if (!expanded) {
      return false;
    }
    return computeGs1CheckDigit(expanded.slice(0, -1)) === Number(expanded.slice(-1));
  }
  return null;
}

export function generateLookupVariants(text: string, format: string): string[] {
  const cleaned = normalizeBarcodeText(text);
  if (!cleaned) {
    return [];
  }
  const variants: string[] = [cleaned];
  const add = (val: string | null) => {
    if (val && !variants.includes(val)) {
      variants.push(val);
    }
  };
  const fmtKey = format.trim().toUpperCase().replaceAll('-', '').replaceAll('_', '');
  if (/^\d+$/.test(cleaned)) {
    if (fmtKey === 'UPCE' && cleaned.length === 8) {
      const upca = expandUpceToUpca(cleaned);
      add(upca);
      if (upca) {
        add(`0${upca}`);
        add(`00${upca}`);
      }
    } else if (cleaned.length === 12) {
      add(`0${cleaned}`);
      add(`00${cleaned}`);
    } else if (cleaned.length === 13) {
      add(`0${cleaned}`);
      if (cleaned.startsWith('0')) {
        add(cleaned.slice(1));
      }
    } else if (cleaned.length === 14) {
      if (cleaned.startsWith('0')) {
        add(cleaned.slice(1));
      }
      if (cleaned.startsWith('00')) {
        add(cleaned.slice(2));
      }
    } else if (cleaned.length === 8 && fmtKey === 'EAN8') {
      add(cleaned.padStart(13, '0'));
      add(cleaned.padStart(14, '0'));
    }
  }
  return variants;
}

export function shouldAcceptReadImmediately(text: string, format: string): boolean {
  return validateEanUpcCheckDigit(text, format) === true;
}

export function classifyCameraError(err: unknown): CameraErrorKind {
  if (err && typeof err === 'object' && 'name' in err) {
    const name = String((err as { name: unknown }).name);
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return 'permissionDenied';
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return 'noCamera';
    }
  }
  return 'cameraError';
}
