import { classifyShelfLife, type ShelfLifeState } from '@/lib/inventory/shelfLife';
import type {
  BatchRow,
  InventoryOverviewRow,
  ProductRow,
} from '@/services/inventory.service';
import type {
  LocationOccupancyRow,
  LocationRow,
  WarehouseRow,
} from '@/services/warehouse.service';

export type MapLocationStatus = 'green' | 'yellow' | 'red' | 'blue' | 'grey';

export interface MapItemDetail {
  productId: string;
  sku: string;
  productName: string;
  category: string;
  barcode: string | null;
  batchId: string;
  batchNumber: string;
  manufacturingDate: string | null;
  expiryDate: string | null;
  shelfLife: ShelfLifeState;
  daysRemaining: number | null;
  onHand: number;
  reserved: number;
  available: number;
  incoming: number;
  reorderLevel: number;
}

export interface MapLocationNode {
  location: LocationRow;
  warehouseId: string;
  warehouseName: string;
  parentId: string | null;
  children: MapLocationNode[];
  capacity: number;
  directOnHand: number;
  totalOnHand: number;
  availableCapacity: number;
  occupancyPct: number;
  directItems: MapItemDetail[];
  totalSkuCount: number;
  totalBatchCount: number;
  reservedUnits: number;
  incomingUnits: number;
  expiredCount: number;
  expiringSoonCount: number;
  conditionAlertCount: number;
  hasAttention: boolean;
  status: MapLocationStatus;
  searchMatched: boolean;
}

export interface MapWarehouseSummary {
  warehouse: WarehouseRow;
  rootNodes: MapLocationNode[];
  allNodes: MapLocationNode[];
  totalCapacity: number;
  occupiedCapacity: number;
  availableCapacity: number;
  occupancyPct: number;
  skuCount: number;
  batchCount: number;
  locationCount: number;
  attentionCount: number;
  pendingMovementCount: number;
  status: MapLocationStatus;
  matchedLocations: number;
  matchedUnits: number;
}

export interface MapFilterOptions {
  query: string;
  category: string;
  expiryFilter: 'all' | 'expired' | 'warning' | 'healthy' | 'no_expiry';
  occupancyFilter: 'all' | 'empty' | 'normal' | 'high' | 'critical';
  attentionOnly: boolean;
}

export interface MapBuildInput {
  warehouses: WarehouseRow[];
  locations: LocationRow[];
  occupancy: LocationOccupancyRow[];
  inventory: InventoryOverviewRow[];
  products: ProductRow[];
  batches: BatchRow[];
  conditionAlertLocationIds?: Set<string>;
  filters?: Partial<MapFilterOptions>;
}

export function classifyMapStatus(params: {
  isActive: boolean;
  totalOnHand: number;
  occupancyPct: number;
  expiredCount: number;
  expiringSoonCount: number;
  conditionAlertCount: number;
  reservedUnits: number;
  incomingUnits: number;
}): MapLocationStatus {
  if (!params.isActive || (params.totalOnHand === 0 && params.incomingUnits === 0)) {
    return 'grey';
  }
  if (params.expiredCount > 0 || params.occupancyPct >= 92 || params.conditionAlertCount > 0) {
    return 'red';
  }
  if (params.expiringSoonCount > 0 || params.occupancyPct >= 75) {
    return 'yellow';
  }
  if (params.incomingUnits > 0 || params.reservedUnits > 0) {
    return 'blue';
  }
  return 'green';
}

export function itemMatchesFilters(
  item: MapItemDetail,
  node: LocationRow,
  warehouseName: string,
  filters: MapFilterOptions,
): boolean {
  if (filters.category !== 'all' && item.category !== filters.category) {
    return false;
  }
  if (filters.expiryFilter !== 'all') {
    if (filters.expiryFilter === 'warning') {
      if (item.shelfLife !== 'critical' && item.shelfLife !== 'warning' && item.shelfLife !== 'soon') {
        return false;
      }
    } else if (item.shelfLife !== filters.expiryFilter) {
      return false;
    }
  }
  const q = filters.query.trim().toLowerCase();
  if (!q) return true;
  return (
    item.productName.toLowerCase().includes(q) ||
    item.sku.toLowerCase().includes(q) ||
    (item.barcode ?? '').toLowerCase().includes(q) ||
    item.batchNumber.toLowerCase().includes(q) ||
    node.location_code.toLowerCase().includes(q) ||
    node.location_name.toLowerCase().includes(q) ||
    warehouseName.toLowerCase().includes(q)
  );
}

export function nodeMatchesLocationQuery(
  node: LocationRow,
  warehouseName: string,
  query: string,
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return false;
  return (
    node.location_code.toLowerCase().includes(q) ||
    node.location_name.toLowerCase().includes(q) ||
    node.location_type.toLowerCase().includes(q) ||
    warehouseName.toLowerCase().includes(q)
  );
}

