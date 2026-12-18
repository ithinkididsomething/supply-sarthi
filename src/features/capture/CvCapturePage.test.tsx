import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthContextValue } from '@/app/AuthProvider';
import { CvCapturePage } from '@/features/capture/CvCapturePage';

const authMock: AuthContextValue = {
  session: { access_token: 'fake-jwt-token' } as AuthContextValue['session'],
  user: { id: 'u-1' } as AuthContextValue['user'],
  profile: { id: 'prof-1' } as AuthContextValue['profile'],
  memberships: [],
  pendingInvitations: [],
  disabledMemberships: [],
  activeOrg: {
    id: 'org-1',
    name: 'Alpha Warehouse',
    organization_code: 'alpha',
    created_at: '',
    updated_at: '',
  },
  activeRole: 'inventory_staff',
  contextStatus: 'ready',
  contextError: null,
  setActiveOrgId: vi.fn(),
  refreshAuthContext: vi.fn().mockResolvedValue(undefined),
  retryLoadContext: vi.fn().mockResolvedValue(undefined),
  signOut: vi.fn().mockResolvedValue(undefined),
};

vi.mock('@/app/AuthProvider', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/AuthProvider')>();
  return { ...actual, useAuth: () => authMock };
});

const lookupProductsMock = vi.fn();
const submitScanMock = vi.fn();
const fetchRecentScansMock = vi.fn();

vi.mock('@/features/capture/scanner/supabaseCapture', () => ({
  lookupProductsByBarcodeVariants: (...args: unknown[]) => lookupProductsMock(...args),
  submitOnDeviceScanEvent: (...args: unknown[]) => submitScanMock(...args),
  fetchRecentCvScans: (...args: unknown[]) => fetchRecentScansMock(...args),
}));

vi.mock('@/features/capture/handoff/useDevicePresence', () => ({
  useDevicePresence: () => [],
}));

const createProductMock = vi.fn();
const createBatchMock = vi.fn();

vi.mock('@/services/inventory.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/inventory.service')>();
  return {
    ...actual,
    fetchProducts: vi.fn(async () => ({
      rows: [
        {
          id: 'prod-1',
          organization_id: 'org-1',
          sku: 'SKU-001',
          name: 'Test Atta',
          category: 'grain',
          unit_of_measurement: 'kg',
          barcode: '8901234567890',
          is_active: true,
        },
      ],
      total: 1,
    })),
    fetchBatches: vi.fn(async () => []),
    createProduct: (...args: unknown[]) => createProductMock(...args),
    createBatch: (...args: unknown[]) => createBatchMock(...args),
  };
});

