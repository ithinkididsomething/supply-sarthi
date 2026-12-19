import type { AppRole } from '@/lib/permissions';
import type { VehicleLocationRecord } from '@/lib/tracking/freshness';
import type {
  AlertFeedItem,
  DashboardKpis,
  GlobalSearchResult,
  LowStockItem,
  MovementTrendItem,
  ShipmentStatusCountItem,
  StockByWarehouseItem,
} from '@/services/analytics.service';
import type {
  BatchRow,
  InventoryOverviewRow,
  ProductRow,
  StockMovementPageRow,
} from '@/services/inventory.service';
import type {
  OrganizationMemberDetail,
  OrganizationRow,
  UserMembershipWithOrg,
} from '@/services/organization.service';
import type {
  ShipmentHistoryRow,
  ShipmentItemDetail,
  ShipmentRow,
} from '@/services/shipment.service';
import type { VehicleRow } from '@/services/vehicle.service';
import type {
  LocationOccupancyRow,
  LocationRow,
  WarehouseRow,
} from '@/services/warehouse.service';

export const DEMO_ORG_ID = '00000000-0000-4000-8000-000000000001';
export const DEMO_PROFILE_ID = '00000000-0000-4000-8000-000000000002';
export const DEMO_USER_ID = '00000000-0000-4000-8000-000000000003';

const NOW = new Date().toISOString();

export const DEMO_ORG: OrganizationRow = {
  id: DEMO_ORG_ID,
  name: 'Supply Sarthi Hackathon Demo',
  organization_code: 'sarthi-demo',
  created_at: NOW,
  updated_at: NOW,
};

export function makeDemoMemberships(role: AppRole): UserMembershipWithOrg[] {
  return [
    {
      id: 'mem-demo-1',
      organization_id: DEMO_ORG_ID,
      user_id: DEMO_PROFILE_ID,
      role,
      status: 'active',
      organization: DEMO_ORG,
    },
  ];
}

let demoSessionActive = false;

export function setDemoSessionActive(active: boolean): void {
  demoSessionActive = active;
}

export function isDemoSessionActive(): boolean {
  return demoSessionActive;
}

export const DEMO_WAREHOUSES: WarehouseRow[] = [
  {
    id: 'wh-del',
    organization_id: DEMO_ORG_ID,
    name: 'Delhi NCR Central Hub',
    warehouse_code: 'DEL-01',
    address: 'Kundli Industrial Area, Sonipat, Haryana',
    latitude: 28.882,
    longitude: 77.118,
    status: 'active',
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'wh-mum',
    organization_id: DEMO_ORG_ID,
    name: 'Mumbai Port Hub',
    warehouse_code: 'MUM-02',
    address: 'JNPT Logistics Park, Navi Mumbai',
    latitude: 18.95,
    longitude: 72.95,
    status: 'active',
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'wh-blr',
    organization_id: DEMO_ORG_ID,
    name: 'Bengaluru Distribution Hub',
    warehouse_code: 'BLR-03',
    address: 'Peenya Industrial Estate, Bengaluru',
    latitude: 13.028,
    longitude: 77.519,
    status: 'active',
    created_at: NOW,
    updated_at: NOW,
  },
];

export const DEMO_LOCATIONS: LocationRow[] = [
  {
    id: 'loc-1',
    organization_id: DEMO_ORG_ID,
    warehouse_id: 'wh-del',
    parent_location_id: null,
    location_code: 'DEL-RACK-A1',
    location_name: 'Rack Bay A1',
    location_type: 'zone',
    capacity: 1500,
    status: 'active',
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'loc-2',
    organization_id: DEMO_ORG_ID,
    warehouse_id: 'wh-mum',
    parent_location_id: null,
    location_code: 'MUM-PORT-B2',
    location_name: 'Port Dock B2',
    location_type: 'rack',
    capacity: 1000,
    status: 'active',
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'loc-3',
    organization_id: DEMO_ORG_ID,
    warehouse_id: 'wh-blr',
    parent_location_id: null,
    location_code: 'BLR-SHELF-C1',
    location_name: 'Heavy Shelf C1',
    location_type: 'shelf',
    capacity: 800,
    status: 'active',
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'loc-4',
    organization_id: DEMO_ORG_ID,
    warehouse_id: 'wh-mum',
    parent_location_id: 'loc-2',
    location_code: 'MUM-BIN-B4',
    location_name: 'Packaged Goods Bin B4',
    location_type: 'bin',
    capacity: 1200,
    status: 'active',
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'loc-5',
    organization_id: DEMO_ORG_ID,
    warehouse_id: 'wh-del',
    parent_location_id: 'loc-1',
    location_code: 'DEL-SHELF-A3',
    location_name: 'Electrical Shelf A3',
    location_type: 'shelf',
    capacity: 500,
    status: 'active',
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'loc-6',
    organization_id: DEMO_ORG_ID,
    warehouse_id: 'wh-mum',
    parent_location_id: null,
    location_code: 'MUM-QUAR-Q1',
    location_name: 'Quarantine Hold Bay Q1',
    location_type: 'zone',
    capacity: 200,
    status: 'active',
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'loc-7',
    organization_id: DEMO_ORG_ID,
    warehouse_id: 'wh-blr',
    parent_location_id: 'loc-3',
    location_code: 'BLR-BIN-C2',
    location_name: 'Safety Kit Bin C2',
    location_type: 'bin',
    capacity: 400,
    status: 'active',
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'loc-8',
    organization_id: DEMO_ORG_ID,
    warehouse_id: 'wh-del',
    parent_location_id: 'loc-1',
    location_code: 'DEL-ZONE-A2',
    location_name: 'Ambient Dry Zone A2',
    location_type: 'zone',
    capacity: 900,
    status: 'active',
    created_at: NOW,
    updated_at: NOW,
  },
];

export const DEMO_OCCUPANCY: LocationOccupancyRow[] = [
  {
    location_id: 'loc-1',
    organization_id: DEMO_ORG_ID,
    warehouse_id: 'wh-del',
    warehouse_name: 'Delhi NCR Central Hub',
    location_code: 'DEL-RACK-A1',
    location_name: 'Rack Bay A1',
    location_type: 'zone',
    capacity: 1500,
    status: 'active',
    total_on_hand: 1180,
    occupancy_pct: 78.7,
  },
  {
    location_id: 'loc-2',
    organization_id: DEMO_ORG_ID,
    warehouse_id: 'wh-mum',
    warehouse_name: 'Mumbai Port Hub',
    location_code: 'MUM-PORT-B2',
    location_name: 'Port Dock B2',
    location_type: 'rack',
    capacity: 1000,
    status: 'active',
    total_on_hand: 42,
    occupancy_pct: 4.2,
  },
  {
    location_id: 'loc-3',
    organization_id: DEMO_ORG_ID,
    warehouse_id: 'wh-blr',
    warehouse_name: 'Bengaluru Distribution Hub',
    location_code: 'BLR-SHELF-C1',
    location_name: 'Heavy Shelf C1',
    location_type: 'shelf',
    capacity: 800,
    status: 'active',
    total_on_hand: 45,
    occupancy_pct: 5.6,
  },
  {
    location_id: 'loc-4',
    organization_id: DEMO_ORG_ID,
    warehouse_id: 'wh-mum',
    warehouse_name: 'Mumbai Port Hub',
    location_code: 'MUM-BIN-B4',
    location_name: 'Packaged Goods Bin B4',
    location_type: 'bin',
    capacity: 1200,
    status: 'active',
    total_on_hand: 970,
    occupancy_pct: 80.8,
  },
  {
    location_id: 'loc-5',
    organization_id: DEMO_ORG_ID,
    warehouse_id: 'wh-del',
    warehouse_name: 'Delhi NCR Central Hub',
    location_code: 'DEL-SHELF-A3',
    location_name: 'Electrical Shelf A3',
    location_type: 'shelf',
    capacity: 500,
    status: 'active',
    total_on_hand: 190,
    occupancy_pct: 38.0,
  },
  {
    location_id: 'loc-6',
    organization_id: DEMO_ORG_ID,
    warehouse_id: 'wh-mum',
    warehouse_name: 'Mumbai Port Hub',
    location_code: 'MUM-QUAR-Q1',
    location_name: 'Quarantine Hold Bay Q1',
    location_type: 'zone',
    capacity: 200,
    status: 'active',
    total_on_hand: 24,
    occupancy_pct: 12.0,
  },
  {
    location_id: 'loc-7',
    organization_id: DEMO_ORG_ID,
    warehouse_id: 'wh-blr',
    warehouse_name: 'Bengaluru Distribution Hub',
    location_code: 'BLR-BIN-C2',
    location_name: 'Safety Kit Bin C2',
    location_type: 'bin',
    capacity: 400,
    status: 'active',
    total_on_hand: 78,
    occupancy_pct: 19.5,
  },
  {
    location_id: 'loc-8',
    organization_id: DEMO_ORG_ID,
    warehouse_id: 'wh-del',
    warehouse_name: 'Delhi NCR Central Hub',
    location_code: 'DEL-ZONE-A2',
    location_name: 'Ambient Dry Zone A2',
    location_type: 'zone',
    capacity: 900,
    status: 'active',
    total_on_hand: 340,
    occupancy_pct: 37.8,
  },
];

