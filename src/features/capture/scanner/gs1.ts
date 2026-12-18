import { normalizeBarcodeText } from './normalize';
import type { Gs1Fields } from './types';

const GS1_SYMBOLOGY_PREFIXES = [']C1', ']e0', ']d2', ']Q3', ']J1'] as const;
const HRI_AI_RE = /\((\d{2,4})\)([^()]*)/g;

const FIXED_LENGTH_AIS: Record<string, number> = {
  '00': 18, // SSCC
  '01': 14, // GTIN
  '02': 14, // Content GTIN
  '11': 6, // Production / mfg date (YYMMDD)
  '12': 6,
  '13': 6,
  '15': 6, // Best before date (YYMMDD)
  '16': 6,
  '17': 6, // Expiry date (YYMMDD)
};

const VARIABLE_LENGTH_AIS = new Set(['10', '21', '22', '30', '37']);
const PACKAGING_AIS = ['01', '10', '11', '15', '17', '21'] as const;

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function parseGs1Yymmdd(raw: string): string | null {
  if (!/^\d{6}$/.test(raw)) {
    return null;
  }
  const yy = Number(raw.slice(0, 2));
  const mm = Number(raw.slice(2, 4));
  let dd = Number(raw.slice(4, 6));
  if (mm < 1 || mm > 12) {
    return null;
  }
  const year = yy < 80 ? 2000 + yy : 1900 + yy;
  const maxDay = daysInMonth(year, mm);
  if (dd === 0) {
    dd = maxDay;
  }
  if (dd < 1 || dd > maxDay) {
    return null;
  }
  const mmStr = String(mm).padStart(2, '0');
  const ddStr = String(dd).padStart(2, '0');
  return `${year}-${mmStr}-${ddStr}`;
}

function parseRawGs1Stream(stream: string): Record<string, string> {
  const ais: Record<string, string> = {};
  let pos = 0;
  const n = stream.length;
  while (pos < n) {
    if (stream[pos] === '\x1d') {
      pos += 1;
      continue;
    }
    const ai = stream.slice(pos, pos + 2);
    const fixedLen = FIXED_LENGTH_AIS[ai];
    if (fixedLen !== undefined) {
      const val = stream.slice(pos + 2, pos + 2 + fixedLen);
      if (val.length !== fixedLen) {
        break;
      }
      ais[ai] = val;
      pos += 2 + fixedLen;
    } else if (VARIABLE_LENGTH_AIS.has(ai)) {
      const sepIdx = stream.indexOf('\x1d', pos + 2);
      const val = sepIdx === -1 ? stream.slice(pos + 2) : stream.slice(pos + 2, sepIdx);
      if (val) {
        ais[ai] = val;
      }
      pos = sepIdx === -1 ? n : sepIdx + 1;
    } else {
      break;
    }
  }
  return ais;
}

/**
 * Pure client-side GS1 Application Identifier parser.
 * Supports parenthesized HRI strings like `(01)08901234567890(17)261231(10)B42`
 * and raw FNC1 (`\x1d`) streams flagged by `ContentType.GS1` or symbology ID.
 */
export function parseGs1(
  text: string,
  meta?: { contentType?: string; symbologyIdentifier?: string },
): Gs1Fields | null {
  const raw = normalizeBarcodeText(text);
  if (!raw) {
    return null;
  }

  let ais: Record<string, string> = {};
  const hasHri = raw.startsWith('(') && /\(\d{2,4}\)[^()]*/.test(raw);
  const symId = (meta?.symbologyIdentifier ?? '').trim();
  const isFlaggedGs1 =
    (meta?.contentType ?? '').toUpperCase() === 'GS1' ||
    GS1_SYMBOLOGY_PREFIXES.some((prefix) => symId.startsWith(prefix));

  if (hasHri) {
    HRI_AI_RE.lastIndex = 0;
    let match = HRI_AI_RE.exec(raw);
    while (match !== null) {
      const ai = match[1];
      const val = match[2]?.trim();
      if (ai && val) {
        ais[ai] = val;
      }
      match = HRI_AI_RE.exec(raw);
    }
  } else if (isFlaggedGs1 || raw.includes('\x1d')) {
    let stripped = raw;
    for (const prefix of GS1_SYMBOLOGY_PREFIXES) {
      if (stripped.startsWith(prefix)) {
        stripped = stripped.slice(prefix.length);
        break;
      }
    }
    ais = parseRawGs1Stream(stripped);
  } else {
    return null;
  }

  if (!PACKAGING_AIS.some((k) => k in ais)) {
    return null;
  }

  const expiryRaw = ais['17'] ?? ais['15'];
  return {
    gtin: ais['01'] ?? null,
    batchNumber: ais['10'] ?? null,
    mfgDate: ais['11'] ? parseGs1Yymmdd(ais['11']) : null,
    expiryDate: expiryRaw ? parseGs1Yymmdd(expiryRaw) : null,
    serial: ais['21'] ?? null,
    rawAis: ais,
  };
}
