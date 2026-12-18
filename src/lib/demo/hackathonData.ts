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
    name: 'Delhi NCR Cold Hub',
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
    name: 'Bengaluru Pharma Hub',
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
    location_code: 'DEL-COLD-A1',
    location_name: 'Cold Bay A1',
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
    location_code: 'BLR-PHARM-C1',
    location_name: 'Pharma Vault C1',
    location_type: 'zone',
    capacity: 800,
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
    warehouse_name: 'Delhi NCR Cold Hub',
    location_code: 'DEL-COLD-A1',
    location_name: 'Cold Bay A1',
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
    total_on_hand: 620,
    occupancy_pct: 62,
  },
  {
    location_id: 'loc-3',
    organization_id: DEMO_ORG_ID,
    warehouse_id: 'wh-blr',
    warehouse_name: 'Bengaluru Pharma Hub',
    location_code: 'BLR-PHARM-C1',
    location_name: 'Pharma Vault C1',
    location_type: 'zone',
    capacity: 800,
    status: 'active',
    total_on_hand: 437,
    occupancy_pct: 54.6,
  },
];

export const DEMO_PRODUCTS: ProductRow[] = [
  {
    id: 'prod-1',
    organization_id: DEMO_ORG_ID,
    sku: 'SKU-APPL-01',
    name: 'Kashmir Red Apples',
    category: 'Fresh Produce',
    description: 'Grade-A cold-chain apples',
    unit_of_measurement: 'kg',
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
    sku: 'SKU-TOMT-03',
    name: 'Hydroponic Roma Tomatoes',
    category: 'Fresh Produce',
    description: 'Vine-ripened hydroponic crates',
    unit_of_measurement: 'kg',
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
    sku: 'SKU-INSU-06',
    name: 'Insulin Glargine Pens',
    category: 'Pharma Cold-Chain',
    description: '2-8C temperature-controlled biologic',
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
    sku: 'SKU-MANG-04',
    name: 'Alphonso Mango Crates',
    category: 'Fresh Produce',
    description: 'Export-grade Ratnagiri mangoes',
    unit_of_measurement: 'crate',
    barcode: '8901234567894',
    image_url: null,
    reorder_level: 120,
    is_active: true,
    created_at: NOW,
    updated_at: NOW,
  },
];

export const DEMO_BATCHES: BatchRow[] = [
  {
    id: 'batch-1',
    organization_id: DEMO_ORG_ID,
    product_id: 'prod-1',
    batch_number: 'B-APPL-2612',
    manufacturing_date: '2026-12-01',
    expiry_date: '2027-01-15',
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'batch-2',
    organization_id: DEMO_ORG_ID,
    product_id: 'prod-2',
    batch_number: 'B-TOMT-2612',
    manufacturing_date: '2026-12-10',
    expiry_date: '2026-12-28',
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'batch-3',
    organization_id: DEMO_ORG_ID,
    product_id: 'prod-3',
    batch_number: 'B-INSU-2611',
    manufacturing_date: '2026-11-15',
    expiry_date: '2027-06-30',
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'batch-4',
    organization_id: DEMO_ORG_ID,
    product_id: 'prod-4',
    batch_number: 'B-MANG-2612',
    manufacturing_date: '2026-12-12',
    expiry_date: '2027-01-05',
    created_at: NOW,
    updated_at: NOW,
  },
];

export const DEMO_INVENTORY_OVERVIEW: InventoryOverviewRow[] = [
  {
    organization_id: DEMO_ORG_ID,
    product_id: 'prod-1',
    sku: 'SKU-APPL-01',
    product_name: 'Kashmir Red Apples',
    reorder_level: 200,
    warehouse_id: 'wh-del',
    warehouse_name: 'Delhi NCR Cold Hub',
    location_id: 'loc-1',
    location_code: 'DEL-COLD-A1',
    batch_id: 'batch-1',
    batch_number: 'B-APPL-2612',
    expiry_date: '2027-01-15',
    quantity_on_hand: 1180,
    quantity_reserved: 40,
    quantity_available: 1140,
    quantity_incoming: 150,
  },
  {
    organization_id: DEMO_ORG_ID,
    product_id: 'prod-2',
    sku: 'SKU-TOMT-03',
    product_name: 'Hydroponic Roma Tomatoes',
    reorder_level: 100,
    warehouse_id: 'wh-mum',
    warehouse_name: 'Mumbai Port Hub',
    location_id: 'loc-2',
    location_code: 'MUM-PORT-B2',
    batch_id: 'batch-2',
    batch_number: 'B-TOMT-2612',
    expiry_date: '2026-12-28',
    quantity_on_hand: 42,
    quantity_reserved: 0,
    quantity_available: 42,
    quantity_incoming: 120,
  },
  {
    organization_id: DEMO_ORG_ID,
    product_id: 'prod-3',
    sku: 'SKU-INSU-06',
    product_name: 'Insulin Glargine Pens',
    reorder_level: 80,
    warehouse_id: 'wh-blr',
    warehouse_name: 'Bengaluru Pharma Hub',
    location_id: 'loc-3',
    location_code: 'BLR-PHARM-C1',
    batch_id: 'batch-3',
    batch_number: 'B-INSU-2611',
    expiry_date: '2027-06-30',
    quantity_on_hand: 45,
    quantity_reserved: 0,
    quantity_available: 45,
    quantity_incoming: 0,
  },
  {
    organization_id: DEMO_ORG_ID,
    product_id: 'prod-4',
    sku: 'SKU-MANG-04',
    product_name: 'Alphonso Mango Crates',
    reorder_level: 120,
    warehouse_id: 'wh-mum',
    warehouse_name: 'Mumbai Port Hub',
    location_id: 'loc-2',
    location_code: 'MUM-PORT-B2',
    batch_id: 'batch-4',
    batch_number: 'B-MANG-2612',
    expiry_date: '2027-01-05',
    quantity_on_hand: 970,
    quantity_reserved: 0,
    quantity_available: 970,
    quantity_incoming: 0,
  },
];