export const DEMO_PRODUCTS: ProductRow[] = [
  {
    id: 'prod-1',
    organization_id: DEMO_ORG_ID,
    sku: 'SKU-TOYS-01',
    name: 'Wooden Building Blocks Set',
    category: 'Toys & Games',
    description: 'Packaged 60-piece beechwood toy set',
    unit_of_measurement: 'unit',
    barcode: '8901234567890',
    image_url: null,
    reorder_level: 200,
    is_active: true,
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'prod-2',
    organization_id: DEMO_ORG_ID,
    sku: 'SKU-TYRE-02',
    name: 'All-Terrain Radial Tyre 17in',
    category: 'Toys & Games',
    description: 'Heavy-duty tubeless radial tyre',
    unit_of_measurement: 'unit',
    barcode: '8901234567891',
    image_url: null,
    reorder_level: 100,
    is_active: true,
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'prod-3',
    organization_id: DEMO_ORG_ID,
    sku: 'SKU-TABL-03',
    name: 'Steel Frame Study Table',
    category: 'Furniture',
    description: 'Flat-pack engineered wood desk with steel legs',
    unit_of_measurement: 'box',
    barcode: '08901234567890',
    image_url: null,
    reorder_level: 80,
    is_active: true,
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'prod-4',
    organization_id: DEMO_ORG_ID,
    sku: 'SKU-PACK-04',
    name: 'Insulated Steel Bottle Pack',
    category: 'Packaged Goods',
    description: 'Brand: HydroPeak | Box of 6 double-wall stainless bottles',
    unit_of_measurement: 'box',
    barcode: '8901234567894',
    image_url: null,
    reorder_level: 120,
    is_active: true,
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'prod-5',
    organization_id: DEMO_ORG_ID,
    sku: 'SKU-VOLT-05',
    name: 'VoltEdge AA Alkaline Pack (24s)',
    category: 'Electrical',
    description: 'Brand: VoltEdge | 24-cell sealed industrial battery pack (shelf-life tracked)',
    unit_of_measurement: 'pack',
    barcode: '8901234567895',
    image_url: null,
    reorder_level: 150,
    is_active: true,
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'prod-6',
    organization_id: DEMO_ORG_ID,
    sku: 'SKU-ADHV-06',
    name: 'BondPro Industrial Adhesive 500ml',
    category: 'Consumables',
    description: 'Brand: BondPro | Fast-cure epoxy sealant (12-month shelf life)',
    unit_of_measurement: 'bottle',
    barcode: '8901234567896',
    image_url: null,
    reorder_level: 40,
    is_active: true,
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'prod-7',
    organization_id: DEMO_ORG_ID,
    sku: 'SKU-MEDK-07',
    name: 'MedSafe First Aid Refill Kit',
    category: 'Safety',
    description: 'Brand: MedSafe | Sterile bandage & antiseptic kit (18-month shelf life)',
    unit_of_measurement: 'kit',
    barcode: '8901234567897',
    image_url: null,
    reorder_level: 60,
    is_active: true,
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'prod-8',
    organization_id: DEMO_ORG_ID,
    sku: 'SKU-ELEC-08',
    name: 'HydroPeak Electrolyte Sachets (Box)',
    category: 'Packaged Goods',
    description: 'Brand: HydroPeak | Sealed hydration packs for field crews (12-month shelf life)',
    unit_of_measurement: 'box',
    barcode: '8901234567898',
    image_url: null,
    reorder_level: 90,
    is_active: true,
    created_at: NOW,
    updated_at: NOW,
  },
];

const daysFromNowIso = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

export const DEMO_BATCHES: BatchRow[] = [
  {
    id: 'batch-1',
    organization_id: DEMO_ORG_ID,
    product_id: 'prod-1',
    batch_number: 'B-TOYS-2612',
    manufacturing_date: '2026-12-01',
    expiry_date: null,
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'batch-2',
    organization_id: DEMO_ORG_ID,
    product_id: 'prod-2',
    batch_number: 'B-TYRE-2612',
    manufacturing_date: '2026-12-10',
    expiry_date: null,
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'batch-3',
    organization_id: DEMO_ORG_ID,
    product_id: 'prod-3',
    batch_number: 'B-TABL-2612',
    manufacturing_date: '2026-11-15',
    expiry_date: null,
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'batch-4',
    organization_id: DEMO_ORG_ID,
    product_id: 'prod-4',
    batch_number: 'B-PACK-2612',
    manufacturing_date: '2026-12-12',
    expiry_date: null,
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'batch-5',
    organization_id: DEMO_ORG_ID,
    product_id: 'prod-5',
    batch_number: 'B-VOLT-EXP5',
    manufacturing_date: daysFromNowIso(-360),
    expiry_date: daysFromNowIso(5),
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'batch-6',
    organization_id: DEMO_ORG_ID,
    product_id: 'prod-6',
    batch_number: 'B-ADHV-OLD',
    manufacturing_date: daysFromNowIso(-369),
    expiry_date: daysFromNowIso(-4),
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'batch-7',
    organization_id: DEMO_ORG_ID,
    product_id: 'prod-7',
    batch_number: 'B-MEDK-22D',
    manufacturing_date: daysFromNowIso(-520),
    expiry_date: daysFromNowIso(22),
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'batch-8',
    organization_id: DEMO_ORG_ID,
    product_id: 'prod-8',
    batch_number: 'B-ELEC-OK',
    manufacturing_date: daysFromNowIso(-90),
    expiry_date: daysFromNowIso(240),
    created_at: NOW,
    updated_at: NOW,
  },
];

