import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function enterViaDemoLogin(page: Page) {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login/);
  await page.getByRole('button', { name: 'Demo login' }).click();
  await expect(page).toHaveURL('/');
}

test('switches Light, Dark, and Horizon themes across desktop and mobile without errors or overflow', async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => consoleErrors.push(err.message));

  await page.setViewportSize({ width: 1280, height: 800 });
  await enterViaDemoLogin(page);

  // Cycle header toggle: Light -> Dark -> Horizon
  const themeBtn = page.locator('header button[aria-label*="Switch to"]');
  await expect(themeBtn).toBeVisible();
  await themeBtn.click(); // -> dark
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await themeBtn.click(); // -> horizon
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'horizon');
  await expect
    .poll(() =>
      page.evaluate(() => getComputedStyle(document.body).backgroundColor),
    )
    .toBe('rgb(250, 248, 245)');

  // Verify persistence before first paint on reload
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'horizon');

  // Check WCAG AA on Horizon desktop home
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const severe = axe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
  expect(severe).toEqual([]);

  // Check main screens on desktop
  for (const route of ['/', '/stock', '/shipments', '/scan', '/insights', '/settings?tab=preferences']) {
    await page.goto(route);
    await page.waitForLoadState('networkidle');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  }

  // Verify mobile width across all 3 themes
  await page.setViewportSize({ width: 390, height: 844 });
  for (const targetTheme of ['light', 'dark', 'horizon'] as const) {
    await page.goto('/settings?tab=preferences');
    const radioName = targetTheme === 'light' ? 'Light' : targetTheme === 'dark' ? 'Dark' : 'Horizon';
    await page.getByRole('radio', { name: radioName }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', targetTheme);
    await page.goto('/');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  }

  expect(consoleErrors).toEqual([]);
});
