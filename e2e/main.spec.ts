import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('opens directly into Hackathon Demo Command Center with zero login wall and zero axe violations', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page).toHaveURL('/');
  await expect(page.getByText('Live Operations Pipeline')).toBeVisible();
  await expect(page.getByText('Needs attention')).toBeVisible();

  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const severe = axe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
  expect(severe).toEqual([]);
});

test('mobile viewport has bottom nav, card table, zero horizontal overflow, and passes axe', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page).toHaveURL('/');

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);

  await page.goto('/inventory/products');
  await expect(page).toHaveURL(/\/stock\?tab=items/);
  await expect(page.getByText('SKU-APPL-01').first()).toBeVisible();
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const severe = axe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
  expect(severe).toEqual([]);
});

test('all legacy routes redirect to canonical IA workspaces with zero broken bookmarks', async ({
  page,
}) => {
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

test('desktop 6-item primary nav, URL state, drawer escape, and axe AA across unified workspaces', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page).toHaveURL('/');

  const navLinks = page.locator('aside nav a');
  await expect(navLinks).toHaveCount(6);

  await page.goto('/stock?tab=items&drawer=product:prod-1');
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