vi.mock('@/services/warehouse.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/warehouse.service')>();
  return {
    ...actual,
    fetchWarehouses: vi.fn(async () => ({
      rows: [
        {
          id: 'wh-1',
          organization_id: 'org-1',
          name: 'Main Depot',
          warehouse_code: 'MD-1',
        },
      ],
      total: 1,
    })),
    fetchLocations: vi.fn(async () => []),
  };
});

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <CvCapturePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('CvCapturePage (on-device, zero server)', () => {
  const originalIsSecureContext = window.isSecureContext;
  const originalMediaDevices = navigator.mediaDevices;
  const originalWorker = globalThis.Worker;
  const originalHidden = Object.getOwnPropertyDescriptor(document, 'hidden');

  beforeEach(() => {
    vi.clearAllMocks();
    fetchRecentScansMock.mockResolvedValue([]);
    lookupProductsMock.mockResolvedValue([]);
    submitScanMock.mockResolvedValue({
      scanId: 'scan-1',
      eventId: 'evt-1',
      status: 'pending_review',
      autoApprove: false,
      corrections: {},
    });
    createProductMock.mockResolvedValue({
      id: 'prod-new',
      organization_id: 'org-1',
      sku: 'SKU-567890',
      name: 'New Pack',
      category: 'General',
      unit_of_measurement: 'unit',
      barcode: '08901234567890',
      is_active: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(window, 'isSecureContext', {
      configurable: true,
      value: originalIsSecureContext,
    });
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: originalMediaDevices,
    });
    globalThis.Worker = originalWorker;
    if (originalHidden) {
      Object.defineProperty(document, 'hidden', originalHidden);
    }
  });

  it('shows single privacy trust line and always-visible manual entry (no OCR/fruit/scale tabs)', () => {
    renderPage();
    expect(screen.getByText('Scanned on your device, no photos uploaded')).toBeInTheDocument();
    expect(screen.getByLabelText('Manual barcode entry (always available)')).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Packaging/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Fruit/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Scale/i })).not.toBeInTheDocument();
  });

  it('shows insecure-context guidance on plain HTTP', () => {
    Object.defineProperty(window, 'isSecureContext', { configurable: true, value: false });
    renderPage();
    expect(
      screen.getByText(
        'Live camera needs HTTPS or localhost. On plain HTTP Wi-Fi, use Take photo or Upload photo instead.',
      ),
    ).toBeInTheDocument();
  });

  it('shows permission-denied error when getUserMedia rejects', async () => {
    const user = userEvent.setup();
    Object.defineProperty(window, 'isSecureContext', { configurable: true, value: true });
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi
          .fn()
          .mockRejectedValue(Object.assign(new Error('denied'), { name: 'NotAllowedError' })),
      },
    });
    renderPage();
    await user.click(screen.getByRole('button', { name: 'Start Live Scanner' }));
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Camera permission denied. Allow camera access in browser settings or upload a photo.',
      ),
    );
  });

  it('stops camera tracks and terminates worker on tab hidden and unmount', async () => {
    const user = userEvent.setup();
    const stopTrack = vi.fn();
    const terminateWorker = vi.fn();

    class FakeWorker {
      onmessage: ((e: MessageEvent) => void) | null = null;
      onerror: ((e: ErrorEvent) => void) | null = null;
      postMessage() {}
      terminate() {
        terminateWorker();
      }
    }

    globalThis.Worker = FakeWorker as unknown as typeof Worker;
    Object.defineProperty(window, 'isSecureContext', { configurable: true, value: true });
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: stopTrack }],
          getVideoTracks: () => [{ stop: stopTrack, getCapabilities: () => ({}) }],
        }),
      },
    });

    const { unmount } = renderPage();
    await user.click(screen.getByRole('button', { name: 'Start Live Scanner' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Stop Scanner' })).toBeInTheDocument(),
    );

    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(stopTrack).toHaveBeenCalledTimes(1);
    expect(terminateWorker).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Start Live Scanner' })).toBeInTheDocument();

    // Restart and verify unmount also releases resources
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    await user.click(screen.getByRole('button', { name: 'Start Live Scanner' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Stop Scanner' })).toBeInTheDocument(),
    );
    unmount();
    expect(stopTrack).toHaveBeenCalledTimes(2);
    expect(terminateWorker).toHaveBeenCalledTimes(2);
  });

  it('handles unknown barcode with prefilled create product flow and GS1 batch extraction', async () => {
    const user = userEvent.setup();
    lookupProductsMock.mockResolvedValue([]);
    renderPage();

    const manual = screen.getByLabelText('Manual barcode entry (always available)');
    await user.type(manual, '(01)08901234567890(17)261231(10)B42');
    await user.click(screen.getByRole('button', { name: 'Look up' }));

    await waitFor(() =>
      expect(screen.getByText('No product with this barcode')).toBeInTheDocument(),
    );
    expect(screen.getByText('GS1 fields detected')).toBeInTheDocument();
    expect(screen.getByLabelText('Batch number')).toHaveValue('B42');
    expect(screen.getByRole('button', { name: 'Use scanned batch: B42' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Create product with this barcode' }));
    await user.type(screen.getByLabelText('Product name'), 'New Pack');
    await user.click(screen.getByRole('button', { name: 'Create product & select' }));
    await waitFor(() => expect(createProductMock).toHaveBeenCalledOnce());
    expect(createProductMock).toHaveBeenCalledWith(
      expect.objectContaining({
        organization_id: 'org-1',
        name: 'New Pack',
        barcode: '08901234567890',
      }),
    );
  });

  it('submits matched scan directly to Supabase cv_scans + ingest-cv-event as pending_review', async () => {
    const user = userEvent.setup();
    lookupProductsMock.mockResolvedValue([
      {
        id: 'prod-1',
        organization_id: 'org-1',
        sku: 'SKU-001',
        name: 'Test Atta',
        category: 'grain',
        unit_of_measurement: 'kg',
        barcode: '8901234567890',
        is_active: true,
      },
    ]);
    renderPage();

    const manual = screen.getByLabelText('Manual barcode entry (always available)');
    await user.type(manual, '8901234567890');
    await user.click(screen.getByRole('button', { name: 'Look up' }));

    await waitFor(() => expect(lookupProductsMock).toHaveBeenCalledOnce());
    await user.click(screen.getByRole('button', { name: 'Submit for review' }));

    await waitFor(() => expect(submitScanMock).toHaveBeenCalledOnce());
    expect(submitScanMock).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        profileId: 'prof-1',
        productId: 'prod-1',
        warehouseId: 'wh-1',
        confirmedBarcode: '8901234567890',
        direction: 'inbound',
        quantity: 1,
      }),
    );
    await waitFor(() =>
      expect(screen.getByText('Queued for Manager Approval')).toBeInTheDocument(),
    );
  });

  it('supports drag-over visual state and rejects non-image drops', async () => {
    const { fireEvent } = await import('@testing-library/react');
    renderPage();

    const dropzone = screen.getByRole('button', { name: 'Drop a barcode or label image here' });
    fireEvent.dragOver(dropzone);
    expect(screen.getByText('Release image to scan')).toBeInTheDocument();

    fireEvent.dragLeave(dropzone);
    expect(screen.getByText('Drop a barcode or label image here')).toBeInTheDocument();

    const textFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    fireEvent.drop(dropzone, { dataTransfer: { files: [textFile] } });
    expect(screen.getByText('Please drop an image file (PNG, JPG, WebP).')).toBeInTheDocument();
  });
});
