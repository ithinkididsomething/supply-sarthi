import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthContextValue } from '@/app/AuthProvider';
import { CvCapturePage } from '@/features/capture/CvCapturePage';
import { type AnalyzeResponse, CvApiError } from '@/services/cv.service';

const authMock: AuthContextValue = {
  session: { access_token: 'fake-jwt-token' } as AuthContextValue['session'],
  user: { id: 'u-1' } as AuthContextValue['user'],
  profile: null,
  memberships: [],
  activeOrg: {
    id: 'org-1',
    name: 'Alpha Warehouse',
    organization_code: 'alpha',
    created_at: '',
    updated_at: '',
  },
  activeRole: 'inventory_staff',
  isLoading: false,
  setActiveOrgId: vi.fn(),
  refreshAuthContext: vi.fn().mockResolvedValue(undefined),
  signOut: vi.fn().mockResolvedValue(undefined),
};

vi.mock('@/app/AuthProvider', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/AuthProvider')>();
  return { ...actual, useAuth: () => authMock };
});

const fetchCvHealthMock = vi.fn();
const analyzeCvImagesMock = vi.fn();
const confirmCvScanMock = vi.fn();
const fetchCvScansMock = vi.fn();
const fetchCorrectionMetricsMock = vi.fn();
const recomputeExpiryStatusesMock = vi.fn();

