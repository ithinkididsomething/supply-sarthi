export type ShelfLifeState =
  | 'expired'
  | 'critical'
  | 'warning'
  | 'soon'
  | 'healthy'
  | 'no_expiry';

export interface ShelfLifeAssessment {
  state: ShelfLifeState;
  daysRemaining: number | null;
  remainingPercent: number | null;
  recommendedActionKey: string;
}

const MS_PER_DAY = 86_400_000;

/**
 * Classifies batch shelf-life status for proactive expiry reminders.
 * Non-perishable / durable goods with no expiry_date return `no_expiry`.
 */
export function classifyShelfLife(
  expiryDate: string | null | undefined,
  manufacturingDate?: string | null,
  nowMs: number = Date.now(),
): ShelfLifeAssessment {
  if (!expiryDate) {
    return {
      state: 'no_expiry',
      daysRemaining: null,
      remainingPercent: null,
      recommendedActionKey: 'shelfLife.actions.durable',
    };
  }

  const expiryMs = Date.parse(expiryDate);
  if (Number.isNaN(expiryMs)) {
    return {
      state: 'no_expiry',
      daysRemaining: null,
      remainingPercent: null,
      recommendedActionKey: 'shelfLife.actions.durable',
    };
  }

  const daysRemaining = Math.ceil((expiryMs - nowMs) / MS_PER_DAY);

  let remainingPercent: number | null = null;
  if (manufacturingDate) {
    const mfgMs = Date.parse(manufacturingDate);
    if (!Number.isNaN(mfgMs) && expiryMs > mfgMs) {
      const total = expiryMs - mfgMs;
      const left = Math.max(0, Math.min(total, expiryMs - nowMs));
      remainingPercent = Math.round((left / total) * 100);
    }
  }

  if (daysRemaining <= 0) {
    return {
      state: 'expired',
      daysRemaining,
      remainingPercent: 0,
      recommendedActionKey: 'shelfLife.actions.quarantine',
    };
  }
  if (daysRemaining <= 7) {
    return {
      state: 'critical',
      daysRemaining,
      remainingPercent,
      recommendedActionKey: 'shelfLife.actions.urgentDispatch',
    };
  }
  if (daysRemaining <= 30) {
    return {
      state: 'warning',
      daysRemaining,
      remainingPercent,
      recommendedActionKey: 'shelfLife.actions.fefoPriority',
    };
  }
  if (daysRemaining <= 60) {
    return {
      state: 'soon',
      daysRemaining,
      remainingPercent,
      recommendedActionKey: 'shelfLife.actions.reviewSchedule',
    };
  }
  return {
    state: 'healthy',
    daysRemaining,
    remainingPercent,
    recommendedActionKey: 'shelfLife.actions.monitor',
  };
}

/**
 * Extracts a clean manufacturer/brand label from a product record without requiring schema changes.
 */
const BRAND_BY_SKU_PREFIX: Record<string, string> = {
  'SKU-TOYS': 'KiddoCraft',
  'SKU-TYRE': 'GripMax Tyres',
  'SKU-TABL': 'DeskForge',
  'SKU-PACK': 'HydroPeak',
  'SKU-VOLT': 'VoltEdge',
  'SKU-ADHV': 'BondPro',
  'SKU-MEDK': 'MedSafe',
  'SKU-ELEC': 'HydroPeak',
  'SKU-SENS': 'SarthiTech',
  'SKU-CRAT': 'AeroCrate',
  'SKU-STEL': 'SteelLine',
  'SKU-LUMN': 'LumenGrid',
  'SKU-FOAM': 'AeroCrate',
  'SKU-BOLT': 'SteelLine',
  'SKU-GLOV': 'MedSafe',
  'SKU-LUBR': 'BondPro',
  'SKU-SEAL': 'BondPro',
  'SKU-CABL': 'LumenGrid',
  'SKU-CHAR': 'VoltEdge',
  'SKU-TAPE': 'AeroCrate',
  'SKU-CART': 'DeskForge',
  'SKU-HELM': 'MedSafe',
  'SKU-WHEL': 'GripMax Tyres',
};

export function inferManufacturer(sku: string, description?: string | null): string {
  const upper = sku.toUpperCase();
  for (const [prefix, brand] of Object.entries(BRAND_BY_SKU_PREFIX)) {
    if (upper.startsWith(prefix)) return brand;
  }
  if (description) {
    const m = /Brand:\s*([^|·\n]+)/i.exec(description);
    if (m?.[1]) return m[1].trim();
  }
  return 'General Manufacturer';
}