export const DEMO_INVENTORY_OVERVIEW: InventoryOverviewRow[] = [
  {
    organization_id: DEMO_ORG_ID,
    product_id: 'prod-1',
    sku: 'SKU-TOYS-01',
    product_name: 'Wooden Building Blocks Set',
    reorder_level: 200,
    warehouse_id: 'wh-del',
    warehouse_name: 'Delhi NCR Central Hub',
    location_id: 'loc-1',
    location_code: 'DEL-RACK-A1',
    batch_id: 'batch-1',
    batch_number: 'B-TOYS-2612',
    expiry_date: null,
    quantity_on_hand: 1180,
    quantity_reserved: 40,
    quantity_available: 1140,
    quantity_incoming: 150,
  },
  {
    organization_id: DEMO_ORG_ID,
    product_id: 'prod-2',
    sku: 'SKU-TYRE-02',
    product_name: 'All-Terrain Radial Tyre 17in',
    reorder_level: 100,
    warehouse_id: 'wh-mum',
    warehouse_name: 'Mumbai Port Hub',
    location_id: 'loc-2',
    location_code: 'MUM-PORT-B2',
    batch_id: 'batch-2',
    batch_number: 'B-TYRE-2612',
    expiry_date: null,
    quantity_on_hand: 42,
    quantity_reserved: 0,
    quantity_available: 42,
    quantity_incoming: 120,
  },
  {
    organization_id: DEMO_ORG_ID,
    product_id: 'prod-3',
    sku: 'SKU-TABL-03',
    product_name: 'Steel Frame Study Table',
    reorder_level: 80,
    warehouse_id: 'wh-blr',
    warehouse_name: 'Bengaluru Distribution Hub',
    location_id: 'loc-3',
    location_code: 'BLR-SHELF-C1',
    batch_id: 'batch-3',
    batch_number: 'B-TABL-2612',
    expiry_date: null,
    quantity_on_hand: 45,
    quantity_reserved: 0,
    quantity_available: 45,
    quantity_incoming: 0,
  },
  {
    organization_id: DEMO_ORG_ID,
    product_id: 'prod-4',
    sku: 'SKU-PACK-04',
    product_name: 'Insulated Steel Bottle Pack',
    reorder_level: 120,
    warehouse_id: 'wh-mum',
    warehouse_name: 'Mumbai Port Hub',
    location_id: 'loc-4',
    location_code: 'MUM-BIN-B4',
    batch_id: 'batch-4',
    batch_number: 'B-PACK-2612',
    expiry_date: null,
    quantity_on_hand: 970,
    quantity_reserved: 0,
    quantity_available: 970,
    quantity_incoming: 0,
  },
  {
    organization_id: DEMO_ORG_ID,
    product_id: 'prod-5',
    sku: 'SKU-VOLT-05',
    product_name: 'VoltEdge AA Alkaline Pack (24s)',
    reorder_level: 150,
    warehouse_id: 'wh-del',
    warehouse_name: 'Delhi NCR Central Hub',
    location_id: 'loc-5',
    location_code: 'DEL-SHELF-A3',
    batch_id: 'batch-5',
    batch_number: 'B-VOLT-EXP5',
    expiry_date: daysFromNowIso(5),
    quantity_on_hand: 190,
    quantity_reserved: 30,
    quantity_available: 160,
    quantity_incoming: 0,
  },
  {
    organization_id: DEMO_ORG_ID,
    product_id: 'prod-6',
    sku: 'SKU-ADHV-06',
    product_name: 'BondPro Industrial Adhesive 500ml',
    reorder_level: 40,
    warehouse_id: 'wh-mum',
    warehouse_name: 'Mumbai Port Hub',
    location_id: 'loc-6',
    location_code: 'MUM-QUAR-Q1',
    batch_id: 'batch-6',
    batch_number: 'B-ADHV-OLD',
    expiry_date: daysFromNowIso(-4),
    quantity_on_hand: 24,
    quantity_reserved: 24,
    quantity_available: 0,
    quantity_incoming: 60,
  },
  {
    organization_id: DEMO_ORG_ID,
    product_id: 'prod-7',
    sku: 'SKU-MEDK-07',
    product_name: 'MedSafe First Aid Refill Kit',
    reorder_level: 60,
    warehouse_id: 'wh-blr',
    warehouse_name: 'Bengaluru Distribution Hub',
    location_id: 'loc-7',
    location_code: 'BLR-BIN-C2',
    batch_id: 'batch-7',
    batch_number: 'B-MEDK-22D',
    expiry_date: daysFromNowIso(22),
    quantity_on_hand: 78,
    quantity_reserved: 10,
    quantity_available: 68,
    quantity_incoming: 40,
  },
  {
    organization_id: DEMO_ORG_ID,
    product_id: 'prod-8',
    sku: 'SKU-ELEC-08',
    product_name: 'HydroPeak Electrolyte Sachets (Box)',
    reorder_level: 90,
    warehouse_id: 'wh-del',
    warehouse_name: 'Delhi NCR Central Hub',
    location_id: 'loc-8',
    location_code: 'DEL-ZONE-A2',
    batch_id: 'batch-8',
    batch_number: 'B-ELEC-OK',
    expiry_date: daysFromNowIso(240),
    quantity_on_hand: 340,
    quantity_reserved: 0,
    quantity_available: 340,
    quantity_incoming: 80,
  },
];

interface ExtraProductSeed {
  id: string;
  sku: string;
  name: string;
  brand: string;
  category: string;
  unit: string;
  barcode: string;
  reorder: number;
  whId: 'wh-del' | 'wh-mum' | 'wh-blr';
  whName: string;
  locId: string;
  locCode: string;
  batchCode: string;
  mfgDaysAgo: number;
  expDays: number | null;
  onHand: number;
  reserved: number;
  incoming: number;
  desc: string;
  condition?: 'normal' | 'damaged' | 'requires_inspection' | 'quarantined';
  conditionNote?: string;
}

