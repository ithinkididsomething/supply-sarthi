import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';

const ORG_ID = '11111111-1111-1111-1111-111111111111';
const USER_ID = '22222222-2222-2222-2222-222222222222';
const PROFILE_ID = '33333333-3333-3333-3333-333333333333';
const PROD_ID = '44444444-4444-4444-4444-444444444444';
const WH_ID = '55555555-5555-5555-5555-555555555555';
const HANDOFF_ID = '66666666-6666-6666-6666-666666666666';

function readSupabaseProjectRef(): string {
  const envUrl = process.env.VITE_SUPABASE_URL;
  if (envUrl) {
    return new URL(envUrl).hostname.split('.')[0] ?? 'mock';
  }
  for (const rel of ['../.env.local', '../.env']) {
    const envPath = path.resolve(import.meta.dirname, rel);
    if (existsSync(envPath)) {
      const content = readFileSync(envPath, 'utf8');
      const line = content.split(/\r?\n/).find((l) => l.startsWith('VITE_SUPABASE_URL='));
      if (line) {
        const val = line
          .slice('VITE_SUPABASE_URL='.length)
          .trim()
          .replace(/^["']|["']$/g, '');
        return new URL(val).hostname.split('.')[0] ?? 'mock';
      }
    }
  }
  return '127';
}

function makeFakeSessionJson(): string {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({ sub: USER_ID, email: 'inventory@alpha.local', role: 'authenticated', exp }),
  ).toString('base64url');
  return JSON.stringify({
    access_token: `${header}.${payload}.mock`,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: exp,
    refresh_token: 'mock-refresh-token',
    user: {
      id: USER_ID,
      aud: 'authenticated',
      role: 'authenticated',
      email: 'inventory@alpha.local',
      app_metadata: { provider: 'email' },
      user_metadata: {},
      created_at: '2026-01-01T00:00:00Z',
    },
  });
}

async function setupContextRoutes(
  context: BrowserContext,
  baseURL: string | undefined,
  sharedStore: {
    handoff: Record<string, unknown> | null;
    eventsCreated: string[];
  },
  deviceId: string,
) {
  const projectRef = readSupabaseProjectRef();

  await context.addInitScript(
    ({ storageKey, sessionJson, devId }) => {
      window.localStorage.setItem(storageKey, sessionJson);
      window.localStorage.setItem('supply_sarthi_device_id', devId);
    },
    {
      storageKey: `sb-${projectRef}-auth-token`,
      sessionJson: makeFakeSessionJson(),
      devId: deviceId,
    },
  );

  await context.route('**/*', async (route) => {
    const req = route.request();
    const url = req.url();
    const isLocalApp = baseURL ? url.startsWith(baseURL) : url.startsWith('http://127.0.0.1');
    if (isLocalApp || url.startsWith('data:') || url.startsWith('blob:')) {
      await route.continue();
      return;
    }

    if (url.includes('/rest/v1/rpc/get_my_context')) {
      await route.fulfill({
        json: {
          profile: {
            id: PROFILE_ID,
            auth_user_id: USER_ID,
            full_name: 'Inventory Staff',
            email: 'inventory@alpha.local',
          },
          memberships: [
            {
              id: 'mem-1',
              organization_id: ORG_ID,
              user_id: PROFILE_ID,
              role: 'inventory_staff',
              status: 'active',
              organization: {
                id: ORG_ID,
                name: 'Alpha Warehouse',
                organization_code: 'alpha',
                created_at: '2026-01-01T00:00:00Z',
                updated_at: '2026-01-01T00:00:00Z',
              },
            },
          ],
          pending_invitations: [],
          disabled_memberships: [],
        },
      });
      return;
    }

    if (url.includes('/rest/v1/products')) {
      await route.fulfill({
        json: [
          {
            id: PROD_ID,
            organization_id: ORG_ID,
            sku: 'SKU-1',
            name: 'Demo Pack',
            category: 'General',
            unit_of_measurement: 'unit',
            barcode: '8901234567890',
            is_active: true,
          },
        ],
      });
      return;
    }

    if (url.includes('/rest/v1/warehouses')) {
      await route.fulfill({
        json: [{ id: WH_ID, organization_id: ORG_ID, name: 'Main Depot', warehouse_code: 'MD-1' }],
      });
      return;
    }

    if (url.includes('/rest/v1/rpc/create_scan_handoff')) {
      const body = JSON.parse(req.postData() ?? '{}') as Record<string, unknown>;
      sharedStore.handoff = {
        id: HANDOFF_ID,
        organization_id: ORG_ID,
        created_by: PROFILE_ID,
        source_device_id: body.p_source_device,
        target_device_ids: body.p_target_devices ?? [],
        barcode: body.p_barcode,
        format: body.p_format ?? 'EAN13',
        gs1: body.p_gs1 ?? null,
        matched_product_ids: body.p_matched_product_ids ?? [],
        draft: {},
        draft_version: 0,
        status: 'pending',
        claimed_by_device: null,
        completed_by_device: null,
        resulting_scan_id: null,
        expires_at: new Date(Date.now() + 600_000).toISOString(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      await route.fulfill({ json: sharedStore.handoff });
      return;
    }

    if (url.includes('/rest/v1/scan_handoffs')) {
      await route.fulfill({ json: sharedStore.handoff });
      return;
    }

    if (url.includes('/rest/v1/rpc/update_scan_handoff_draft')) {
      const body = JSON.parse(req.postData() ?? '{}') as {
        p_draft: Record<string, unknown>;
        p_expected_version: number;
      };
      if (sharedStore.handoff && sharedStore.handoff.draft_version === body.p_expected_version) {
        sharedStore.handoff = {
          ...sharedStore.handoff,
          draft: body.p_draft,
          draft_version: Number(sharedStore.handoff.draft_version) + 1,
        };
        await route.fulfill({ json: sharedStore.handoff });
        return;
      }
      await route.fulfill({
        status: 409,
        json: { code: '40001', message: 'version_conflict' },
      });
      return;
    }

    if (url.includes('/rest/v1/rpc/claim_scan_handoff')) {
      const body = JSON.parse(req.postData() ?? '{}') as { p_device_id: string };
      if (!sharedStore.handoff || sharedStore.handoff.status === 'completed') {
        await route.fulfill({
          status: 400,
          json: { code: 'P0001', message: 'already_completed: handoff was already completed' },
        });
        return;
      }
      sharedStore.handoff = {
        ...sharedStore.handoff,
        status: 'claimed',
        claimed_by_device: body.p_device_id,
      };
      await route.fulfill({ json: sharedStore.handoff });
      return;
    }

    if (url.includes('/rest/v1/rpc/complete_scan_handoff')) {
      const body = JSON.parse(req.postData() ?? '{}') as { p_device_id: string };
      if (!sharedStore.handoff || sharedStore.handoff.status === 'completed') {
        await route.fulfill({
          status: 400,
          json: { code: 'P0001', message: 'already_completed: handoff was already completed' },
        });
        return;
      }
      sharedStore.handoff = {
        ...sharedStore.handoff,
        status: 'completed',
        completed_by_device: body.p_device_id,
      };
      await route.fulfill({ json: sharedStore.handoff });
      return;
    }

    if (url.includes('/functions/v1/ingest-cv-event')) {
      const body = JSON.parse(req.postData() ?? '{}') as { event_id?: string };
      if (body.event_id && !sharedStore.eventsCreated.includes(body.event_id)) {
        sharedStore.eventsCreated.push(body.event_id);
      }
      await route.fulfill({ json: { id: 'cv-ev-1', status: 'pending_review' } });
      return;
    }

    if (url.includes('/rest/v1/cv_scans')) {
      if (req.method() === 'POST' || req.method() === 'PATCH') {
        await route.fulfill({ status: 201, json: {} });
        return;
      }
      await route.fulfill({ json: [] });
      return;
    }

    if (
      url.includes('/rest/v1/batches') ||
      url.includes('/rest/v1/locations') ||
      url.includes('/rest/v1/cv_events')
    ) {
      await route.fulfill({ json: [] });
      return;
    }

    await route.abort();
  });
}

async function openScanPage(page: Page) {
  await page.goto('/scan');
  await expect(page.getByRole('heading', { name: /Barcode & 2D Scanner/i })).toBeVisible({
    timeout: 10_000,
  });
}

test.use({ channel: 'chrome' });

test.describe('Cross-device scan handoff (two contexts, same user)', () => {
  test('desktop hydrates handoff and prevents duplicate submit after completion', async ({
    browser,
    baseURL,
  }) => {
    const sharedStore = {
      handoff: {
        id: HANDOFF_ID,
        organization_id: ORG_ID,
        created_by: PROFILE_ID,
        source_device_id: 'phone-device-1',
        target_device_ids: ['desktop-device-1'],
        barcode: '8901234567890',
        format: 'EAN13',
        gs1: null,
        matched_product_ids: [PROD_ID],
        draft: { quantity: '7', notes: 'From phone' },
        draft_version: 1,
        status: 'pending',
        claimed_by_device: null,
        completed_by_device: null,
        resulting_scan_id: null,
        expires_at: new Date(Date.now() + 600_000).toISOString(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      } as Record<string, unknown>,
      eventsCreated: [] as string[],
    };

    const phoneCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const desktopCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });

    try {
      await setupContextRoutes(phoneCtx, baseURL, sharedStore, 'phone-device-1');
      await setupContextRoutes(desktopCtx, baseURL, sharedStore, 'desktop-device-1');

      const phonePage = await phoneCtx.newPage();
      const desktopPage = await desktopCtx.newPage();

      await openScanPage(phonePage);
      await desktopPage.goto(`/scan?handoff=${HANDOFF_ID}`);
      await expect(desktopPage.getByText(/Live sync with other device/i)).toBeVisible({
        timeout: 10_000,
      });

      await expect(desktopPage.locator('#cv-manual-barcode')).toHaveValue('8901234567890');
      await expect(desktopPage.locator('#cv-qty')).toHaveValue('7');
      await expect(desktopPage.locator('#cv-notes')).toHaveValue('From phone');

      // Desktop submits first and wins
      await desktopPage.getByRole('button', { name: /Submit to Pending Review/i }).click();
      await expect(desktopPage.getByText(/Queued for Manager Approval/i)).toBeVisible({
        timeout: 10_000,
      });

      // Phone opening the same completed handoff sees Saved from notice and writes zero duplicate events
      await phonePage.goto(`/scan?handoff=${HANDOFF_ID}`);
      await expect(phonePage.getByText(/Saved from/i)).toBeVisible({ timeout: 10_000 });
      expect(sharedStore.eventsCreated).toEqual([HANDOFF_ID]);
    } finally {
      await phoneCtx.close();
      await desktopCtx.close();
    }
  });
});
