export type DetectSource = 'local' | 'linked';

export interface DetectHistoryEntry {
  id: string;
  raw: string;
  format: string;
  sku?: string;
  name?: string;
  barcode?: string;
  batchNumber?: string;
  scenario?: 'new_product' | 'known_product_new_batch' | 'existing_product_and_batch';
  source: DetectSource;
  detectedAt: string;
}

const STORAGE_KEY = 'supply-sarthi:detect-history:v1';
const MAX_ENTRIES = 25;
const DEDUPE_WINDOW_MS = 3000;
export const DETECT_HISTORY_EVENT = 'supply-sarthi:detect-history-updated';

function emitUpdate(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DETECT_HISTORY_EVENT));
  }
}

export function loadDetectHistory(): DetectHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, MAX_ENTRIES) as DetectHistoryEntry[];
  } catch {
    return [];
  }
}

export function appendDetectHistory(
  entry: Omit<DetectHistoryEntry, 'id' | 'detectedAt'> & {
    id?: string;
    detectedAt?: string;
  },
): DetectHistoryEntry | null {
  if (typeof window === 'undefined') return null;
  const current = loadDetectHistory();
  const nowMs = Date.now();
  const trimmedRaw = entry.raw.trim();
  if (!trimmedRaw) return null;

  const recentDup = current.find((item) => {
    const itemMs = Date.parse(item.detectedAt);
    return (
      item.raw.trim() === trimmedRaw &&
      item.source === entry.source &&
      !Number.isNaN(itemMs) &&
      nowMs - itemMs < DEDUPE_WINDOW_MS
    );
  });
  if (recentDup) {
    return recentDup;
  }

  const record: DetectHistoryEntry = {
    id: entry.id ?? `det-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
    raw: trimmedRaw,
    format: entry.format,
    sku: entry.sku,
    name: entry.name,
    barcode: entry.barcode,
    batchNumber: entry.batchNumber,
    scenario: entry.scenario,
    source: entry.source,
    detectedAt: entry.detectedAt ?? new Date(nowMs).toISOString(),
  };

  const next = [record, ...current].slice(0, MAX_ENTRIES);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  emitUpdate();
  return record;
}

export function removeDetectHistoryEntry(id: string): void {
  if (typeof window === 'undefined') return;
  const next = loadDetectHistory().filter((item) => item.id !== id);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  emitUpdate();
}

export function clearDetectHistory(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  emitUpdate();
}