const EXTRA_PRODUCT_SEEDS: ExtraProductSeed[] = [
  // Durable Toys & Games (KiddoCraft)
  { id: 'prod-9', sku: 'SKU-TOYS-09', name: 'Magnetic Geometry Tile Kit (48pc)', brand: 'KiddoCraft', category: 'Toys & Games', unit: 'box', barcode: '8901234567909', reorder: 100, whId: 'wh-del', whName: 'Delhi NCR Central Hub', locId: 'loc-1', locCode: 'DEL-RACK-A1', batchCode: 'B-TOYS-2619', mfgDaysAgo: 45, expDays: null, onHand: 420, reserved: 60, incoming: 100, desc: 'STEM magnetic tiles in retail display box' },
  { id: 'prod-10', sku: 'SKU-TOYS-10', name: 'Die-Cast Construction Fleet (6pk)', brand: 'KiddoCraft', category: 'Toys & Games', unit: 'pack', barcode: '8901234567910', reorder: 80, whId: 'wh-blr', whName: 'Bengaluru Distribution Hub', locId: 'loc-3', locCode: 'BLR-SHELF-C1', batchCode: 'B-TOYS-2620', mfgDaysAgo: 60, expDays: null, onHand: 36, reserved: 12, incoming: 120, desc: 'Low-stock holiday pack awaiting restock' },
  { id: 'prod-11', sku: 'SKU-TOYS-11', name: 'Hardwood Balance Bike Frame', brand: 'KiddoCraft', category: 'Toys & Games', unit: 'unit', barcode: '8901234567911', reorder: 40, whId: 'wh-del', whName: 'Delhi NCR Central Hub', locId: 'loc-8', locCode: 'DEL-ZONE-A2', batchCode: 'B-TOYS-2621', mfgDaysAgo: 30, expDays: null, onHand: 95, reserved: 25, incoming: 0, desc: 'Flat-pack birchwood kids trainer bike' },

  // Automotive Tyres & Wheels (GripMax Tyres)
  { id: 'prod-12', sku: 'SKU-TYRE-12', name: 'Highway Rib Truck Tyre 20in', brand: 'GripMax Tyres', category: 'Automotive', unit: 'unit', barcode: '8901234567912', reorder: 60, whId: 'wh-mum', whName: 'Mumbai Port Hub', locId: 'loc-2', locCode: 'MUM-PORT-B2', batchCode: 'B-TYRE-2622', mfgDaysAgo: 80, expDays: null, onHand: 210, reserved: 40, incoming: 80, desc: 'Heavy-duty commercial highway radial tyre' },
  { id: 'prod-13', sku: 'SKU-TYRE-13', name: 'City Commuter Scooter Tyre 12in', brand: 'GripMax Tyres', category: 'Automotive', unit: 'unit', barcode: '8901234567913', reorder: 120, whId: 'wh-blr', whName: 'Bengaluru Distribution Hub', locId: 'loc-3', locCode: 'BLR-SHELF-C1', batchCode: 'B-TYRE-2623', mfgDaysAgo: 25, expDays: null, onHand: 64, reserved: 14, incoming: 200, desc: 'Tubeless puncture-resistant commuter tyre' },
  { id: 'prod-14', sku: 'SKU-WHEL-14', name: 'Forged Steel Forklift Rim 15in', brand: 'GripMax Tyres', category: 'Automotive', unit: 'unit', barcode: '8901234567914', reorder: 30, whId: 'wh-mum', whName: 'Mumbai Port Hub', locId: 'loc-2', locCode: 'MUM-PORT-B2', batchCode: 'B-WHEL-2624', mfgDaysAgo: 90, expDays: null, onHand: 0, reserved: 0, incoming: 45, desc: 'Out-of-stock heavy forklift wheel rim' },

  // Office & Warehouse Furniture (DeskForge)
  { id: 'prod-15', sku: 'SKU-TABL-15', name: 'Ergonomic Mesh Task Chair', brand: 'DeskForge', category: 'Furniture', unit: 'box', barcode: '8901234567915', reorder: 50, whId: 'wh-del', whName: 'Delhi NCR Central Hub', locId: 'loc-1', locCode: 'DEL-RACK-A1', batchCode: 'B-TABL-2625', mfgDaysAgo: 55, expDays: null, onHand: 165, reserved: 30, incoming: 50, desc: 'Lumbar-support swivel office chair (flat-pack)' },
  { id: 'prod-16', sku: 'SKU-TABL-16', name: 'Folding Packing Bench 6ft', brand: 'DeskForge', category: 'Furniture', unit: 'unit', barcode: '8901234567916', reorder: 25, whId: 'wh-blr', whName: 'Bengaluru Distribution Hub', locId: 'loc-3', locCode: 'BLR-SHELF-C1', batchCode: 'B-TABL-2626', mfgDaysAgo: 40, expDays: null, onHand: 18, reserved: 8, incoming: 40, desc: 'Powder-coated steel dispatch station bench', condition: 'requires_inspection', conditionNote: 'Minor frame scratch reported on 3 cartons' },
  { id: 'prod-17', sku: 'SKU-CART-17', name: 'Heavy-Duty Platform Trolley 300kg', brand: 'DeskForge', category: 'Furniture', unit: 'unit', barcode: '8901234567917', reorder: 20, whId: 'wh-mum', whName: 'Mumbai Port Hub', locId: 'loc-4', locCode: 'MUM-BIN-B4', batchCode: 'B-CART-2627', mfgDaysAgo: 70, expDays: null, onHand: 74, reserved: 10, incoming: 0, desc: 'Foldable handle warehouse push cart' },

  // Packaging & Crates (AeroCrate)
  { id: 'prod-18', sku: 'SKU-CRAT-18', name: 'Stackable Corrugated Carton (25pk)', brand: 'AeroCrate', category: 'Packaging', unit: 'bundle', barcode: '8901234567918', reorder: 180, whId: 'wh-del', whName: 'Delhi NCR Central Hub', locId: 'loc-8', locCode: 'DEL-ZONE-A2', batchCode: 'B-CRAT-2628', mfgDaysAgo: 20, expDays: null, onHand: 640, reserved: 120, incoming: 300, desc: 'Double-wall 5-ply export shipping boxes' },
  { id: 'prod-19', sku: 'SKU-FOAM-19', name: 'Anti-Static Bubble Wrap Roll 100m', brand: 'AeroCrate', category: 'Packaging', unit: 'roll', barcode: '8901234567919', reorder: 70, whId: 'wh-mum', whName: 'Mumbai Port Hub', locId: 'loc-4', locCode: 'MUM-BIN-B4', batchCode: 'B-FOAM-2629', mfgDaysAgo: 35, expDays: null, onHand: 52, reserved: 0, incoming: 100, desc: 'ESD-safe cushioning roll for fragile SKUs' },
  { id: 'prod-20', sku: 'SKU-TAPE-20', name: 'Acrylic Sealing Tape 48mm (36rl)', brand: 'AeroCrate', category: 'Packaging', unit: 'case', barcode: '8901234567920', reorder: 60, whId: 'wh-blr', whName: 'Bengaluru Distribution Hub', locId: 'loc-7', locCode: 'BLR-BIN-C2', batchCode: 'B-TAPE-2630', mfgDaysAgo: 330, expDays: 38, onHand: 112, reserved: 20, incoming: 0, desc: 'Shelf-life tracked high-tack adhesive carton tape' },

  // Steel Hardware & Fasteners (SteelLine)
  { id: 'prod-21', sku: 'SKU-STEL-21', name: 'Galvanized Rack Upright 10ft', brand: 'SteelLine', category: 'Hardware', unit: 'unit', barcode: '8901234567921', reorder: 40, whId: 'wh-del', whName: 'Delhi NCR Central Hub', locId: 'loc-1', locCode: 'DEL-RACK-A1', batchCode: 'B-STEL-2631', mfgDaysAgo: 100, expDays: null, onHand: 280, reserved: 50, incoming: 0, desc: 'Structural steel pallet racking upright beam' },
  { id: 'prod-22', sku: 'SKU-BOLT-22', name: 'M10 Anchor Bolt Kit (100pc)', brand: 'SteelLine', category: 'Hardware', unit: 'box', barcode: '8901234567922', reorder: 90, whId: 'wh-mum', whName: 'Mumbai Port Hub', locId: 'loc-4', locCode: 'MUM-BIN-B4', batchCode: 'B-BOLT-2632', mfgDaysAgo: 65, expDays: null, onHand: 310, reserved: 30, incoming: 50, desc: 'Zinc-plated concrete expansion anchors' },
  { id: 'prod-23', sku: 'SKU-STEL-23', name: 'Stainless Pallet Strap Coil 16mm', brand: 'SteelLine', category: 'Hardware', unit: 'coil', barcode: '8901234567923', reorder: 35, whId: 'wh-blr', whName: 'Bengaluru Distribution Hub', locId: 'loc-3', locCode: 'BLR-SHELF-C1', batchCode: 'B-STEL-2633', mfgDaysAgo: 50, expDays: null, onHand: 22, reserved: 5, incoming: 60, desc: 'Heavy cargo strapping steel coil' },

  // Electrical & Lighting (VoltEdge & LumenGrid)
  { id: 'prod-24', sku: 'SKU-VOLT-24', name: 'VoltEdge 9V Industrial Battery (12s)', brand: 'VoltEdge', category: 'Electrical', unit: 'pack', barcode: '8901234567924', reorder: 80, whId: 'wh-del', whName: 'Delhi NCR Central Hub', locId: 'loc-5', locCode: 'DEL-SHELF-A3', batchCode: 'B-VOLT-2634', mfgDaysAgo: 355, expDays: 14, onHand: 115, reserved: 25, incoming: 100, desc: 'High-drain detector battery (expiring in 14d)' },
  { id: 'prod-25', sku: 'SKU-CHAR-25', name: 'VoltEdge Dual USB-C Dock Charger', brand: 'VoltEdge', category: 'Electrical', unit: 'unit', barcode: '8901234567925', reorder: 45, whId: 'wh-del', whName: 'Delhi NCR Central Hub', locId: 'loc-5', locCode: 'DEL-SHELF-A3', batchCode: 'B-CHAR-2635', mfgDaysAgo: 40, expDays: null, onHand: 140, reserved: 15, incoming: 0, desc: '65W fast charger for handheld scanners' },
  { id: 'prod-26', sku: 'SKU-LUMN-26', name: 'High-Bay LED Warehouse Lamp 150W', brand: 'LumenGrid', category: 'Lighting', unit: 'unit', barcode: '8901234567926', reorder: 30, whId: 'wh-blr', whName: 'Bengaluru Distribution Hub', locId: 'loc-3', locCode: 'BLR-SHELF-C1', batchCode: 'B-LUMN-2636', mfgDaysAgo: 75, expDays: null, onHand: 88, reserved: 12, incoming: 30, desc: 'IP65 shatterproof aisle bay luminaire', condition: 'damaged', conditionNote: '2 outer lenses cracked on arrival' },
  { id: 'prod-27', sku: 'SKU-CABL-27', name: 'Shielded Cat6 Patch Drum 305m', brand: 'LumenGrid', category: 'Lighting', unit: 'drum', barcode: '8901234567927', reorder: 20, whId: 'wh-del', whName: 'Delhi NCR Central Hub', locId: 'loc-5', locCode: 'DEL-SHELF-A3', batchCode: 'B-CABL-2637', mfgDaysAgo: 30, expDays: null, onHand: 46, reserved: 6, incoming: 10, desc: 'Low-smoke outdoor networking cable drum' },

  // Consumables & Sealants (BondPro — rich shelf-life coverage!)
  { id: 'prod-28', sku: 'SKU-SEAL-28', name: 'BondPro Silicone Weather Sealant', brand: 'BondPro', category: 'Consumables', unit: 'tube', barcode: '8901234567928', reorder: 75, whId: 'wh-mum', whName: 'Mumbai Port Hub', locId: 'loc-6', locCode: 'MUM-QUAR-Q1', batchCode: 'B-SEAL-EXP', mfgDaysAgo: 380, expDays: -11, onHand: 32, reserved: 32, incoming: 120, desc: 'Expired sealant quarantined for disposal', condition: 'quarantined', conditionNote: 'Batch past expiry — isolated in MUM-QUAR-Q1' },
  { id: 'prod-29', sku: 'SKU-LUBR-29', name: 'BondPro Synthetic Chain Lube 1L', brand: 'BondPro', category: 'Consumables', unit: 'can', barcode: '8901234567929', reorder: 50, whId: 'wh-mum', whName: 'Mumbai Port Hub', locId: 'loc-4', locCode: 'MUM-BIN-B4', batchCode: 'B-LUBR-2639', mfgDaysAgo: 200, expDays: 165, onHand: 138, reserved: 18, incoming: 0, desc: 'Conveyor maintenance lubricant (healthy shelf life)' },

  // Safety & Hygiene Kits (MedSafe — shelf-life + durable)
  { id: 'prod-30', sku: 'SKU-MEDK-30', name: 'MedSafe Eye Wash Bottle 500ml', brand: 'MedSafe', category: 'Safety', unit: 'bottle', barcode: '8901234567930', reorder: 40, whId: 'wh-blr', whName: 'Bengaluru Distribution Hub', locId: 'loc-7', locCode: 'BLR-BIN-C2', batchCode: 'B-MEDK-EXP6', mfgDaysAgo: 359, expDays: 6, onHand: 58, reserved: 10, incoming: 60, desc: 'Sterile saline eye rinse (expiring in 6d — urgent FEFO)' },
  { id: 'prod-31', sku: 'SKU-GLOV-31', name: 'Cut-Resistant Grip Gloves (12pr)', brand: 'MedSafe', category: 'Safety', unit: 'pack', barcode: '8901234567931', reorder: 60, whId: 'wh-del', whName: 'Delhi NCR Central Hub', locId: 'loc-8', locCode: 'DEL-ZONE-A2', batchCode: 'B-GLOV-2641', mfgDaysAgo: 45, expDays: null, onHand: 225, reserved: 35, incoming: 0, desc: 'ANSI Level 4 nitrile-coated handling gloves' },
  { id: 'prod-32', sku: 'SKU-HELM-32', name: 'High-Vis Ventilated Hard Hat', brand: 'MedSafe', category: 'Safety', unit: 'unit', barcode: '8901234567932', reorder: 50, whId: 'wh-blr', whName: 'Bengaluru Distribution Hub', locId: 'loc-7', locCode: 'BLR-BIN-C2', batchCode: 'B-HELM-2642', mfgDaysAgo: 120, expDays: 420, onHand: 164, reserved: 14, incoming: 50, desc: 'Impact-rated safety helmet (UV shelf-life tracked)' },
];

