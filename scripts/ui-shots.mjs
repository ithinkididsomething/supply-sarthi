import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const tagIdx = args.indexOf('--tag');
const tag = tagIdx >= 0 && args[tagIdx + 1] ? args[tagIdx + 1] : 'before';
const outRoot = path.resolve('docs/ui/screenshots', tag);

const VIEWPORTS = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1440, height: 900 },
];

const THEMES = ['light', 'dark'];

const PUBLIC_ROUTES = [{ name: 'login', path: '/login' }];

const AUTH_ROUTES = [
  { name: 'dashboard', path: '/' },
  { name: 'products', path: '/inventory/products' },
  { name: 'stock', path: '/inventory/stock' },
  { name: 'movements', path: '/inventory/movements' },
  { name: 'scan', path: '/inventory/scan' },
  { name: 'detections', path: '/inventory/detections' },
  { name: 'warehouses', path: '/warehouse/overview' },
  { name: 'shipments', path: '/logistics/shipments' },
  { name: 'tracking', path: '/logistics/tracking' },
  { name: 'alerts', path: '/alerts' },
  { name: 'reports', path: '/reports' },
];

const ORG_ID = 'b0786ef5-57f8-4acd-9ca4-0dc72f3662b4';
const PROFILE_ID = 'bde7f6cc-fefc-4f38-b7a1-2c65de2c3975';
const USER_ID = '6283dd0c-928a-4d96-99fb-e53c2b8f78d4';

const FAKE_USER = {
  id: USER_ID,
  aud: 'authenticated',
  role: 'authenticated',
  email: 'demo@supplysarthi.local',
  user_metadata: { full_name: 'Aarav Demo' },
};

const FAKE_SESSION = {
  access_token: 'fake-access-token',
  token_type: 'bearer',
  expires_in: 3600,
  refresh_token: 'fake-refresh-token',
  user: FAKE_USER,
};