export function buildWarehouseInventoryMap(input: MapBuildInput): MapWarehouseSummary[] {
  const filters: MapFilterOptions = {
    query: input.filters?.query ?? '',
    category: input.filters?.category ?? 'all',
    expiryFilter: input.filters?.expiryFilter ?? 'all',
    occupancyFilter: input.filters?.occupancyFilter ?? 'all',
    attentionOnly: input.filters?.attentionOnly ?? false,
  };
  const hasSearch = filters.query.trim().length > 0;

  const productById = new Map(input.products.map((p) => [p.id, p]));
  const batchById = new Map(input.batches.map((b) => [b.id, b]));
  const occByLocId = new Map(input.occupancy.map((o) => [o.location_id, o]));
  const itemsByLocId = new Map<string, MapItemDetail[]>();

  for (const row of input.inventory) {
    const product = productById.get(row.product_id);
    const batch = batchById.get(row.batch_id);
    const expiryDate = row.expiry_date ?? batch?.expiry_date ?? null;
    const mfgDate = batch?.manufacturing_date ?? null;
    const shelf = classifyShelfLife(expiryDate, mfgDate);
    const detail: MapItemDetail = {
      productId: row.product_id,
      sku: row.sku,
      productName: row.product_name,
      category: product?.category ?? 'General',
      barcode: product?.barcode ?? null,
      batchId: row.batch_id,
      batchNumber: row.batch_number,
      manufacturingDate: mfgDate,
      expiryDate,
      shelfLife: shelf.state,
      daysRemaining: shelf.daysRemaining,
      onHand: row.quantity_on_hand,
      reserved: row.quantity_reserved,
      available: row.quantity_available,
      incoming: row.quantity_incoming,
      reorderLevel: row.reorder_level ?? product?.reorder_level ?? 0,
    };
    const list = itemsByLocId.get(row.location_id) ?? [];
    list.push(detail);
    itemsByLocId.set(row.location_id, list);
  }

  const summaries: MapWarehouseSummary[] = [];

  for (const warehouse of input.warehouses) {
    const whLocations = input.locations.filter((l) => l.warehouse_id === warehouse.id);
    const nodeMap = new Map<string, MapLocationNode>();

    for (const loc of whLocations) {
      const directItems = itemsByLocId.get(loc.id) ?? [];
      const occ = occByLocId.get(loc.id);
      const directOnHand =
        directItems.length > 0
          ? directItems.reduce((sum, i) => sum + i.onHand, 0)
          : (occ?.total_on_hand ?? 0);
      const capacity = Math.max(0, loc.capacity ?? occ?.capacity ?? 0);
      const expiredCount = directItems.filter((i) => i.shelfLife === 'expired').length;
      const expiringSoonCount = directItems.filter(
        (i) => i.shelfLife === 'critical' || i.shelfLife === 'warning' || i.shelfLife === 'soon',
      ).length;
      const reservedUnits = directItems.reduce((sum, i) => sum + i.reserved, 0);
      const incomingUnits = directItems.reduce((sum, i) => sum + i.incoming, 0);
      const conditionAlertCount = input.conditionAlertLocationIds?.has(loc.id) ? 1 : 0;

      const node: MapLocationNode = {
        location: loc,
        warehouseId: warehouse.id,
        warehouseName: warehouse.name,
        parentId: loc.parent_location_id,
        children: [],
        capacity,
        directOnHand,
        totalOnHand: directOnHand,
        availableCapacity: Math.max(0, capacity - directOnHand),
        occupancyPct: capacity > 0 ? Math.round((directOnHand / capacity) * 1000) / 10 : 0,
        directItems,
        totalSkuCount: new Set(directItems.map((i) => i.sku)).size,
        totalBatchCount: new Set(directItems.map((i) => i.batchId)).size,
        reservedUnits,
        incomingUnits,
        expiredCount,
        expiringSoonCount,
        conditionAlertCount,
        hasAttention: false,
        status: 'grey',
        searchMatched: false,
      };
      nodeMap.set(loc.id, node);
    }

    const rootNodes: MapLocationNode[] = [];
    for (const node of nodeMap.values()) {
      if (node.parentId && nodeMap.has(node.parentId)) {
        nodeMap.get(node.parentId)!.children.push(node);
      } else {
        rootNodes.push(node);
      }
    }

    const rollUp = (node: MapLocationNode): void => {
      for (const child of node.children) {
        rollUp(child);
      }
      const skuSet = new Set(node.directItems.map((i) => i.sku));
      const batchSet = new Set(node.directItems.map((i) => i.batchId));
      let onHand = node.directOnHand;
      let reserved = node.directItems.reduce((s, i) => s + i.reserved, 0);
      let incoming = node.directItems.reduce((s, i) => s + i.incoming, 0);
      let expired = node.directItems.filter((i) => i.shelfLife === 'expired').length;
      let expiringSoon = node.directItems.filter(
        (i) => i.shelfLife === 'critical' || i.shelfLife === 'warning' || i.shelfLife === 'soon',
      ).length;
      let condAlerts = node.conditionAlertCount;

      for (const child of node.children) {
        onHand += child.totalOnHand;
        reserved += child.reservedUnits;
        incoming += child.incomingUnits;
        expired += child.expiredCount;
        expiringSoon += child.expiringSoonCount;
        condAlerts += child.conditionAlertCount;
        for (const item of child.directItems) {
          skuSet.add(item.sku);
          batchSet.add(item.batchId);
        }
      }

      const cap = node.capacity;
      const pct = cap > 0 ? Math.round((onHand / cap) * 1000) / 10 : 0;
      const status = classifyMapStatus({
        isActive: node.location.status === 'active' || node.location.status === 'full',
        totalOnHand: onHand,
        occupancyPct: pct,
        expiredCount: expired,
        expiringSoonCount: expiringSoon,
        conditionAlertCount: condAlerts,
        reservedUnits: reserved,
        incomingUnits: incoming,
      });

      const directItemMatch = node.directItems.some((item) =>
        itemMatchesFilters(item, node.location, warehouse.name, filters),
      );
      const locationMatch = hasSearch
        ? nodeMatchesLocationQuery(node.location, warehouse.name, filters.query)
        : false;
      const childMatch = node.children.some((c) => c.searchMatched);

      node.totalOnHand = onHand;
      node.occupancyPct = pct;
      node.availableCapacity = Math.max(0, cap - onHand);
      node.totalSkuCount = skuSet.size;
      node.totalBatchCount = batchSet.size;
      node.reservedUnits = reserved;
      node.incomingUnits = incoming;
      node.expiredCount = expired;
      node.expiringSoonCount = expiringSoon;
      node.conditionAlertCount = condAlerts;
      node.status = status;
      node.hasAttention = status === 'red' || status === 'yellow';
      node.searchMatched =
        (hasSearch ? directItemMatch || locationMatch : directItemMatch || node.directItems.length === 0) ||
        childMatch;
    };

    for (const root of rootNodes) {
      rollUp(root);
    }

    const allNodes = Array.from(nodeMap.values());
    const whItems = input.inventory.filter((r) => r.warehouse_id === warehouse.id);
    const totalCapacity = allNodes.reduce((sum, n) => sum + n.capacity, 0);
    const occupiedCapacity = whItems.reduce((sum, r) => sum + r.quantity_on_hand, 0);
    const occupancyPct =
      totalCapacity > 0 ? Math.round((occupiedCapacity / totalCapacity) * 1000) / 10 : 0;
    const attentionCount = allNodes.filter((n) => n.status === 'red' || n.status === 'yellow').length;
    const pendingMovementCount = whItems.filter(
      (r) => r.quantity_incoming > 0 || r.quantity_reserved > 0,
    ).length;

    const matchedNodes = hasSearch
      ? allNodes.filter(
          (n) =>
            n.directItems.some((i) =>
              itemMatchesFilters(i, n.location, warehouse.name, filters),
            ) || nodeMatchesLocationQuery(n.location, warehouse.name, filters.query),
        )
      : allNodes;
    const matchedUnits = hasSearch
      ? matchedNodes.reduce(
          (sum, n) =>
            sum +
            n.directItems
              .filter((i) => itemMatchesFilters(i, n.location, warehouse.name, filters))
              .reduce((s, i) => s + i.onHand, 0),
          0,
        )
      : occupiedCapacity;

    const whStatus = classifyMapStatus({
      isActive: warehouse.status === 'active',
      totalOnHand: occupiedCapacity,
      occupancyPct,
      expiredCount: allNodes.reduce((s, n) => s + n.expiredCount, 0),
      expiringSoonCount: allNodes.reduce((s, n) => s + n.expiringSoonCount, 0),
      conditionAlertCount: allNodes.reduce((s, n) => s + n.conditionAlertCount, 0),
      reservedUnits: whItems.reduce((s, r) => s + r.quantity_reserved, 0),
      incomingUnits: whItems.reduce((s, r) => s + r.quantity_incoming, 0),
    });

    summaries.push({
      warehouse,
      rootNodes,
      allNodes,
      totalCapacity,
      occupiedCapacity,
      availableCapacity: Math.max(0, totalCapacity - occupiedCapacity),
      occupancyPct,
      skuCount: new Set(whItems.map((i) => i.sku)).size,
      batchCount: new Set(whItems.map((i) => i.batch_id)).size,
      locationCount: allNodes.length,
      attentionCount,
      pendingMovementCount,
      status: whStatus,
      matchedLocations: matchedNodes.length,
      matchedUnits,
    });
  }

  return summaries;
}

export function buildLocationPath(
  locationId: string,
  allLocations: LocationRow[],
): LocationRow[] {
  const byId = new Map(allLocations.map((l) => [l.id, l]));
  const chain: LocationRow[] = [];
  const seen = new Set<string>();
  let current = byId.get(locationId);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    chain.unshift(current);
    current = current.parent_location_id ? byId.get(current.parent_location_id) : undefined;
  }
  return chain;
}