for (const seed of EXTRA_PRODUCT_SEEDS) {
  const batchId = `batch-${seed.id.replace('prod-', '')}`;
  const expIso = seed.expDays !== null ? daysFromNowIso(seed.expDays) : null;
  DEMO_PRODUCTS.push({
    id: seed.id,
    organization_id: DEMO_ORG_ID,
    sku: seed.sku,
    name: seed.name,
    category: seed.category,
    description: `Brand: ${seed.brand} | ${seed.desc}`,
    unit_of_measurement: seed.unit,
    barcode: seed.barcode,
    image_url: null,
    reorder_level: seed.reorder,
    is_active: true,
    created_at: NOW,
    updated_at: NOW,
  });
  DEMO_BATCHES.push({
    id: batchId,
    organization_id: DEMO_ORG_ID,
    product_id: seed.id,
    batch_number: seed.batchCode,
    manufacturing_date: daysFromNowIso(-seed.mfgDaysAgo),
    expiry_date: expIso,
    created_at: NOW,
    updated_at: NOW,
  });
  DEMO_INVENTORY_OVERVIEW.push({
    organization_id: DEMO_ORG_ID,
    product_id: seed.id,
    sku: seed.sku,
    product_name: seed.name,
    reorder_level: seed.reorder,
    warehouse_id: seed.whId,
    warehouse_name: seed.whName,
    location_id: seed.locId,
    location_code: seed.locCode,
    batch_id: batchId,
    batch_number: seed.batchCode,
    expiry_date: expIso,
    quantity_on_hand: seed.onHand,
    quantity_reserved: seed.reserved,
    quantity_available: Math.max(0, seed.onHand - seed.reserved),
    quantity_incoming: seed.incoming,
  });
}

export const DEMO_VEHICLES: VehicleRow[] = [
  {
    id: 'veh-1',
    organization_id: DEMO_ORG_ID,
    vehicle_number: 'DL-01-FR-4821',
    vehicle_type: 'Reefer Truck',
    capacity: 500,
    operational_status: 'in_transit',
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'veh-2',
    organization_id: DEMO_ORG_ID,
    vehicle_number: 'MH-04-TR-9910',
    vehicle_type: '20ft Box Truck',
    capacity: 250,
    operational_status: 'available',
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'veh-3',
    organization_id: DEMO_ORG_ID,
    vehicle_number: 'KA-01-HD-2204',
    vehicle_type: 'Heavy Freight Van',
    capacity: 300,
    operational_status: 'in_transit',
    created_at: NOW,
    updated_at: NOW,
  },
];

export const DEMO_SHIPMENTS: ShipmentRow[] = [
  {
    id: 'shp-1',
    organization_id: DEMO_ORG_ID,
    warehouse_id: 'wh-del',
    vehicle_id: 'veh-1',
    shipment_number: 'SHP-HACK-1001',
    destination_address: 'Jaipur Retail Hub, Rajasthan (Shipper / Carrier: Internal Fleet)',
    destination_latitude: 26.9124,
    destination_longitude: 75.7873,
    shipment_status: 'in_transit',
    scheduled_dispatch: NOW,
    actual_dispatch: NOW,
    delivered_at: null,
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'shp-2',
    organization_id: DEMO_ORG_ID,
    warehouse_id: 'wh-del',
    vehicle_id: 'veh-2',
    shipment_number: 'SHP-HACK-1002',
    destination_address: 'Chandigarh Agro Terminal, Sector 26',
    destination_latitude: 30.7333,
    destination_longitude: 76.7794,
    shipment_status: 'ready',
    scheduled_dispatch: NOW,
    actual_dispatch: null,
    delivered_at: null,
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'shp-3',
    organization_id: DEMO_ORG_ID,
    warehouse_id: 'wh-blr',
    vehicle_id: 'veh-3',
    shipment_number: 'SHP-HACK-1003',
    destination_address: 'Hyderabad MedTech Hub, HITEC City',
    destination_latitude: 17.4435,
    destination_longitude: 78.3772,
    shipment_status: 'in_transit',
    scheduled_dispatch: NOW,
    actual_dispatch: NOW,
    delivered_at: null,
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'shp-4',
    organization_id: DEMO_ORG_ID,
    warehouse_id: 'wh-mum',
    vehicle_id: null,
    shipment_number: 'SHP-HACK-1004',
    destination_address: 'Pune Wholesale Market, Market Yard',
    destination_latitude: 18.4904,
    destination_longitude: 73.8673,
    shipment_status: 'delivered',
    scheduled_dispatch: NOW,
    actual_dispatch: NOW,
    delivered_at: NOW,
    created_at: NOW,
    updated_at: NOW,
  },
];

export const DEMO_SHIPMENT_ITEMS: Record<string, ShipmentItemDetail[]> = {
  'shp-1': [
    {
      id: 'si-1',
      shipment_id: 'shp-1',
      product_id: 'prod-1',
      batch_id: 'batch-1',
      quantity: 40,
      product: { id: 'prod-1', sku: 'SKU-TOYS-01', name: 'Wooden Building Blocks Set' },
      batch: { id: 'batch-1', batch_number: 'B-TOYS-2612' },
    },
  ],
  'shp-2': [
    {
      id: 'si-2',
      shipment_id: 'shp-2',
      product_id: 'prod-1',
      batch_id: 'batch-1',
      quantity: 25,
      product: { id: 'prod-1', sku: 'SKU-TOYS-01', name: 'Wooden Building Blocks Set' },
      batch: { id: 'batch-1', batch_number: 'B-TOYS-2612' },
    },
  ],
};

export const DEMO_SHIPMENT_HISTORY: Record<string, ShipmentHistoryRow[]> = {
  'shp-1': [
    {
      id: 'sh-1',
      shipment_id: 'shp-1',
      from_status: null,
      to_status: 'draft',
      note: 'Created shipment for Jaipur Retail Hub',
      created_at: NOW,
    },
    {
      id: 'sh-2',
      shipment_id: 'shp-1',
      from_status: 'draft',
      to_status: 'in_transit',
      note: 'Dispatched with DL-01-FR-4821',
      created_at: NOW,
    },
  ],
};

export const DEMO_VEHICLE_LOCATIONS: VehicleLocationRecord[] = [
  {
    vehicle_id: 'veh-1',
    organization_id: DEMO_ORG_ID,
    shipment_id: 'shp-1',
    latitude: 28.198,
    longitude: 76.619,
    accuracy: 10,
    source: 'simulated',
    recorded_at: new Date().toISOString(),
    received_at: new Date().toISOString(),
  },
  {
    vehicle_id: 'veh-3',
    organization_id: DEMO_ORG_ID,
    shipment_id: 'shp-3',
    latitude: 15.8497,
    longitude: 78.0373,
    accuracy: 12,
    source: 'simulated',
    recorded_at: new Date(Date.now() - 90_000).toISOString(),
    received_at: new Date(Date.now() - 90_000).toISOString(),
  },
];