export const DEMO_VEHICLES: VehicleRow[] = [
  {
    id: 'veh-1',
    organization_id: DEMO_ORG_ID,
    vehicle_number: 'DL-01-GC-4821',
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
    vehicle_type: 'Cold Van',
    capacity: 250,
    operational_status: 'available',
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: 'veh-3',
    organization_id: DEMO_ORG_ID,
    vehicle_number: 'KA-01-PH-2204',
    vehicle_type: 'Pharma Reefer',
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
    destination_address: 'Jaipur Cold Mandi, Rajasthan (Shipper / Carrier: Internal Reefer)',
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
      product: { id: 'prod-1', sku: 'SKU-APPL-01', name: 'Kashmir Red Apples' },
      batch: { id: 'batch-1', batch_number: 'B-APPL-2612' },
    },
  ],
  'shp-2': [
    {
      id: 'si-2',
      shipment_id: 'shp-2',
      product_id: 'prod-1',
      batch_id: 'batch-1',
      quantity: 25,
      product: { id: 'prod-1', sku: 'SKU-APPL-01', name: 'Kashmir Red Apples' },
      batch: { id: 'batch-1', batch_number: 'B-APPL-2612' },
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
      note: 'Created shipment for Jaipur Cold Mandi',
      created_at: NOW,
    },
    {
      id: 'sh-2',
      shipment_id: 'shp-1',
      from_status: 'draft',
      to_status: 'in_transit',
      note: 'Dispatched with DL-01-GC-4821',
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
    sku: 'SKU-APPL-01',
    product_name: 'Kashmir Red Apples',
    batch_id: 'batch-1',
    batch_number: 'B-APPL-2612',
    quantity: 300,
    movement_type: 'receipt',
    source_location_id: null,
    source_location_code: null,
    destination_location_id: 'loc-1',
    destination_location_code: 'DEL-COLD-A1',
    reversed_movement_id: null,
    reason: 'Scan to Receive — Morning Cold Arrival',
    created_at: NOW,
    total_count: 3,
  },
  {
    id: 'mov-2',
    operation_id: 'op-demo-2',
    product_id: 'prod-1',
    sku: 'SKU-APPL-01',
    product_name: 'Kashmir Red Apples',
    batch_id: 'batch-1',
    batch_number: 'B-APPL-2612',
    quantity: -40,
    movement_type: 'dispatch',
    source_location_id: 'loc-1',
    source_location_code: 'DEL-COLD-A1',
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
    sku: 'SKU-TOMT-03',
    product_name: 'Hydroponic Roma Tomatoes',
    batch_id: 'batch-2',
    batch_number: 'B-TOMT-2612',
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
    warehouse_name: 'Delhi NCR Cold Hub',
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
    warehouse_name: 'Bengaluru Pharma Hub',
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
    sku: 'SKU-TOMT-03',
    product_name: 'Hydroponic Roma Tomatoes',
    reorder_level: 100,
    total_available: 42,
  },
  {
    product_id: 'prod-3',
    sku: 'SKU-INSU-06',
    product_name: 'Insulin Glargine Pens',
    reorder_level: 80,
    total_available: 45,
  },
];

export const DEMO_ALERTS: AlertFeedItem[] = [
  {
    alert_id: 'al-1',
    alert_type: 'low_stock',
    severity: 'critical',
    title: 'Low stock: Hydroponic Roma Tomatoes (42 / 100 kg)',
    entity_type: 'product',
    entity_id: 'prod-2',
    created_at: NOW,
  },
  {
    alert_id: 'al-2',
    alert_type: 'low_stock',
    severity: 'warning',
    title: 'Low stock: Insulin Glargine Pens (45 / 80 boxes)',
    entity_type: 'product',
    entity_id: 'prod-3',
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
      full_name: 'Hackathon Presenter',
      email: 'demo@supplysarthi.local',
    },
  },
];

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