vi.mock('@/services/cv.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/cv.service')>();
  return {
    ...actual,
    fetchCvHealth: (...args: unknown[]) => fetchCvHealthMock(...args),
    analyzeCvImages: (...args: unknown[]) => analyzeCvImagesMock(...args),
    confirmCvScan: (...args: unknown[]) => confirmCvScanMock(...args),
    fetchCvScans: (...args: unknown[]) => fetchCvScansMock(...args),
    fetchCorrectionMetrics: (...args: unknown[]) => fetchCorrectionMetricsMock(...args),
    recomputeExpiryStatuses: (...args: unknown[]) => recomputeExpiryStatusesMock(...args),
  };
});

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
    createBatch: vi.fn(),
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
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <CvCapturePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('CvCapturePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-preview');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    fetchCvHealthMock.mockResolvedValue({
      status: 'ok',
      service: 'supply-sarthi-cv-service',
      version: '0.1.0',
      environment: 'local',
      confidence_threshold: 0.85,
      expiring_soon_days: 7,
      auto_approve: false,
      vlm_fallback_enabled: false,
      supported_scan_types: ['barcode', 'packaging', 'scale', 'fruit'],
    });
    fetchCvScansMock.mockResolvedValue([]);
    fetchCorrectionMetricsMock.mockResolvedValue({
      total_scans: 0,
      flagged_count: 0,
      flagged_rate: 0,
      corrected_scan_count: 0,
      correction_rate: 0,
      corrections_by_field: {},
      scans_by_type: {},
    });
  });

  it('shows service online badge and switches modes cleanly', async () => {
    const user = userEvent.setup();
    renderPage();

    await waitFor(() => expect(screen.getByText('CV service online')).toBeInTheDocument());
    expect(screen.getByText('Confidence threshold: 0.85')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Scale (Multi-Frame)' }));
    expect(
      screen.getByText(
        'Tip: upload 3+ frames for steadier scale reading (single frame is flagged for review).',
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Fruit & Ripeness' }));
    expect(screen.getByLabelText('Fruit hint (optional)')).toBeInTheDocument();
  });

  it('renders barcode web suggestion as SUGGESTION ONLY and logs human correction', async () => {
    const user = userEvent.setup();
    const barcodeRes: AnalyzeResponse = {
      scan_id: 'scan-1',
      scan_type: 'barcode',
      storage_path: 'org-1/scan-1.png',
      barcodes: [
        {
          value: '8901234567890',
          format: 'EAN13',
          confidence: 0.8,
          preprocessing_pass: 'clahe',
        },
      ],
      selected_barcode: '8901234567890',
      product_matches: [],
      web_suggestion: {
        source: 'openfoodfacts',
        suggestion_only: true,
        barcode: '8901234567890',
        name: 'Sample Biscuit',
        brand: 'Demo Brand',
        quantity_label: '100 g',
        categories: null,
        confidence: 0.7,
      },
      packaging: null,
      cross_check: null,
      scale: null,
      fruit_ripeness: null,
      field_confidences: { barcode: 0.8, product_match: 0.0, web_suggestion: 0.7 },
      confidence_gate: {
        threshold: 0.85,
        overall_confidence: 0.0,
        low_confidence_flag: true,
        flagged_fields: ['barcode', 'product_match', 'web_suggestion'],
        reasons: ['no_org_product_match', 'low_confidence_fields'],
      },
      low_confidence_flag: true,
      needs_human_confirmation: true,
      auto_approve: false,
      confidence_threshold: 0.85,
    };
    analyzeCvImagesMock.mockResolvedValue(barcodeRes);
    confirmCvScanMock.mockResolvedValue({
      scan_id: 'scan-1',
      cv_event: {
        deduplicated: false,
        id: 'evt-1',
        status: 'pending_review',
        low_confidence_flag: true,
        auto_approve: false,
      },
      user_corrections: {
        barcode: { suggested: '8901234567890', confirmed: '8901234567899' },
      },
      auto_approve: false,
    });

    const { container } = renderPage();
    const fileInput = container.querySelector('input[type="file"]:not([capture])');
    expect(fileInput).not.toBeNull();
    const file = new File(['fake'], 'barcode.png', { type: 'image/png' });
    await user.upload(fileInput as HTMLInputElement, file);

    await user.click(screen.getByRole('button', { name: 'Analyze image' }));
    await waitFor(() => expect(screen.getByText('SUGGESTION ONLY')).toBeInTheDocument());
    expect(screen.getByText('Sample Biscuit')).toBeInTheDocument();
    expect(screen.getByText('Needs Review (0%)')).toBeInTheDocument();

    // Human selects product and corrects barcode
    await user.selectOptions(screen.getByLabelText('Select product'), 'prod-1');
    const barcodeInput = screen.getByLabelText('Confirmed barcode');
    await user.clear(barcodeInput);
    await user.type(barcodeInput, '8901234567899');

    await user.click(screen.getByRole('button', { name: 'Submit to Pending Review' }));
    await waitFor(() => expect(confirmCvScanMock).toHaveBeenCalledOnce());
    expect(confirmCvScanMock).toHaveBeenCalledWith('fake-jwt-token', 'scan-1', {
      organization_id: 'org-1',
      product_id: 'prod-1',
      warehouse_id: 'wh-1',
      quantity: 1,
      direction: 'inbound',
      batch_id: null,
      location_id: null,
      confirmed_barcode: '8901234567899',
      confirmed_fields: {},
      notes: '',
    });
    await waitFor(() => expect(screen.getByText('Queued for Manager Approval')).toBeInTheDocument());
  });

  it('labels fruit shelf-life strictly as ESTIMATE and surfaces CV API errors safely', async () => {
    const user = userEvent.setup();
    const fruitRes: AnalyzeResponse = {
      scan_id: 'scan-2',
      scan_type: 'fruit',
      storage_path: 'org-1/scan-2.png',
      barcodes: [],
      selected_barcode: null,
      product_matches: [],
      web_suggestion: null,
      packaging: null,
      cross_check: null,
      scale: null,
      fruit_ripeness: {
        fruit: 'banana',
        ripeness: 'ripe',
        fruit_confidence: 0.78,
        ripeness_confidence: 0.75,
        estimated_shelf_life_days: 3,
        estimated_expiry_date: '2026-12-19',
        is_estimate: true,
        estimate_notice: 'Estimated shelf life only.',
        model_name: 'hsv_baseline_heuristic',
        field_confidences: { fruit: 0.78, ripeness: 0.75 },
      },
      field_confidences: { fruit: 0.78, ripeness: 0.75 },
      confidence_gate: {
        threshold: 0.85,
        overall_confidence: 0.75,
        low_confidence_flag: true,
        flagged_fields: ['fruit', 'ripeness'],
        reasons: ['estimate_only'],
      },
      low_confidence_flag: true,
      needs_human_confirmation: true,
      auto_approve: false,
      confidence_threshold: 0.85,
    };
    analyzeCvImagesMock
      .mockResolvedValueOnce(fruitRes)
      .mockRejectedValueOnce(new CvApiError('external', 'Upstream CV service unavailable.'));

    const { container } = renderPage();
    await user.click(screen.getByRole('tab', { name: 'Fruit & Ripeness' }));
    const fileInput = container.querySelector('input[type="file"]:not([capture])');
    await user.upload(fileInput as HTMLInputElement, new File(['x'], 'banana.png', { type: 'image/png' }));
    await user.click(screen.getByRole('button', { name: 'Analyze image' }));

    await waitFor(() => expect(screen.getByText('ESTIMATE')).toBeInTheDocument());
    expect(screen.getByText('hsv_baseline_heuristic')).toBeInTheDocument();

    // Error state on second analyze
    await user.click(screen.getByRole('button', { name: 'Analyze image' }));
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('Upstream CV service unavailable.'),
    );
  });
});
