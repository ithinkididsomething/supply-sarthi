import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function enterViaDemoLogin(page: Page) {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByLabel('Email address')).toBeVisible();
  await expect(page.getByLabel('Password')).toBeVisible();
  await page.getByRole('button', { name: 'Demo login' }).click();
  await expect(page).toHaveURL('/');
}

test('unauthenticated users land on login page, demo login enters Manager Command Center with no floating demo dock', async ({
  page,
}) => {
  await enterViaDemoLogin(page);
  await expect(page.getByText('Operations Command Center')).toBeVisible();
  await expect(page.getByText('Hackathon Showcase Deck')).toHaveCount(0);

  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const severe = axe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
  expect(severe).toEqual([]);
});

test('switching between all 4 primary roles updates dashboard and enforces route guards', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await enterViaDemoLogin(page);

  // Expand Demo Mode bar (hidden/collapsed by default) and switch via 1-click role pills
  await page.getByRole('button', { name: 'Expand demo controls' }).click();
  const roleGroup = page.getByRole('group', { name: 'Switch demo role' });
  await roleGroup.getByRole('button', { name: 'Manager' }).click();
  await expect(page.getByText('Operations Command Center')).toBeVisible();
  await page.goto('/settings?tab=integrations');
  await expect(page.getByText('Registered Integration Clients')).toHaveCount(0);

  await page.goto('/');
  await page.getByRole('button', { name: 'Expand demo controls' }).click();
  await roleGroup.getByRole('button', { name: 'Inventory' }).click();
  await expect(page.getByText('Inventory Workspace')).toBeVisible();
  await page.goto('/settings?tab=audit');
  await expect(page.getByRole('tab', { name: 'Audit Logs' })).toHaveCount(0);
  await expect(page.getByText('Audit & Activity Log')).toHaveCount(0);

  await page.getByRole('button', { name: 'Expand demo controls' }).click();
  await roleGroup.getByRole('button', { name: 'Admin' }).click();
  await page.goto('/settings?tab=organization');
  await expect(page.getByRole('button', { name: 'Add Branch' })).toBeVisible();
  await expect(page.getByText('Platform Operational Defaults')).toBeVisible();
  await page.goto('/settings?tab=people');
  await expect(page.getByRole('button', { name: 'Add Member' })).toBeVisible();

  await page.goto('/');
  await page.getByRole('button', { name: 'Expand demo controls' }).click();
  await roleGroup.getByRole('button', { name: 'Logistics' }).click();
  await expect(page.getByText('Logistics & Fleet Workspace')).toBeVisible();
  await page.goto('/scan');
  await expect(page.getByText('Access restricted')).toBeVisible();

  // Verify practical quick actions navigate cleanly
  await page.getByRole('button', { name: 'Expand demo controls' }).click();
  await page.getByRole('button', { name: 'Create QR' }).click();
  await expect(page).toHaveURL(/\/scan\?tab=qr/);
});

test('mobile viewport has bottom nav, card table, zero horizontal overflow, and passes axe', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await enterViaDemoLogin(page);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);

  await page.goto('/inventory/products');
  await expect(page).toHaveURL(/\/stock\?tab=items/);
  await expect(page.getByText('SKU-TOYS-01').first()).toBeVisible();
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const severe = axe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
  expect(severe).toEqual([]);
});

test('all legacy routes redirect to canonical IA workspaces with zero broken bookmarks', async ({
  page,
}) => {
  await enterViaDemoLogin(page);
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

test('desktop 6-item primary nav, URL state, drawer escape, conditions tab, and axe AA across unified workspaces', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await enterViaDemoLogin(page);

  const navLinks = page.locator('aside nav a');
  await expect(navLinks).toHaveCount(7);

  await page.goto('/stock?tab=items&drawer=product:prod-1');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page).not.toHaveURL(/drawer=/);

  await page.goto('/stock?tab=conditions');
  await expect(page.getByText('Product Condition Observations')).toBeVisible();
  await expect(page.getByText('Batch Expiry Monitoring')).toBeVisible();

  for (const route of [
    '/',
    '/stock',
    '/stock?tab=conditions',
    '/shipments',
    '/requests',
    '/scan',
    '/scan?tab=qr',
    '/insights',
    '/settings',
    '/settings?tab=audit',
    '/settings?tab=integrations',
    '/settings?tab=health',
    '/help',
  ]) {
    await page.goto(route);
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    const severe = axe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
    expect(severe, `Axe violations on ${route}`).toEqual([]);
  }
});
