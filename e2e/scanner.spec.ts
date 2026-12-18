import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const COMPOSITE_FIXTURE = path.resolve(
  import.meta.dirname,
  '../src/features/capture/scanner/__fixtures__/composite_4symbols.png',
);
const LOCAL_SAMPLE = path.resolve(
  import.meta.dirname,
  '../cv_service/local_samples/sample_4symbols.png',
);

const ORG_ID = '11111111-1111-1111-1111-111111111111';
const USER_ID = '22222222-2222-2222-2222-222222222222';
const PROFILE_ID = '33333333-3333-3333-3333-333333333333';
const PROD_ID = '44444444-4444-4444-4444-444444444444';
const WH_ID = '55555555-5555-5555-5555-555555555555';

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
    JSON.stringify({ sub: USER_ID, email: 'staff@demo.local', role: 'authenticated', exp }),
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
      email: 'staff@demo.local',
      app_metadata: { provider: 'email' },
      user_metadata: {},
      created_at: '2026-01-01T00:00:00Z',
    },
  });
}

async function setupMockedScanPage(page: Page, baseURL: string | undefined, sampleB64: string) {
  const projectRef = readSupabaseProjectRef();
  const state = {
    blockExternalAndApi: false,
    decodeRequests: [] as string[],
  };

  await page.addInitScript(
    ({ b64, storageKey, sessionJson }) => {
      window.localStorage.setItem(storageKey, sessionJson);

      const trackState = { stoppedCount: 0, totalTracks: 0 };
      (window as unknown as { __scannerTrackState: typeof trackState }).__scannerTrackState =
        trackState;
      Object.defineProperty(window, 'isSecureContext', { configurable: true, value: true });

      const fakeGetUserMedia = async (): Promise<MediaStream> => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('Failed to load fixture into simulated camera'));
        });
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 290;
        canvas.height = img.naturalHeight || 179;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0);

        const stream = canvas.captureStream(10);
        const timer = window.setInterval(() => {
          ctx.drawImage(img, 0, 0);
        }, 100);

        for (const track of stream.getTracks()) {
          trackState.totalTracks += 1;
          const origStop = track.stop.bind(track);
          track.stop = () => {
            window.clearInterval(timer);
            trackState.stoppedCount += 1;
            origStop();
          };
        }
        return stream;
      };

      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: { getUserMedia: fakeGetUserMedia },
      });
    },
    {
      b64: sampleB64,
      storageKey: `sb-${projectRef}-auth-token`,
      sessionJson: makeFakeSessionJson(),
    },
  );

  await page.route('**/*', async (route) => {
    const url = route.request().url();
    const isLocalApp = baseURL ? url.startsWith(baseURL) : url.startsWith('http://127.0.0.1');

    if (url.startsWith('data:') || url.startsWith('blob:')) {
      await route.continue();
      return;
    }

    if (state.blockExternalAndApi) {
      if (!isLocalApp || url.includes('/cv-api')) {
        state.decodeRequests.push(url);
        await route.abort();
        return;
      }
      await route.continue();
      return;
    }

    if (isLocalApp) {
      if (url.includes('/cv-api')) {
        state.decodeRequests.push(url);
        await route.abort();
        return;
      }
      await route.continue();
      return;
    }

    // Mock initial Supabase auth/org/inventory shell strictly so page mounts without cloud
    if (url.includes('/auth/v1/user')) {
      await route.fulfill({
        json: {
          id: USER_ID,
          aud: 'authenticated',
          role: 'authenticated',
          email: 'staff@demo.local',
        },
      });
      return;
    }
    if (url.includes('/rest/v1/rpc/get_my_context')) {
      await route.fulfill({
        json: {
          profile: {
            id: PROFILE_ID,
            auth_user_id: USER_ID,
            full_name: 'Demo Staff',
            email: 'staff@demo.local',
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
    if (url.includes('/rest/v1/profiles')) {
      await route.fulfill({
        json: {
          id: PROFILE_ID,
          auth_user_id: USER_ID,
          full_name: 'Demo Staff',
          email: 'staff@demo.local',
        },
      });
      return;
    }
    if (url.includes('/rest/v1/memberships')) {
      await route.fulfill({
        json: [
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
            barcode: '12345678',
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
    if (
      url.includes('/rest/v1/batches') ||
      url.includes('/rest/v1/locations') ||
      url.includes('/rest/v1/cv_scans')
    ) {
      await route.fulfill({ json: [] });
      return;
    }
    await route.abort();
  });

  await page.goto('/inventory/scan?cv_debug=1');
  await expect(page.getByRole('heading', { name: /Barcode & 2D Scanner/i })).toBeVisible({
    timeout: 10_000,
  });
  return state;
}

test.use({ channel: 'chrome' });

test.describe('On-device barcode scanner (zero server, simulated camera, offline)', () => {

  test('upload photo decodes all 4 symbols with external/API network blocked', async ({
    page,
    baseURL,
  }) => {
    const samplePath = existsSync(LOCAL_SAMPLE) ? LOCAL_SAMPLE : COMPOSITE_FIXTURE;
    const sampleB64 = readFileSync(samplePath).toString('base64');
    const state = await setupMockedScanPage(page, baseURL, sampleB64);
    await page.waitForLoadState('networkidle');

    state.blockExternalAndApi = true;
    state.decodeRequests.length = 0;

    const uploadInput = page.locator('input[type="file"]:not([capture])');
    await uploadInput.setInputFiles(samplePath);

    await expect(page.getByRole('button', { name: /Code128/ })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('button', { name: /QRCode/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /DataMatrix/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /PDF417/ })).toBeVisible();

    const cvOrCloud = state.decodeRequests.filter((u) => !u.includes('/rest/v1/products'));
    console.log(
      '[scanner-e2e] Upload fixture:',
      samplePath === LOCAL_SAMPLE ? 'local sample_4symbols.png' : 'composite_4symbols.png',
      '| blocked non-lookup requests:',
      cvOrCloud,
    );
    expect(cvOrCloud).toEqual([]);
  });

  test('simulated live camera decodes all 4 symbols offline and stops tracks on hidden + leave', async ({
    page,
    baseURL,
  }) => {
    const samplePath = existsSync(LOCAL_SAMPLE) ? LOCAL_SAMPLE : COMPOSITE_FIXTURE;
    const sampleB64 = readFileSync(samplePath).toString('base64');
    const state = await setupMockedScanPage(page, baseURL, sampleB64);
    await page.waitForLoadState('networkidle');

    state.blockExternalAndApi = true;
    state.decodeRequests.length = 0;

    const tOpen = Date.now();
    await page.getByRole('button', { name: 'Start Live Scanner' }).click();
    await expect(page.getByRole('button', { name: /Code128/ })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('button', { name: /QRCode/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /DataMatrix/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /PDF417/ })).toBeVisible();
    const openToDecodeMs = Date.now() - tOpen;

    const cvOrCloud = state.decodeRequests.filter((u) => !u.includes('/rest/v1/products'));
    console.log(
      `[scanner-e2e] Live camera-open to 4-symbol decode: ${openToDecodeMs} ms | blocked non-lookup requests:`,
      cvOrCloud,
    );
    expect(cvOrCloud).toEqual([]);

    // Verify camera tracks stop when tab becomes hidden
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(page.getByRole('button', { name: 'Start Live Scanner' })).toBeVisible();

    const afterHidden = await page.evaluate(
      () =>
        (
          window as unknown as {
            __scannerTrackState: { stoppedCount: number; totalTracks: number };
          }
        ).__scannerTrackState,
    );
    console.log('[scanner-e2e] Track lifecycle after hidden:', afterHidden);
    expect(afterHidden.totalTracks).toBeGreaterThan(0);
    expect(afterHidden.stoppedCount).toBe(afterHidden.totalTracks);

    // Restart and verify navigating away also stops tracks
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    });
    await page.getByRole('button', { name: 'Start Live Scanner' }).click();
    await expect(page.getByRole('button', { name: 'Stop Scanner' })).toBeVisible();

    // Navigate away inside SPA so unmount cleanup runs while keeping window counter intact
    await page.getByRole('link', { name: 'Stock' }).click();
    await expect(page).toHaveURL(/\/stock/);
    const afterLeave = await page.evaluate(
      () =>
        (
          window as unknown as {
            __scannerTrackState: { stoppedCount: number; totalTracks: number };
          }
        ).__scannerTrackState,
    );
    console.log('[scanner-e2e] Track lifecycle after page leave:', afterLeave);
    expect(afterLeave.totalTracks).toBeGreaterThan(afterHidden.totalTracks);
    expect(afterLeave.stoppedCount).toBe(afterLeave.totalTracks);
  });
});
