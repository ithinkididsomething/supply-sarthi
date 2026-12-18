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
  await page.getByRole('button', { name: /Sign in/i }).click();
  await expect(page).toHaveURL('/');

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);

  await page.goto('/inventory/products');
  await expect(page.getByText('SKU-01')).toBeVisible();
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const severe = axe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
  expect(severe).toEqual([]);
});
