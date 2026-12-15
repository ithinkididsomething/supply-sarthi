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

export function buildCsvContent(
  headers: readonly string[],
  rows: readonly (readonly (string | number | null | undefined)[])[],
  maxRows = 500,
): string {
  const escapeCell = (cell: string | number | null | undefined): string => {
    const str = cell === null || cell === undefined ? '' : String(cell);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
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
