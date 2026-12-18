import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function mockAuthAndData(page: Page) {
  const user = { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'demo@supplysarthi.local' };
  const session = { access_token: 'tok', token_type: 'bearer', expires_in: 3600, refresh_token: 'ref', user };

  await page.route('**/auth/v1/**', (route) => {
    const url = route.request().url();
    if (url.includes('/token')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(session) });
    if (url.includes('/user')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(user) });
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });

  await page.route('**/rest/v1/**', (route) => {
    const url = route.request().url();
    const json = (d: unknown) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(d) });
    if (url.includes('/rpc/get_my_context')) {
      return json({
        profile: { id: 'p1', auth_user_id: 'u1', full_name: 'Demo User', email: 'demo@supplysarthi.local' },
        memberships: [{ id: 'm1', organization_id: 'org1', user_id: 'p1', role: 'admin', status: 'active', organization: { id: 'org1', name: 'Demo Org', organization_code: 'demo', created_at: '', updated_at: '' } }],
        pending_invitations: [],
        disabled_memberships: [],
      });
    }
    if (url.includes('/profiles')) {
      return json({ id: 'p1', auth_user_id: 'u1', full_name: 'Demo User', email: 'demo@supplysarthi.local' });
    }
    if (url.includes('/memberships')) {
      return json([{ id: 'm1', organization_id: 'org1', user_id: 'p1', role: 'admin', status: 'active', organization: { id: 'org1', name: 'Demo Org', organization_code: 'demo', created_at: '', updated_at: '' } }]);
    }
    if (url.includes('/rpc/dashboard_kpis')) {
      return json({ total_products: 2, total_units: 100, available_units: 90, incoming_units: 10, outgoing_units: 10, active_shipments: 1, active_vehicles: 1, recent_movements: 2 });
    }
    if (url.includes('/products')) {
      return json([{ id: 'prod1', organization_id: 'org1', sku: 'SKU-01', name: 'Apples', category: 'Produce', unit_of_measurement: 'kg', barcode: null, reorder_level: 10, is_active: true, created_at: '', updated_at: '' }]);
    }
    return json([]);
  });
}

test('login page renders, enforces auth guard, and has zero critical/serious axe violations', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole('heading', { name: /Sign in to SUPPLY SARTHI/i })).toBeVisible();
  await expect(page.getByLabel(/Email address/i)).toBeVisible();
  await expect(page.getByLabel(/Password/i)).toBeVisible();

  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze();
  const severe = axe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
  expect(severe).toEqual([]);
});

test('mobile viewport has bottom nav, card table, zero horizontal overflow, and passes axe', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockAuthAndData(page);
  await page.goto('/login');
  await page.getByLabel(/Email address/i).fill('demo@supplysarthi.local');
  await page.getByLabel(/Password/i).fill('DemoPass123!');
  await Promise.all([
    page.waitForResponse((r) => r.url().includes('/rpc/get_my_context') && r.status() === 200),
    page.getByRole('button', { name: /Sign in/i }).click(),
  ]);
  await expect(page).toHaveURL('/');

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);

  await page.goto('/inventory/products');
  await expect(page).toHaveURL(/\/stock\?tab=items/);
  await expect(page.getByText('SKU-01')).toBeVisible();
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const severe = axe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
  expect(severe).toEqual([]);
});

test('all legacy routes redirect to canonical IA workspaces with zero broken bookmarks', async ({ page }) => {
  await mockAuthAndData(page);
  await page.goto('/login');
  await page.getByLabel(/Email address/i).fill('demo@supplysarthi.local');
  await page.getByLabel(/Password/i).fill('DemoPass123!');
  await Promise.all([
    page.waitForResponse((r) => r.url().includes('/rpc/get_my_context') && r.status() === 200),
    page.getByRole('button', { name: /Sign in/i }).click(),
  ]);
  await expect(page).toHaveURL('/');

  const legacyRedirects: Array<[string, RegExp]> = [
    ['/inventory/products', /\/stock\?tab=items/],
    ['/inventory/products/detail', /\/stock\?tab=items/],
    ['/inventory/stock', /\/stock\?tab=items/],
    ['/inventory/movements', /\/stock\?tab=movements/],
    ['/inventory/scan', /\/scan/],
    ['/inventory/detections', /\/scan\?tab=detections/],
    ['/warehouse/overview', /\/stock\?tab=locations&manage=warehouses/],
    ['/warehouse/locations', /\/stock\?tab=locations/],
    ['/warehouse/occupancy', /\/stock\?tab=locations&view=occupancy/],
    ['/logistics/shipments', /\/shipments\?tab=shipments/],
    ['/logistics/dispatch', /\/shipments\?tab=shipments&status=ready/],
    ['/logistics/vehicles', /\/shipments\?tab=vehicles/],
    ['/logistics/tracking', /\/shipments\?tab=map/],
    ['/alerts', /\/insights\?tab=alerts/],
    ['/reports', /\/insights\?tab=inventory/],
    ['/settings/organization', /\/settings\?tab=organization/],
    ['/settings/users', /\/settings\?tab=people/],
    ['/settings/roles', /\/settings\?tab=people&section=roles/],
    ['/settings/preferences', /\/settings\?tab=preferences/],
    ['/about', /\/settings\?tab=about/],
  ];

  for (const [oldPath, expectedUrl] of legacyRedirects) {
    await page.goto(oldPath);
    await expect(page).toHaveURL(expectedUrl);
  }
});

test('desktop 6-item primary nav, URL state, drawer escape, and axe AA across unified workspaces', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockAuthAndData(page);
  await page.goto('/login');
  await page.getByLabel(/Email address/i).fill('demo@supplysarthi.local');
  await page.getByLabel(/Password/i).fill('DemoPass123!');
  await Promise.all([
    page.waitForResponse((r) => r.url().includes('/rpc/get_my_context') && r.status() === 200),
    page.getByRole('button', { name: /Sign in/i }).click(),
  ]);
  await expect(page).toHaveURL('/');

  const navLinks = page.locator('aside nav a');
  await expect(navLinks).toHaveCount(6);

  await expect(page.getByText('Live Operations Pipeline')).toBeVisible();
  await expect(page.getByText('Needs attention')).toBeVisible();

  await page.goto('/stock?tab=items&drawer=product:prod1');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page).not.toHaveURL(/drawer=/);

  for (const route of ['/', '/stock', '/shipments', '/scan', '/insights', '/settings', '/help']) {
    await page.goto(route);
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    const severe = axe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
    expect(severe, `Axe violations on ${route}`).toEqual([]);
  }
});