export const DEMO_MOVEMENTS: StockMovementPageRow[] = [
  {
    id: 'mov-1',
    operation_id: 'op-demo-1',
    product_id: 'prod-1',
    sku: 'SKU-TOYS-01',
    product_name: 'Wooden Building Blocks Set',
    batch_id: 'batch-1',
    batch_number: 'B-TOYS-2612',
    quantity: 300,
    movement_type: 'receipt',
    source_location_id: null,
    source_location_code: null,
    destination_location_id: 'loc-1',
    destination_location_code: 'DEL-RACK-A1',
    reversed_movement_id: null,
    reason: 'Scan to Receive — Inbound Toy Pallet',
    created_at: NOW,
    total_count: 3,
  },
  {
    id: 'mov-2',
    operation_id: 'op-demo-2',
    product_id: 'prod-1',
    sku: 'SKU-TOYS-01',
    product_name: 'Wooden Building Blocks Set',
    batch_id: 'batch-1',
    batch_number: 'B-TOYS-2612',
    quantity: -40,
    movement_type: 'dispatch',
    source_location_id: 'loc-1',
    source_location_code: 'DEL-RACK-A1',
    destination_location_id: null,
    destination_location_code: null,
    reversed_movement_id: null,
    reason: 'Dispatched on SHP-HACK-1001',
    created_at: NOW,
    total_count: 3,
  },
  {
    id: 'mov-3',
    operation_id: 'op-demo-3',
    product_id: 'prod-2',
    sku: 'SKU-TYRE-02',
    product_name: 'All-Terrain Radial Tyre 17in',
    batch_id: 'batch-2',
    batch_number: 'B-TYRE-2612',
    quantity: 120,
    movement_type: 'receipt',
    source_location_id: null,
    source_location_code: null,
    destination_location_id: 'loc-2',
    destination_location_code: 'MUM-PORT-B2',
    reversed_movement_id: null,
    reason: 'Port Dock B2 Inbound',
    created_at: NOW,
    total_count: 3,
  },
];

export const DEMO_KPIS: DashboardKpis = {
  total_products: 4,
  total_units: 2237,
  available_units: 2197,
  incoming_units: 270,
  outgoing_units: 40,
  active_shipments: 3,
  active_vehicles: 3,
  recent_movements: 8,
};

export const DEMO_STOCK_BY_WH: StockByWarehouseItem[] = [
  {
    warehouse_id: 'wh-del',
    warehouse_name: 'Delhi NCR Central Hub',
    total_on_hand: 1180,
    total_available: 1140,
  },
  {
    warehouse_id: 'wh-mum',
    warehouse_name: 'Mumbai Port Hub',
    total_on_hand: 620,
    total_available: 620,
  },
  {
    warehouse_id: 'wh-blr',
    warehouse_name: 'Bengaluru Distribution Hub',
    total_on_hand: 437,
    total_available: 437,
  },
];

export const DEMO_TREND: MovementTrendItem[] = [
  { bucket_date: '2026-12-14', receipts: 320, dispatches: 110, transfers: 40 },
  { bucket_date: '2026-12-15', receipts: 280, dispatches: 150, transfers: 25 },
  { bucket_date: '2026-12-16', receipts: 410, dispatches: 190, transfers: 60 },
  { bucket_date: '2026-12-17', receipts: 350, dispatches: 140, transfers: 35 },
  { bucket_date: '2026-12-18', receipts: 420, dispatches: 165, transfers: 50 },
];

export const DEMO_SHIPMENT_COUNTS: ShipmentStatusCountItem[] = [
  { status: 'ready', count: 1 },
  { status: 'in_transit', count: 2 },
  { status: 'delivered', count: 1 },
];

export const DEMO_LOW_STOCK: LowStockItem[] = [
  {
    product_id: 'prod-2',
    sku: 'SKU-TYRE-02',
    product_name: 'All-Terrain Radial Tyre 17in',
    reorder_level: 100,
    total_available: 42,
  },
  {
    product_id: 'prod-3',
    sku: 'SKU-TABL-03',
    product_name: 'Steel Frame Study Table',
    reorder_level: 80,
    total_available: 45,
  },
];

export const DEMO_ALERTS: AlertFeedItem[] = [
  {
    alert_id: 'al-1',
    alert_type: 'low_stock',
    severity: 'critical',
    title: 'Low stock: All-Terrain Radial Tyre 17in (42 / 100 units)',
    entity_type: 'product',
    entity_id: 'prod-2',
    created_at: NOW,
  },
  {
    alert_id: 'al-2',
    alert_type: 'low_stock',
    severity: 'warning',
    title: 'Low stock: Steel Frame Study Table (45 / 80 units)',
    entity_type: 'product',
    entity_id: 'prod-3',
    created_at: NOW,
  },
  {
    alert_id: 'al-3',
    alert_type: 'expiry_expired',
    severity: 'critical',
    title: 'Expired batch quarantined: BondPro Industrial Adhesive 500ml (B-ADHV-OLD, 4d past)',
    entity_type: 'product',
    entity_id: 'prod-6',
    created_at: NOW,
  },
  {
    alert_id: 'al-4',
    alert_type: 'expiry_critical',
    severity: 'critical',
    title: 'Expiring in 5 days: VoltEdge AA Alkaline Pack (B-VOLT-EXP5, 160 avail.)',
    entity_type: 'product',
    entity_id: 'prod-5',
    created_at: NOW,
  },
  {
    alert_id: 'al-5',
    alert_type: 'expiry_warning',
    severity: 'warning',
    title: 'Shelf-life reminder (22 days left): MedSafe First Aid Refill Kit (B-MEDK-22D)',
    entity_type: 'product',
    entity_id: 'prod-7',
    created_at: NOW,
  },
];

export const DEMO_MEMBERS: OrganizationMemberDetail[] = [
  {
    id: 'mem-demo-1',
    organization_id: DEMO_ORG_ID,
    user_id: DEMO_PROFILE_ID,
    role: 'admin',
    status: 'active',
    created_at: NOW,
    profile: {
      id: DEMO_PROFILE_ID,
      full_name: 'Aarav Admin',
      email: 'admin@supplysarthi.local',
    },
  },
  {
    id: 'mem-demo-2',
    organization_id: DEMO_ORG_ID,
    user_id: '00000000-0000-4000-8000-000000000012',
    role: 'warehouse_manager',
    status: 'active',
    created_at: NOW,
    profile: {
      id: '00000000-0000-4000-8000-000000000012',
      full_name: 'Maya Manager',
      email: 'manager@supplysarthi.local',
    },
  },
  {
    id: 'mem-demo-3',
    organization_id: DEMO_ORG_ID,
    user_id: '00000000-0000-4000-8000-000000000013',
    role: 'inventory_staff',
    status: 'active',
    created_at: NOW,
    profile: {
      id: '00000000-0000-4000-8000-000000000013',
      full_name: 'Ishaan Inventory',
      email: 'inventory@supplysarthi.local',
    },
  },
  {
    id: 'mem-demo-4',
    organization_id: DEMO_ORG_ID,
    user_id: '00000000-0000-4000-8000-000000000014',
    role: 'logistics_staff',
    status: 'active',
    created_at: NOW,
    profile: {
      id: '00000000-0000-4000-8000-000000000014',
      full_name: 'Lakshmi Logistics',
      email: 'logistics@supplysarthi.local',
    },
  },
];

export interface DemoConditionRecord {
  id: string;
  organization_id: string;
  product_id: string;
  product_name: string;
  sku: string;
  batch_id: string | null;
  batch_number: string | null;
  location_id: string | null;
  location_code: string | null;
  condition: 'normal' | 'damaged' | 'requires_inspection' | 'quarantined';
  quantity_affected: number | null;
  source: 'manual' | 'cv_event' | 'inspection';
  cv_event_id: string | null;
  notes: string;
  observed_at: string;
}

