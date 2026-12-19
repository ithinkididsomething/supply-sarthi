export function formatNumber(value: number, locale: string): string {
  const intlLocale = locale === 'hi' ? 'hi-IN' : 'en-IN';
  return new Intl.NumberFormat(intlLocale).format(value);
}

export function formatDateTime(iso: string, locale: string): string {
  const intlLocale = locale === 'hi' ? 'hi-IN' : 'en-IN';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat(intlLocale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

const CSV_FORMULA_PREFIX = /^[=+\-@\t\r]/;

/**
 * Strips PostgREST filter syntax delimiters (commas, parens, wildcard noise)
 * from user search terms interpolated into `.or(...)` filter expressions.
 */
export function sanitizePostgrestFilterTerm(raw: string): string {
  return raw.replace(/[,()\\*]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function buildCsvContent(
  headers: readonly string[],
  rows: readonly (readonly (string | number | null | undefined)[])[],
  maxRows = 500,
): string {
  const escapeCell = (cell: string | number | null | undefined): string => {
    let str = cell === null || cell === undefined ? '' : String(cell);
    // Guard against spreadsheet formula injection when exported CSV is opened in Excel/Sheets
    if (CSV_FORMULA_PREFIX.test(str)) {
      str = `'${str}`;
    }
    if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [headers.map(escapeCell).join(',')];
  for (const row of rows.slice(0, maxRows)) {
    lines.push(row.map(escapeCell).join(','));
  }
  return lines.join('\n');
}