async function installMocks(page) {
  await page.route('**/auth/v1/**', async (route) => {
    const url = route.request().url();
    if (url.includes('/token') || url.includes('/signup')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(FAKE_SESSION) });
    }
    if (url.includes('/user')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(FAKE_USER) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });

  await page.route('**/rest/v1/**', async (route) => {
    const url = route.request().url();
    const single = route.request().headers().accept?.includes('vnd.pgrst.object');
    const json = (data, extraHeaders = {}) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'content-range': `0-0/${Array.isArray(data) ? data.length : 1}`, ...extraHeaders },
        body: JSON.stringify(data),
      });

    if (url.includes('/profiles')) {
      const row = { id: PROFILE_ID, auth_user_id: USER_ID, full_name: 'Aarav Demo', email: 'demo@supplysarthi.local' };
      return json(single ? row : [row]);
    }
    if (url.includes('/memberships')) {
      return json([
        {
          id: 'mem-1',
          organization_id: ORG_ID,
          user_id: PROFILE_ID,
          role: 'admin',
          status: 'active',
          organization: { id: ORG_ID, name: 'Supply Sarthi Demo', organization_code: 'demo-org', created_at: '', updated_at: '' },
        },
      ]);
    }
    if (url.includes('/rpc/dashboard_kpis')) {
      return json({
        total_products: 8,
        total_units: 2237,
        available_units: 2197,
        incoming_units: 270,
        outgoing_units: 40,
        active_shipments: 4,
        active_vehicles: 5,
        recent_movements: 8,
      });
    }
    if (url.includes('/rpc/stock_by_warehouse')) {
      return json([
        { warehouse_id: 'w1', warehouse_name: 'Delhi NCR Cold Hub', total_on_hand: 1340, total_available: 1340 },
        { warehouse_id: 'w2', warehouse_name: 'Mumbai Port Hub', total_on_hand: 600, total_available: 600 },
        { warehouse_id: 'w3', warehouse_name: 'Bengaluru Pharma Hub', total_on_hand: 297, total_available: 257 },
      ]);
    }
    if (url.includes('/rpc/movement_trend')) {
      return json([
        { bucket_date: '2026-12-12', receipts: 400, dispatches: 60, transfers: 0 },
        { bucket_date: '2026-12-14', receipts: 350, dispatches: 0, transfers: 120 },
        { bucket_date: '2026-12-16', receipts: 430, dispatches: 60, transfers: 0 },
      ]);
    }
    if (url.includes('/rpc/shipment_status_counts')) {
      return json([
        { status: 'assigned', count: 1 },
        { status: 'in_transit', count: 2 },
        { status: 'delivery_failed', count: 1 },
        { status: 'delivered', count: 1 },
      ]);
    }
    if (url.includes('/rpc/low_stock')) {
      return json([
        { product_id: 'p3', sku: 'SKU-TOMT-03', product_name: 'Hydroponic Roma Tomatoes', reorder_level: 80, total_available: 42 },
        { product_id: 'p6', sku: 'SKU-INSU-06', product_name: 'Insulin Glargine Pens', reorder_level: 90, total_available: 45 },
      ]);
    }
    if (url.includes('/rpc/alerts_feed')) {
      return json([
        { alert_id: 'a1', alert_type: 'delivery_failed', severity: 'critical', title: 'SHP-1004 - Chandigarh Cold Store', entity_type: 'shipment', entity_id: 's4', created_at: new Date().toISOString() },
        { alert_id: 'a2', alert_type: 'low_stock', severity: 'warning', title: 'SKU-TOMT-03 - Hydroponic Roma Tomatoes', entity_type: 'product', entity_id: 'p3', created_at: new Date().toISOString() },
        { alert_id: 'a3', alert_type: 'cv_pending_review', severity: 'info', title: 'barcode_scan_inbound (pending_review)', entity_type: 'cv_event', entity_id: 'c1', created_at: new Date().toISOString() },
      ]);
    }
    if (url.includes('/rpc/stock_movements_page')) {
      return json([
        { id: 'm1', operation_id: 'op1', product_id: 'p1', sku: 'SKU-APPL-01', product_name: 'Kashmir Red Apples', batch_id: 'b1', batch_number: 'BATCH-APPL-26A', quantity: 400, movement_type: 'receipt', source_location_id: null, source_location_code: null, destination_location_id: 'l1', destination_location_code: 'DEL-COLD-A1', reversed_movement_id: null, reason: 'Orchard receipt', created_at: new Date().toISOString(), total_count: 2 },
        { id: 'm2', operation_id: 'op2', product_id: 'p2', sku: 'SKU-MANG-02', product_name: 'Alphonso Mangoes', batch_id: 'b2', batch_number: 'BATCH-MANG-26B', quantity: 60, movement_type: 'dispatch', source_location_id: 'l2', source_location_code: 'MUM-COLD-02', destination_location_id: null, destination_location_code: null, reversed_movement_id: null, reason: 'Dispatched SHP-1002', created_at: new Date().toISOString(), total_count: 2 },
      ]);
    }
    if (url.includes('/products')) {
      return json([
        { id: 'p1', organization_id: ORG_ID, sku: 'SKU-APPL-01', name: 'Kashmir Red Apples', category: 'Fresh Produce', unit_of_measurement: 'kg', barcode: '8901491101837', reorder_level: 120, is_active: true, created_at: '', updated_at: '' },
        { id: 'p3', organization_id: ORG_ID, sku: 'SKU-TOMT-03', name: 'Hydroponic Roma Tomatoes', category: 'Fresh Produce', unit_of_measurement: 'kg', barcode: '8901491103091', reorder_level: 80, is_active: true, created_at: '', updated_at: '' },
      ]);
    }
    if (url.includes('/inventory_overview')) {
      return json([
        { organization_id: ORG_ID, warehouse_id: 'w1', warehouse_name: 'Delhi NCR Cold Hub', location_id: 'l1', location_code: 'DEL-COLD-A1', product_id: 'p1', sku: 'SKU-APPL-01', product_name: 'Kashmir Red Apples', reorder_level: 120, batch_id: 'b1', batch_number: 'BATCH-APPL-26A', expiry_date: '2027-01-10', quantity_on_hand: 340, quantity_reserved: 0, quantity_available: 340, quantity_incoming: 0 },
      ]);
    }
    if (url.includes('/warehouses')) {
      return json([
        { id: 'w1', organization_id: ORG_ID, name: 'Delhi NCR Cold Hub', warehouse_code: 'WH-DEL-01', address: 'Kundli, Delhi NCR', latitude: 28.8842, longitude: 77.1258, status: 'active', created_at: '', updated_at: '' },
      ]);
    }
    if (url.includes('/vehicles')) {
      return json([
        { id: 'v1', organization_id: ORG_ID, vehicle_number: 'DL-01-GC-4821', vehicle_type: 'Reefer Truck 12T', capacity: 500, operational_status: 'in_transit', created_at: '', updated_at: '' },
      ]);
    }
    if (url.includes('/shipments')) {
      return json([
        { id: 's1', organization_id: ORG_ID, warehouse_id: 'w1', vehicle_id: 'v1', shipment_number: 'SHP-HACK-1001', destination_address: 'Jaipur Cold Mandi, Rajasthan', destination_latitude: 26.9124, destination_longitude: 75.7873, shipment_status: 'in_transit', scheduled_dispatch: null, actual_dispatch: new Date().toISOString(), delivered_at: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
      ]);
    }
    if (url.includes('/vehicle_current_locations')) {
      return json([
        { vehicle_id: 'v1', organization_id: ORG_ID, shipment_id: 's1', latitude: 28.1985, longitude: 76.619, accuracy: 8.5, source: 'simulated', recorded_at: new Date().toISOString(), received_at: new Date().toISOString() },
      ]);
    }
    if (url.includes('/cv_events')) {
      return json([
        { id: 'c1', organization_id: ORG_ID, event_id: 'e1', event_type: 'barcode_scan_inbound', product_id: 'p1', batch_id: 'b1', warehouse_id: 'w1', location_id: 'l1', quantity: 45, direction: 'inbound', confidence: 0.942, low_confidence_flag: false, status: 'pending_review', raw_payload: {}, occurred_at: new Date().toISOString(), reviewed_by: null, reviewed_at: null, review_note: '', linked_movement_id: null, created_at: new Date().toISOString() },
      ]);
    }
    return json([]);
  });

  await page.route('**/cv-api/health', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        status: 'ok',
        service: 'supply-sarthi-cv-service',
        version: '0.1.0',
        environment: 'local',
        confidence_threshold: 0.85,
        expiring_soon_days: 7,
        auto_approve: false,
        vlm_fallback_enabled: false,
        supported_scan_types: ['barcode', 'packaging', 'scale', 'fruit'],
      }),
    }),
  );
}