export const DEMO_PRODUCT_CONDITIONS: DemoConditionRecord[] = [
  {
    id: 'cond-1',
    organization_id: DEMO_ORG_ID,
    product_id: 'prod-2',
    product_name: 'All-Terrain Radial Tyre 17in',
    sku: 'SKU-TYRE-02',
    batch_id: 'batch-2',
    batch_number: 'B-TYRE-2612',
    location_id: 'loc-2',
    location_code: 'MUM-PORT-B2',
    condition: 'requires_inspection',
    quantity_affected: 12,
    source: 'inspection',
    cv_event_id: null,
    notes: 'Outer carton dented during Dock B2 unloading',
    observed_at: new Date(Date.now() - 25 * 60_000).toISOString(),
  },
  {
    id: 'cond-2',
    organization_id: DEMO_ORG_ID,
    product_id: 'prod-3',
    product_name: 'Steel Frame Study Table',
    sku: 'SKU-TABL-03',
    batch_id: 'batch-3',
    batch_number: 'B-TABL-2612',
    location_id: 'loc-3',
    location_code: 'BLR-SHELF-C1',
    condition: 'normal',
    quantity_affected: 45,
    source: 'manual',
    cv_event_id: null,
    notes: 'Flat-pack hardware & corners intact — cleared for storage',
    observed_at: new Date(Date.now() - 90 * 60_000).toISOString(),
  },
  {
    id: 'cond-3',
    organization_id: DEMO_ORG_ID,
    product_id: 'prod-4',
    product_name: 'Insulated Steel Bottle Pack',
    sku: 'SKU-PACK-04',
    batch_id: 'batch-4',
    batch_number: 'B-PACK-2612',
    location_id: 'loc-2',
    location_code: 'MUM-PORT-B2',
    condition: 'damaged',
    quantity_affected: 6,
    source: 'manual',
    cv_event_id: null,
    notes: 'Shrink-wrap torn on two carton boxes in transit',
    observed_at: new Date(Date.now() - 180 * 60_000).toISOString(),
  },
];

export const DEMO_EXPIRY_STATUSES: Array<{ batch_id: string; organization_id: string; expiry_date: string | null; status: 'ok' | 'expiring_soon' | 'expired'; days_remaining: number; computed_at: string; source_version: string }> = [
  {
    batch_id: 'batch-5',
    organization_id: DEMO_ORG_ID,
    expiry_date: daysFromNowIso(5),
    status: 'expiring_soon',
    days_remaining: 5,
    computed_at: NOW,
    source_version: 'shelf-life-v2',
  },
  {
    batch_id: 'batch-6',
    organization_id: DEMO_ORG_ID,
    expiry_date: daysFromNowIso(-4),
    status: 'expired',
    days_remaining: -4,
    computed_at: NOW,
    source_version: 'shelf-life-v2',
  },
  {
    batch_id: 'batch-7',
    organization_id: DEMO_ORG_ID,
    expiry_date: daysFromNowIso(22),
    status: 'expiring_soon',
    days_remaining: 22,
    computed_at: NOW,
    source_version: 'shelf-life-v2',
  },
  {
    batch_id: 'batch-8',
    organization_id: DEMO_ORG_ID,
    expiry_date: daysFromNowIso(240),
    status: 'ok',
    days_remaining: 240,
    computed_at: NOW,
    source_version: 'shelf-life-v2',
  },
];

for (const seed of EXTRA_PRODUCT_SEEDS) {
  const batchId = `batch-${seed.id.replace('prod-', '')}`;
  if (seed.expDays !== null) {
    DEMO_EXPIRY_STATUSES.push({
      batch_id: batchId,
      organization_id: DEMO_ORG_ID,
      expiry_date: daysFromNowIso(seed.expDays),
      status: seed.expDays <= 0 ? 'expired' : seed.expDays <= 45 ? 'expiring_soon' : 'ok',
      days_remaining: seed.expDays,
      computed_at: NOW,
      source_version: 'shelf-life-v2',
    });
  }
  if (seed.condition) {
    DEMO_PRODUCT_CONDITIONS.push({
      id: `cond-${seed.id}`,
      organization_id: DEMO_ORG_ID,
      product_id: seed.id,
      product_name: seed.name,
      sku: seed.sku,
      batch_id: batchId,
      batch_number: seed.batchCode,
      location_id: seed.locId,
      location_code: seed.locCode,
      condition: seed.condition,
      quantity_affected: seed.reserved > 0 ? seed.reserved : Math.min(seed.onHand, 5),
      source: 'inspection',
      cv_event_id: null,
      notes: seed.conditionNote ?? seed.desc,
      observed_at: new Date(Date.now() - 45 * 60_000).toISOString(),
    });
  }
  const avail = Math.max(0, seed.onHand - seed.reserved);
  if (seed.expDays !== null && seed.expDays <= 0) {
    DEMO_ALERTS.push({
      alert_id: `al-exp-${seed.id}`,
      alert_type: 'expiry_expired',
      severity: 'critical',
      title: `Expired batch quarantined: ${seed.name} (${seed.batchCode}, ${Math.abs(seed.expDays)}d past)`,
      entity_type: 'product',
      entity_id: seed.id,
      created_at: NOW,
    });
  } else if (seed.expDays !== null && seed.expDays <= 14) {
    DEMO_ALERTS.push({
      alert_id: `al-exp-${seed.id}`,
      alert_type: 'expiry_critical',
      severity: 'critical',
      title: `Expiring in ${seed.expDays}d: ${seed.name} (${seed.batchCode}, ${avail} avail.)`,
      entity_type: 'product',
      entity_id: seed.id,
      created_at: NOW,
    });
  } else if (avail < seed.reorder) {
    DEMO_ALERTS.push({
      alert_id: `al-low-${seed.id}`,
      alert_type: 'low_stock',
      severity: avail === 0 ? 'critical' : 'warning',
      title: `${avail === 0 ? 'Out of stock' : 'Low stock'}: ${seed.name} (${avail} / ${seed.reorder} ${seed.unit})`,
      entity_type: 'product',
      entity_id: seed.id,
      created_at: NOW,
    });
  }
}

export const DEMO_AUDIT_LOGS: Array<{
  id: string;
  organization_id: string;
  user_id: string | null;
  actor_name: string;
  actor_email: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}> = [
  {
    id: 'aud-1',
    organization_id: DEMO_ORG_ID,
    user_id: DEMO_PROFILE_ID,
    actor_name: 'Aarav Admin',
    actor_email: 'admin@supplysarthi.local',
    action: 'integration_client.rotated',
    entity_type: 'integration_client',
    entity_id: 'ic-cv-edge-1',
    details: { client: 'Delhi Dock CV Edge' },
    created_at: new Date(Date.now() - 15 * 60_000).toISOString(),
  },
  {
    id: 'aud-2',
    organization_id: DEMO_ORG_ID,
    user_id: '00000000-0000-4000-8000-000000000013',
    actor_name: 'Ishaan Inventory',
    actor_email: 'inventory@supplysarthi.local',
    action: 'stock_movement.receipt',
    entity_type: 'stock_movement',
    entity_id: 'mov-1',
    details: { sku: 'SKU-TOYS-01', quantity: 300, location: 'DEL-RACK-A1' },
    created_at: new Date(Date.now() - 35 * 60_000).toISOString(),
  },
  {
    id: 'aud-3',
    organization_id: DEMO_ORG_ID,
    user_id: '00000000-0000-4000-8000-000000000014',
    actor_name: 'Lakshmi Logistics',
    actor_email: 'logistics@supplysarthi.local',
    action: 'shipment.dispatched',
    entity_type: 'shipment',
    entity_id: 'shp-1',
    details: { shipment_number: 'SHP-HACK-1001', vehicle: 'DL-01-FR-4821' },
    created_at: new Date(Date.now() - 60 * 60_000).toISOString(),
  },
  {
    id: 'aud-4',
    organization_id: DEMO_ORG_ID,
    user_id: '00000000-0000-4000-8000-000000000012',
    actor_name: 'Maya Manager',
    actor_email: 'manager@supplysarthi.local',
    action: 'product_condition.recorded',
    entity_type: 'product_condition',
    entity_id: 'cond-1',
    details: { sku: 'SKU-TYRE-02', condition: 'requires_inspection', quantity_affected: 12 },
    created_at: new Date(Date.now() - 95 * 60_000).toISOString(),
  },
];

