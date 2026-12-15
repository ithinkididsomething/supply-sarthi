export function computeAvailableQty(onHand: number, reserved: number): number {
  return Math.max(0, onHand - reserved);
}

export function formatLocationCode(parts: readonly string[]): string {
  return parts
    .map((p) => p.trim().toUpperCase().replace(/[^A-Z0-9_-]+/g, '-'))
    .filter((p) => p.length > 0)
    .join('-');
}

export function validatePositiveQty(qty: number): string | null {
  if (!Number.isFinite(qty) || qty <= 0) {
    return 'validation.positiveQuantity';
  }
  return null;
}

export function validateNonZeroDelta(delta: number): string | null {
  if (!Number.isFinite(delta) || delta === 0) {
    return 'validation.nonZeroDelta';
  }
  return null;
}

export function validateReason(reason: string): string | null {
  if (reason.trim().length < 3) {
    return 'validation.reasonRequired';
  }
  return null;
}

export function validateBatchDates(
  manufacturingDate: string | null | undefined,
  expiryDate: string | null | undefined,
): string | null {
  if (manufacturingDate && expiryDate && expiryDate < manufacturingDate) {
    return 'validation.expiryBeforeMfg';
  }
  return null;
}

export function generateOperationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