async function waitForServer(url) {
  for (let i = 0; i < 30; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Preview server did not start at ${url}`);
}

const server = spawn('npm', ['run', 'preview', '--', '--port', '4173', '--host', '127.0.0.1'], {
  shell: true,
  stdio: 'ignore',
});

try {
  await waitForServer('http://127.0.0.1:4173');
  await fs.mkdir(outRoot, { recursive: true });
  const browser = await chromium.launch({ headless: true });

  for (const theme of THEMES) {
    for (const vp of VIEWPORTS) {
      const dir = path.join(outRoot, theme, vp.name);
      await fs.mkdir(dir, { recursive: true });
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        colorScheme: theme,
      });
      const page = await context.newPage();
      await installMocks(page);

      for (const r of PUBLIC_ROUTES) {
        await page.goto(`http://127.0.0.1:4173${r.path}`, { waitUntil: 'networkidle' });
        await page.evaluate((t) => {
          document.documentElement.classList.toggle('dark', t === 'dark');
        }, theme);
        await page.waitForTimeout(250);
        await page.screenshot({ path: path.join(dir, `${r.name}.png`), fullPage: false });
      }

      await page.goto('http://127.0.0.1:4173/login', { waitUntil: 'networkidle' });
      await page.getByLabel(/Email address/i).fill('demo@supplysarthi.local');
      await page.getByLabel(/Password/i).fill('DemoPass123!');
      await page.getByRole('button', { name: /Sign in/i }).click();
      await page.waitForURL('http://127.0.0.1:4173/', { timeout: 10_000 });

      for (const r of AUTH_ROUTES) {
        await page.goto(`http://127.0.0.1:4173${r.path}`, { waitUntil: 'networkidle' });
        await page.evaluate((t) => {
          document.documentElement.classList.toggle('dark', t === 'dark');
        }, theme);
        await page.waitForTimeout(350);
        await page.screenshot({ path: path.join(dir, `${r.name}.png`), fullPage: false });
      }

      await context.close();
    }
  }

  await browser.close();
  console.log(`Captured screenshots in ${outRoot}`);
} finally {
  server.kill();
}