export const DEMO_INTEGRATION_HEALTH = {
  clients: [
    {
      id: 'ic-cv-edge-1',
      name: 'Delhi Dock CV Edge (Subsystem Boundary)',
      scopes: ['cv:ingest'],
      is_active: true,
      last_used_at: new Date(Date.now() - 12 * 60_000).toISOString(),
      created_at: NOW,
    },
    {
      id: 'ic-expiry-1',
      name: 'Expiry Monitoring Service (Subsystem Boundary)',
      scopes: ['expiry:ingest'],
      is_active: true,
      last_used_at: new Date(Date.now() - 40 * 60_000).toISOString(),
      created_at: NOW,
    },
  ],
  cv_events_pending: 1,
  cv_events_total: 4,
  expiry_tracked_batches: 0,
  expiry_expiring_soon: 0,
  expiry_expired: 0,
  condition_alerts: 2,
  checked_at: NOW,
};

let simCounter = 0;

export function simulateDemoGpsPing(): { vehicleNumber: string; lat: number; lng: number } {
  simCounter += 1;
  const target = DEMO_VEHICLE_LOCATIONS[simCounter % DEMO_VEHICLE_LOCATIONS.length];
  const nowIso = new Date().toISOString();
  const nextLat = Number(((target?.latitude ?? 28.6139) + (Math.random() - 0.5) * 0.08).toFixed(4));
  const nextLng = Number(((target?.longitude ?? 77.209) + (Math.random() - 0.5) * 0.08).toFixed(4));
  if (target) {
    target.latitude = nextLat;
    target.longitude = nextLng;
    target.recorded_at = nowIso;
    target.received_at = nowIso;
  }
  const veh = DEMO_VEHICLES.find((v) => v.id === target?.vehicle_id);
  const vehicleNumber = veh?.vehicle_number ?? 'DL-01-FR-4821';
  DEMO_AUDIT_LOGS.unshift({
    id: `aud-sim-gps-${Date.now()}-${simCounter}`,
    organization_id: DEMO_ORG_ID,
    user_id: DEMO_PROFILE_ID,
    actor_name: 'Demo Simulator',
    actor_email: 'simulator@supplysarthi.local',
    action: 'tracking.simulated_ping',
    entity_type: 'tracking_event',
    entity_id: target?.vehicle_id ?? 'veh-1',
    details: { vehicle: vehicleNumber, lat: nextLat, lng: nextLng },
    created_at: nowIso,
  });
  return { vehicleNumber, lat: nextLat, lng: nextLng };
}

export function simulateDemoStockReceipt(): { sku: string; qty: number; location: string } {
  simCounter += 1;
  const qty = 50;
  const ov = DEMO_INVENTORY_OVERVIEW[simCounter % DEMO_INVENTORY_OVERVIEW.length]!;
  ov.quantity_on_hand += qty;
  ov.quantity_available += qty;
  DEMO_KPIS.total_units += qty;
  DEMO_KPIS.available_units += qty;
  DEMO_KPIS.recent_movements += 1;
  const nowIso = new Date().toISOString();
  DEMO_MOVEMENTS.unshift({
    id: `mov-sim-${Date.now()}-${simCounter}`,
    operation_id: `op-sim-${Date.now()}-${simCounter}`,
    product_id: ov.product_id,
    sku: ov.sku,
    product_name: ov.product_name,
    batch_id: ov.batch_id,
    batch_number: ov.batch_number,
    quantity: qty,
    movement_type: 'receipt',
    source_location_id: null,
    source_location_code: null,
    destination_location_id: ov.location_id,
    destination_location_code: ov.location_code,
    reversed_movement_id: null,
    reason: 'Simulated Goods Receipt',
    created_at: nowIso,
    total_count: DEMO_MOVEMENTS.length + 1,
  });
  DEMO_AUDIT_LOGS.unshift({
    id: `aud-sim-rcv-${Date.now()}-${simCounter}`,
    organization_id: DEMO_ORG_ID,
    user_id: DEMO_PROFILE_ID,
    actor_name: 'Demo Simulator',
    actor_email: 'simulator@supplysarthi.local',
    action: 'stock_movement.simulated_receipt',
    entity_type: 'stock_movement',
    entity_id: ov.sku,
    details: { sku: ov.sku, quantity: qty, location: ov.location_code },
    created_at: nowIso,
  });
  return { sku: ov.sku, qty, location: ov.location_code };
}

export function simulateDemoConditionAlert(): { sku: string; condition: string } {
  simCounter += 1;
  const prod = DEMO_PRODUCTS[simCounter % DEMO_PRODUCTS.length]!;
  const loc = DEMO_LOCATIONS[simCounter % DEMO_LOCATIONS.length]!;
  const condition = simCounter % 2 === 0 ? 'requires_inspection' : 'damaged';
  const nowIso = new Date().toISOString();
  const id = `cond-sim-${Date.now()}-${simCounter}`;
  DEMO_PRODUCT_CONDITIONS.unshift({
    id,
    organization_id: DEMO_ORG_ID,
    product_id: prod.id,
    product_name: prod.name,
    sku: prod.sku,
    batch_id: null,
    batch_number: null,
    location_id: loc.id,
    location_code: loc.location_code,
    condition,
    quantity_affected: 4 + (simCounter % 9),
    source: 'cv_event',
    cv_event_id: null,
    notes: 'Simulated packaging alert during bay inspection',
    observed_at: nowIso,
  });
  DEMO_AUDIT_LOGS.unshift({
    id: `aud-sim-cond-${Date.now()}-${simCounter}`,
    organization_id: DEMO_ORG_ID,
    user_id: DEMO_PROFILE_ID,
    actor_name: 'Demo Simulator',
    actor_email: 'simulator@supplysarthi.local',
    action: 'product_condition.simulated',
    entity_type: 'product_condition',
    entity_id: id,
    details: { sku: prod.sku, condition, location: loc.location_code },
    created_at: nowIso,
  });
  return { sku: prod.sku, condition };
}

export function simulateDemoShipmentAdvance(): { shipmentNumber: string; nextStatus: string } {
  simCounter += 1;
  const order: Array<ShipmentRow['shipment_status']> = [
    'draft',
    'ready',
    'assigned',
    'dispatched',
    'in_transit',
    'delivered',
  ];
  const candidate =
    DEMO_SHIPMENTS.find((s) => s.shipment_status !== 'delivered' && s.shipment_status !== 'cancelled') ??
    DEMO_SHIPMENTS[0]!;
  const idx = order.indexOf(candidate.shipment_status);
  const nextStatus = idx >= 0 && idx < order.length - 1 ? order[idx + 1]! : 'in_transit';
  const nowIso = new Date().toISOString();
  candidate.shipment_status = nextStatus;
  candidate.updated_at = nowIso;
  DEMO_AUDIT_LOGS.unshift({
    id: `aud-sim-shp-${Date.now()}-${simCounter}`,
    organization_id: DEMO_ORG_ID,
    user_id: DEMO_PROFILE_ID,
    actor_name: 'Demo Simulator',
    actor_email: 'simulator@supplysarthi.local',
    action: `shipment.simulated_${nextStatus}`,
    entity_type: 'shipment',
    entity_id: candidate.id,
    details: { shipment_number: candidate.shipment_number, status: nextStatus },
    created_at: nowIso,
  });
  return { shipmentNumber: candidate.shipment_number, nextStatus };
}

export function searchDemoEntities(query: string): GlobalSearchResult[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const results: GlobalSearchResult[] = [];
  for (const p of DEMO_PRODUCTS) {
    if (p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)) {
      results.push({
        entity_type: 'product',
        entity_id: p.id,
        title: p.name,
        subtitle: `${p.sku} · ${p.category ?? ''}`,
        route: `/stock?tab=items&drawer=product:${p.id}`,
      });
    }
  }
  for (const s of DEMO_SHIPMENTS) {
    if (
      s.shipment_number.toLowerCase().includes(q) ||
      s.destination_address.toLowerCase().includes(q)
    ) {
      results.push({
        entity_type: 'shipment',
        entity_id: s.id,
        title: s.shipment_number,
        subtitle: s.destination_address,
        route: `/shipments?tab=shipments&drawer=shipment:${s.id}`,
      });
    }
  }
  for (const l of DEMO_LOCATIONS) {
    if (l.location_code.toLowerCase().includes(q) || l.location_name.toLowerCase().includes(q)) {
      results.push({
        entity_type: 'location',
        entity_id: l.id,
        title: l.location_name,
        subtitle: l.location_code,
        route: `/stock?tab=locations&drawer=location:${l.id}`,
      });
    }
  }
  return results;
}
