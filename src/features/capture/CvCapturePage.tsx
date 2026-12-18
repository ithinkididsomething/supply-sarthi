import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  FolderOpen,
  RefreshCw,
  ScanBarcode,
  Scale,
  Sparkles,
  Trash2,
  Video,
  VideoOff,
} from 'lucide-react';
import { type ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { PageHeader } from '@/components/navigation/PageHeader';
import { formatDateTime } from '@/lib/utils/formatters';
import {
  type AnalyzeResponse,
  analyzeCvImages,
  type ConfirmScanResponse,
  confirmCvScan,
  CvApiError,
  cvQueryKeys,
  type CvScanType,
  fetchCorrectionMetrics,
  fetchCvHealth,
  fetchCvScans,
  recomputeExpiryStatuses,
  type RecomputeExpiryResponse,
} from '@/services/cv.service';
import { integrationKeys } from '@/services/integrations.service';
import {
  createBatch,
  fetchBatches,
  fetchProducts,
  inventoryKeys,
} from '@/services/inventory.service';
import { fetchLocations, fetchWarehouses, warehouseKeys } from '@/services/warehouse.service';

const SCAN_MODES: readonly CvScanType[] = ['barcode', 'packaging', 'scale', 'fruit'];
const FRUIT_OPTIONS = ['banana', 'apple', 'tomato', 'mango', 'orange'] as const;
const UNIT_OPTIONS = ['kg', 'g'] as const;

function formatOptionPair(primary: string, secondary: string): string {
  return `${primary} (${secondary})`;
}

function formatLocationLabel(code: string, name: string): string {
  return `${code} - ${name}`;
}

function formatBarcodeChip(value: string, format: string, confidence: number): string {
  return `${value} (${format}, ${formatPct(confidence)})`;
}

function formatExpiryBreakdown(res: RecomputeExpiryResponse): string {
  const okCount = res.counts.ok ?? 0;
  const soonCount = res.counts.expiring_soon ?? 0;
  const expiredCount = res.counts.expired ?? 0;
  return `ok: ${okCount} | expiring_soon: ${soonCount} | expired: ${expiredCount} | skipped: ${res.skipped_no_expiry}`;
}

const MODE_ICONS = {
  barcode: ScanBarcode,
  packaging: RefreshCw,
  scale: Scale,
  fruit: Sparkles,
} as const;

function formatPct(value: number | undefined): string {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return '-';
  }
  return `${Math.round(value * 100)}%`;
}

function errorTextFromUnknown(err: unknown, fallback: string): string {
  if (err instanceof CvApiError) {
    return err.message;
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return fallback;
}

export function CvCapturePage() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const { activeOrg, session } = useAuth();
  const orgId = activeOrg?.id ?? '';
  const accessToken = session?.access_token ?? '';

  const [mode, setMode] = useState<CvScanType>('barcode');
  const [files, setFiles] = useState<File[]>([]);
  const [barcodeHint, setBarcodeHint] = useState('');
  const [fruitHint, setFruitHint] = useState('');
  const [unitHint, setUnitHint] = useState<'kg' | 'g'>('kg');

  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null);
  const [confirmResult, setConfirmResult] = useState<ConfirmScanResponse | null>(null);
  const [expiryResult, setExpiryResult] = useState<RecomputeExpiryResponse | null>(null);
  const [uiError, setUiError] = useState<string | null>(null);
  const [batchCreatedMsg, setBatchCreatedMsg] = useState<string | null>(null);

  // Human confirmation & correction state
  const [productId, setProductId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [direction, setDirection] = useState<'inbound' | 'outbound'>('inbound');
  const [confirmedBarcode, setConfirmedBarcode] = useState('');
  const [confirmedName, setConfirmedName] = useState('');
  const [confirmedBatch, setConfirmedBatch] = useState('');
  const [confirmedWeight, setConfirmedWeight] = useState('');
  const [confirmedFruit, setConfirmedFruit] = useState('');
  const [confirmedRipeness, setConfirmedRipeness] = useState('');
  const [notes, setNotes] = useState('');

  // Optional HTTPS/localhost live camera preview
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const canUseLiveCamera =
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia);

  const previews = useMemo(
    () =>
      files.map((file, idx) => ({
        key: `${file.name}-${file.size}-${idx}`,
        name: file.name,
        url: typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : '',
      })),
    [files],
  );

  useEffect(() => {
    return () => {
      for (const item of previews) {
        if (item.url && typeof URL.revokeObjectURL === 'function') {
          URL.revokeObjectURL(item.url);
        }
      }
    };
  }, [previews]);

  const stopCamera = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const startCamera = async () => {
    if (!canUseLiveCamera) {
      setUiError(t('cvCapture.cameraUnavailable'));
      return;
    }
    try {
      setUiError(null);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      setUiError(t('cvCapture.cameraUnavailable'));
      stopCamera();
    }
  };

  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [cameraActive]);

  const captureCameraFrame = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          return;
        }
        const frame = new File([blob], `frame-${Date.now()}.jpg`, { type: 'image/jpeg' });
        setFiles((prev) => (mode === 'scale' ? [...prev, frame].slice(0, 10) : [frame]));
        setAnalysis(null);
        setConfirmResult(null);
        if (mode !== 'scale') {
          stopCamera();
        }
      },
      'image/jpeg',
      0.92,
    );
  };

  // Queries
  const healthQuery = useQuery({
    queryKey: cvQueryKeys.health,
    queryFn: fetchCvHealth,
    retry: false,
    refetchInterval: 30_000,
  });

  const productsQuery = useQuery({
    queryKey: inventoryKeys.products(orgId, 1, ''),
    queryFn: () => fetchProducts(orgId, 1, 100),
    enabled: Boolean(orgId),
  });

  const warehousesQuery = useQuery({
    queryKey: warehouseKeys.list(orgId, 1, ''),
    queryFn: () => fetchWarehouses(orgId, 1, 100),
    enabled: Boolean(orgId),
  });

  const whRows = warehousesQuery.data?.rows ?? [];
  const effectiveWarehouseId =
    warehouseId || (whRows.length === 1 && whRows[0] ? whRows[0].id : '');

  const batchesQuery = useQuery({
    queryKey: inventoryKeys.batches(orgId, productId || undefined),
    queryFn: () => fetchBatches(orgId, productId || undefined),
    enabled: Boolean(orgId),
  });

  const locationsQuery = useQuery({
    queryKey: warehouseKeys.locations(orgId, effectiveWarehouseId || undefined),
    queryFn: () => fetchLocations(orgId, effectiveWarehouseId || undefined),
    enabled: Boolean(orgId && effectiveWarehouseId),
  });

  const scansQuery = useQuery({
    queryKey: cvQueryKeys.scans(orgId),
    queryFn: () => fetchCvScans(accessToken, orgId, 10),
    enabled: Boolean(orgId && accessToken),
    retry: false,
  });

  const metricsQuery = useQuery({
    queryKey: cvQueryKeys.metrics(orgId),
    queryFn: () => fetchCorrectionMetrics(accessToken, orgId),
    enabled: Boolean(orgId && accessToken),
    retry: false,
  });

  const handleModeChange = (nextMode: CvScanType) => {
    setMode(nextMode);
    setFiles([]);
    setAnalysis(null);
    setConfirmResult(null);
    setUiError(null);
    setBatchCreatedMsg(null);
    stopCamera();
  };

  const handleFilePick = (event: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (picked.length === 0) {
      return;
    }
    setUiError(null);
    setConfirmResult(null);
    setAnalysis(null);
    setBatchCreatedMsg(null);
    setFiles((prev) => {
      if (mode === 'scale') {
        return [...prev, ...picked].slice(0, 10);
      }
      const first = picked[0];
      return first ? [first] : [];
    });
  };

  const populateFormFromAnalysis = (res: AnalyzeResponse) => {
    setConfirmedBarcode(res.selected_barcode ?? '');
    setConfirmedName(res.packaging?.product_name ?? res.web_suggestion?.name ?? '');
    setConfirmedBatch(res.packaging?.batch_number ?? '');
    setConfirmedWeight(
      res.scale?.weight_kg !== null && res.scale?.weight_kg !== undefined
        ? String(res.scale.weight_kg)
        : '',
    );
    setConfirmedFruit(res.fruit_ripeness?.fruit ?? '');
    setConfirmedRipeness(res.fruit_ripeness?.ripeness ?? '');

    if (res.product_matches.length === 1 && res.product_matches[0]) {
      setProductId(res.product_matches[0].id);
    }
    if (res.scan_type === 'scale' && res.scale?.weight_kg && res.scale.weight_kg > 0) {
      setQuantity(String(res.scale.weight_kg));
    }
  };

  const analyzeMutation = useMutation({
    mutationFn: () => {
      if (!accessToken) {
        throw new CvApiError('auth', t('cvCapture.signInRequired'));
      }
      if (files.length === 0) {
        throw new CvApiError('validation', t('cvCapture.noImageSelected'));
      }
      return analyzeCvImages({
        accessToken,
        organizationId: orgId,
        scanType: mode,
        files,
        barcodeHint: mode === 'packaging' ? barcodeHint : undefined,
        fruitHint: mode === 'fruit' ? fruitHint : undefined,
        unitHint: mode === 'scale' ? unitHint : undefined,
      });
    },
    onSuccess: (res) => {
      setUiError(null);
      setConfirmResult(null);
      setBatchCreatedMsg(null);
      setAnalysis(res);
      populateFormFromAnalysis(res);
      void queryClient.invalidateQueries({ queryKey: cvQueryKeys.scans(orgId) });
      void queryClient.invalidateQueries({ queryKey: cvQueryKeys.metrics(orgId) });
    },
    onError: (err) => {
      setUiError(errorTextFromUnknown(err, t('errors.external')));
    },
  });

  const createBatchMutation = useMutation({
    mutationFn: () => {
      if (!orgId || !productId || !confirmedBatch.trim()) {
        throw new CvApiError('validation', t('cvCapture.selectRequiredFields'));
      }
      // Never populate a real batch expiry from a fruit ripeness heuristic estimate.
      const realMfg = analysis?.packaging?.mfg_date ?? null;
      const realExpiry = analysis?.packaging?.expiry_date ?? null;
      return createBatch({
        organization_id: orgId,
        product_id: productId,
        batch_number: confirmedBatch.trim(),
        manufacturing_date: realMfg,
        expiry_date: realExpiry,
      });
    },
    onSuccess: (batch) => {
      setBatchId(batch.id);
      setBatchCreatedMsg(t('cvCapture.batchCreated'));
      setUiError(null);
      void queryClient.invalidateQueries({ queryKey: inventoryKeys.batches(orgId, productId) });
    },
    onError: (err) => {
      setUiError(errorTextFromUnknown(err, t('errors.database')));
    },
  });

  const confirmMutation = useMutation({
    mutationFn: () => {
      if (!analysis) {
        throw new CvApiError('validation', t('cvCapture.noImageSelected'));
      }
      if (!accessToken) {
        throw new CvApiError('auth', t('cvCapture.signInRequired'));
      }
      const qty = Number(quantity);
      if (!productId || !effectiveWarehouseId || !Number.isFinite(qty) || qty <= 0) {
        throw new CvApiError('validation', t('cvCapture.selectRequiredFields'));
      }

      const confirmedFields: Record<string, unknown> = {};
      if (mode === 'packaging') {
        if (confirmedName.trim()) confirmedFields.product_name = confirmedName.trim();
        if (confirmedBatch.trim()) confirmedFields.batch_number = confirmedBatch.trim();
      } else if (mode === 'scale') {
        const w = Number(confirmedWeight);
        if (Number.isFinite(w) && w > 0) confirmedFields.weight_kg = w;
      } else if (mode === 'fruit') {
        if (confirmedFruit.trim()) confirmedFields.fruit = confirmedFruit.trim();
        if (confirmedRipeness.trim()) confirmedFields.ripeness = confirmedRipeness.trim();
      }

      return confirmCvScan(accessToken, analysis.scan_id, {
        organization_id: orgId,
        product_id: productId,
        warehouse_id: effectiveWarehouseId,
        quantity: qty,
        direction,
        batch_id: batchId || null,
        location_id: locationId || null,
        confirmed_barcode: confirmedBarcode.trim() || null,
        confirmed_fields: confirmedFields,
        notes: notes.trim(),
      });
    },
    onSuccess: (res) => {
      setUiError(null);
      setConfirmResult(res);
      void queryClient.invalidateQueries({ queryKey: integrationKeys.all });
      void queryClient.invalidateQueries({ queryKey: cvQueryKeys.scans(orgId) });
      void queryClient.invalidateQueries({ queryKey: cvQueryKeys.metrics(orgId) });
    },
    onError: (err) => {
      setUiError(errorTextFromUnknown(err, t('errors.external')));
    },
  });

  const expiryMutation = useMutation({
    mutationFn: () => {
      if (!accessToken) {
        throw new CvApiError('auth', t('cvCapture.signInRequired'));
      }
      return recomputeExpiryStatuses(accessToken, orgId);
    },
    onSuccess: (res) => {
      setUiError(null);
      setExpiryResult(res);
      void queryClient.invalidateQueries({ queryKey: integrationKeys.expiry(orgId) });
    },
    onError: (err) => {
      setUiError(errorTextFromUnknown(err, t('errors.external')));
    },
  });

  const thresholdLabel = healthQuery.data
    ? `${t('cvCapture.thresholdLabel')}: ${healthQuery.data.confidence_threshold}`
    : `${t('cvCapture.thresholdLabel')}: 0.85`;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('cvCapture.title')}
        description={t('cvCapture.description')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              status={healthQuery.isSuccess ? 'healthy' : 'critical'}
              label={
                healthQuery.isSuccess
                  ? t('cvCapture.serviceOnline')
                  : t('cvCapture.serviceOffline')
              }
            />
            <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-text-muted)]">
              {thresholdLabel}
            </span>
          </div>
        }
      />

      {uiError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-[var(--color-critical-border)] bg-[var(--color-critical-bg)] px-3.5 py-2.5 text-sm text-[var(--color-critical)]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{uiError}</span>
        </div>
      ) : null}

      {/* Mode Selector */}
      <div
        role="tablist"
        aria-label={t('cvCapture.scanType')}
        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        {SCAN_MODES.map((m) => {
          const Icon = MODE_ICONS[m];
          const active = mode === m;
          return (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleModeChange(m)}
              className={
                active
                  ? 'flex min-h-12 items-center justify-center gap-2 rounded-lg border border-[var(--color-primary)] bg-[var(--color-primary)] px-3 py-2.5 text-sm font-medium text-white shadow-sm'
                  : 'flex min-h-12 items-center justify-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]'
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t(`cvCapture.modes.${m}`)}</span>
            </button>
          );
        })}
      </div>

      {/* Capture Panel */}
      <section className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-sm sm:p-6">
        <div className="space-y-4">
          {mode === 'packaging' ? (
            <div className="max-w-sm">
              <label
                htmlFor="cv-barcode-hint"
                className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]"
              >
                {t('cvCapture.barcodeHintLabel')}
              </label>
              <input
                id="cv-barcode-hint"
                type="text"
                value={barcodeHint}
                onChange={(e) => setBarcodeHint(e.target.value)}
                className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
              />
            </div>
          ) : null}

          {mode === 'scale' ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div>
                <label
                  htmlFor="cv-unit-hint"
                  className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]"
                >
                  {t('cvCapture.unitHintLabel')}
                </label>
                <select
                  id="cv-unit-hint"
                  value={unitHint}
                  onChange={(e) => setUnitHint(e.target.value === 'g' ? 'g' : 'kg')}
                  className="h-10 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                >
                  {UNIT_OPTIONS.map((unit) => (
                    <option key={unit} value={unit}>
                      {unit}
                    </option>
                  ))}
                </select>
              </div>
              <p className="rounded-md border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] px-3 py-2 text-xs text-[var(--color-warning)]">
                {t('cvCapture.singleFrameHint')}
              </p>
            </div>
          ) : null}

          {mode === 'fruit' ? (
            <div className="max-w-xs">
              <label
                htmlFor="cv-fruit-hint"
                className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]"
              >
                {t('cvCapture.fruitHintLabel')}
              </label>
              <select
                id="cv-fruit-hint"
                value={fruitHint}
                onChange={(e) => setFruitHint(e.target.value)}
                className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
              >
                <option value="">{t('cvCapture.autoDetect')}</option>
                {FRUIT_OPTIONS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {/* Hidden native inputs: camera capture works over plain HTTP on mobile */}
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            multiple={mode === 'scale'}
            className="hidden"
            onChange={handleFilePick}
          />
          <input
            ref={uploadInputRef}
            type="file"
            accept="image/*"
            multiple={mode === 'scale'}
            className="hidden"
            onChange={handleFilePick}
          />

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="inline-flex min-h-11 items-center gap-2 rounded-md bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--color-primary-hover)]"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              {t('cvCapture.capturePhoto')}
            </button>
            <button
              type="button"
              onClick={() => uploadInputRef.current?.click()}
              className="inline-flex min-h-11 items-center gap-2 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-4 py-2 text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
            >
              <FolderOpen className="h-4 w-4" aria-hidden="true" />
              {t('cvCapture.uploadPhoto')}
            </button>
            {canUseLiveCamera ? (
              <button
                type="button"
                onClick={cameraActive ? stopCamera : () => void startCamera()}
                className="inline-flex min-h-11 items-center gap-2 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-4 py-2 text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
              >
                {cameraActive ? (
                  <VideoOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Video className="h-4 w-4" aria-hidden="true" />
                )}
                {cameraActive ? t('cvCapture.stopCamera') : t('cvCapture.cameraPreview')}
              </button>
            ) : (
              <p className="self-center text-xs text-[var(--color-text-muted)]">
                {t('cvCapture.cameraUnavailable')}
              </p>
            )}
            {files.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setFiles([]);
                  setAnalysis(null);
                  setConfirmResult(null);
                }}
                className="inline-flex min-h-11 items-center gap-2 rounded-md border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)]"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                {t('cvCapture.clearImages')}
              </button>
            ) : null}
          </div>

          {cameraActive ? (
            <div className="space-y-2 rounded-lg border border-[var(--color-border)] bg-slate-950 p-3">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="max-h-72 w-full rounded object-contain"
              />
              <button
                type="button"
                onClick={captureCameraFrame}
                className="inline-flex min-h-10 items-center gap-2 rounded-md bg-white px-4 py-2 text-sm font-medium text-slate-900"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                {t('cvCapture.captureFrame')}
              </button>
            </div>
          ) : null}

          {previews.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {previews.map((item) => (
                <div
                  key={item.key}
                  className="overflow-hidden rounded-md border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-1.5"
                >
                  {item.url ? (
                    <img
                      src={item.url}
                      alt={item.name}
                      className="h-28 w-full rounded object-cover"
                    />
                  ) : null}
                  <p className="mt-1 truncate text-xs text-[var(--color-text-muted)]">{item.name}</p>
                </div>
              ))}
            </div>
          ) : null}

          <div className="sticky bottom-16 z-[var(--z-sticky)] rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/95 p-2.5 shadow-[var(--shadow-md)] backdrop-blur-sm sm:static sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none">
            <button
              type="button"
              disabled={files.length === 0 || analyzeMutation.isPending}
              onClick={() => {
                navigator.vibrate?.(40);
                analyzeMutation.mutate();
              }}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[var(--color-primary)] px-5 py-3 text-sm font-semibold text-white hover:bg-[var(--color-primary-hover)] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {analyzeMutation.isPending ? t('cvCapture.analyzing') : t('cvCapture.analyze')}
            </button>
          </div>
        </div>
      </section>

      {/* Analysis Results */}
      {analysis ? (
        <section className="space-y-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-[var(--color-text)]">
              {t(`cvCapture.modes.${analysis.scan_type}`)}
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                status={analysis.low_confidence_flag ? 'pending' : 'healthy'}
                label={
                  analysis.low_confidence_flag
                    ? `${t('cvCapture.needsReview')} (${formatPct(analysis.confidence_gate.overall_confidence)})`
                    : `${t('cvCapture.confident')} (${formatPct(analysis.confidence_gate.overall_confidence)})`
                }
              />
            </div>
          </div>

          {analysis.confidence_gate.reasons.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-[var(--color-text-muted)]">
                {t('cvCapture.gateReasons')}
              </span>
              {analysis.confidence_gate.reasons.map((reason) => (
                <span
                  key={reason}
                  className="rounded-full border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] px-2 py-0.5 text-xs text-[var(--color-warning)]"
                >
                  {reason}
                </span>
              ))}
            </div>
          ) : null}

          {/* Barcode result details */}
          {analysis.scan_type === 'barcode' ? (
            <div className="space-y-3">
              {analysis.barcodes.length === 0 ? (
                <p className="rounded-md border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] px-3 py-2 text-sm text-[var(--color-warning)]">
                  {t('cvCapture.noBarcodeFound')}
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {analysis.barcodes.map((bc) => (
                    <span
                      key={`${bc.value}-${bc.format}`}
                      className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-3 py-1.5 font-mono text-sm"
                    >
                      {formatBarcodeChip(bc.value, bc.format, bc.confidence)}
                    </span>
                  ))}
                </div>
              )}

              {analysis.product_matches.length > 1 ? (
                <p className="rounded-md border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] px-3 py-2 text-sm text-[var(--color-warning)]">
                  {t('cvCapture.duplicateBarcode')}
                </p>
              ) : null}

              {analysis.web_suggestion ? (
                <div className="rounded-md border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge
                      status="pending"
                      label={t('cvCapture.webSuggestionBadge')}
                    />
                    <span className="font-semibold text-[var(--color-text)]">
                      {analysis.web_suggestion.name ?? analysis.web_suggestion.barcode}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--color-warning)]">
                    {t('cvCapture.webSuggestionNotice')}
                  </p>
                  {analysis.web_suggestion.brand ? (
                    <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                      {formatOptionPair(t('cvCapture.brand'), analysis.web_suggestion.brand)}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Packaging OCR details */}
          {analysis.packaging ? (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div className="rounded-md border border-[var(--color-border)] p-3">
                  <p className="text-xs text-[var(--color-text-muted)]">
                    {t('cvCapture.productNameLabel')}
                  </p>
                  <p className="mt-0.5 text-sm font-medium">
                    {analysis.packaging.product_name ?? '-'}
                  </p>
                </div>
                <div className="rounded-md border border-[var(--color-border)] p-3">
                  <p className="text-xs text-[var(--color-text-muted)]">
                    {t('cvCapture.netWeightLabel')}
                  </p>
                  <p className="mt-0.5 text-sm font-medium">
                    {analysis.packaging.net_weight
                      ? `${analysis.packaging.net_weight.raw} (${analysis.packaging.net_weight.normalized_value} ${analysis.packaging.net_weight.normalized_unit})`
                      : '-'}
                  </p>
                </div>
                <div className="rounded-md border border-[var(--color-border)] p-3">
                  <p className="text-xs text-[var(--color-text-muted)]">
                    {t('cvCapture.batchNumberLabel')}
                  </p>
                  <p className="mt-0.5 text-sm font-medium">
                    {analysis.packaging.batch_number ?? '-'}
                  </p>
                </div>
                <div className="rounded-md border border-[var(--color-border)] p-3">
                  <p className="text-xs text-[var(--color-text-muted)]">
                    {t('cvCapture.mfgDateLabel')}
                  </p>
                  <p className="mt-0.5 text-sm font-medium">
                    {analysis.packaging.mfg_date ?? '-'}
                  </p>
                </div>
                <div className="rounded-md border border-[var(--color-border)] p-3">
                  <p className="text-xs text-[var(--color-text-muted)]">
                    {t('cvCapture.expiryDateLabel')}
                  </p>
                  <p className="mt-0.5 text-sm font-medium">
                    {analysis.packaging.expiry_date ?? '-'}
                  </p>
                </div>
              </div>

              {analysis.packaging.net_weight ? (
                <p className="rounded-md border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] px-3 py-2 text-xs text-[var(--color-warning)]">
                  {t('cvCapture.packSizeWarning')}
                </p>
              ) : null}

              {analysis.packaging.expiry_derived_from_best_before ? (
                <p className="rounded-md border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] px-3 py-2 text-xs text-[var(--color-warning)]">
                  {t('cvCapture.derivedExpiryNotice')}
                </p>
              ) : null}

              {analysis.cross_check?.mismatch_warning ? (
                <p className="rounded-md border border-[var(--color-critical-border)] bg-[var(--color-critical-bg)] px-3 py-2 text-xs text-[var(--color-critical)]">
                  {formatOptionPair(
                    t('cvCapture.barcodeOcrMismatch'),
                    formatOptionPair(
                      t('cvCapture.similarity'),
                      formatPct(analysis.cross_check.name_similarity ?? undefined),
                    ),
                  )}
                </p>
              ) : null}
            </div>
          ) : null}

          {/* Scale details */}
          {analysis.scale ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs text-[var(--color-text-muted)]">
                  {t('cvCapture.confirmedWeight')}
                </p>
                <p className="mt-0.5 text-lg font-semibold">
                  {analysis.scale.weight_kg !== null ? `${analysis.scale.weight_kg} kg` : '-'}
                </p>
              </div>
              <div className="rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs text-[var(--color-text-muted)]">
                  {t('cvCapture.framesAgreed')}
                </p>
                <p className="mt-0.5 text-lg font-semibold">
                  {[analysis.scale.agreed_frames, analysis.scale.total_frames].join(' / ')}
                </p>
              </div>
              <div className="rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs text-[var(--color-text-muted)]">
                  {t('cvCapture.rawReading')}
                </p>
                <p className="mt-0.5 font-mono text-sm font-medium">
                  {analysis.scale.raw_text ?? '-'}
                </p>
              </div>
            </div>
          ) : null}

          {/* Fruit & ripeness details */}
          {analysis.fruit_ripeness ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status="pending" label={t('cvCapture.estimateBadge')} />
                <span className="text-xs text-[var(--color-warning)]">
                  {t('cvCapture.estimateNotice')}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-md border border-[var(--color-border)] p-3">
                  <p className="text-xs text-[var(--color-text-muted)]">
                    {t('cvCapture.confirmedFruit')}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold capitalize">
                    {analysis.fruit_ripeness.fruit}
                  </p>
                </div>
                <div className="rounded-md border border-[var(--color-border)] p-3">
                  <p className="text-xs text-[var(--color-text-muted)]">
                    {t('cvCapture.confirmedRipeness')}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold capitalize">
                    {analysis.fruit_ripeness.ripeness}
                  </p>
                </div>
                <div className="rounded-md border border-[var(--color-border)] p-3">
                  <p className="text-xs text-[var(--color-text-muted)]">
                    {t('cvCapture.shelfLifeDays')}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold">
                    {analysis.fruit_ripeness.estimated_shelf_life_days !== null
                      ? String(analysis.fruit_ripeness.estimated_shelf_life_days)
                      : '-'}
                  </p>
                </div>
                <div className="rounded-md border border-[var(--color-border)] p-3">
                  <p className="text-xs text-[var(--color-text-muted)]">
                    {t('cvCapture.modelLabel')}
                  </p>
                  <p className="mt-0.5 font-mono text-xs">{analysis.fruit_ripeness.model_name}</p>
                </div>
              </div>
            </div>
          ) : null}

          {/* Human confirmation & correction form */}
          <div className="border-t border-[var(--color-border)] pt-4">
            <h4 className="mb-3 text-sm font-semibold text-[var(--color-text)]">
              {t('cvCapture.confirmSectionTitle')}
            </h4>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label
                  htmlFor="cv-product"
                  className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]"
                >
                  {t('cvCapture.selectProduct')}
                </label>
                <select
                  id="cv-product"
                  value={productId}
                  onChange={(e) => {
                    setProductId(e.target.value);
                    setBatchId('');
                  }}
                  className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                >
                  <option value="">{t('cvCapture.selectProduct')}</option>
                  {(productsQuery.data?.rows ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {formatOptionPair(p.name, p.sku)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="cv-warehouse"
                  className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]"
                >
                  {t('cvCapture.selectWarehouse')}
                </label>
                <select
                  id="cv-warehouse"
                  value={effectiveWarehouseId}
                  onChange={(e) => {
                    setWarehouseId(e.target.value);
                    setLocationId('');
                  }}
                  className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                >
                  <option value="">{t('cvCapture.selectWarehouse')}</option>
                  {(warehousesQuery.data?.rows ?? []).map((w) => (
                    <option key={w.id} value={w.id}>
                      {formatOptionPair(w.name, w.warehouse_code)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="cv-batch"
                  className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]"
                >
                  {t('cvCapture.selectBatch')}
                </label>
                <select
                  id="cv-batch"
                  value={batchId}
                  onChange={(e) => setBatchId(e.target.value)}
                  className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                >
                  <option value="">{t('cvCapture.selectBatch')}</option>
                  {(batchesQuery.data ?? []).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.expiry_date ? `${b.batch_number} (${b.expiry_date})` : b.batch_number}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="cv-location"
                  className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]"
                >
                  {t('cvCapture.selectLocation')}
                </label>
                <select
                  id="cv-location"
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                >
                  <option value="">{t('cvCapture.selectLocation')}</option>
                  {(locationsQuery.data ?? []).map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {formatLocationLabel(loc.location_code, loc.location_name)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="cv-qty"
                  className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]"
                >
                  {t('inventory.quantity')}
                </label>
                <input
                  id="cv-qty"
                  type="number"
                  min="0.001"
                  step="any"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="cv-direction"
                  className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]"
                >
                  {t('integrations.direction')}
                </label>
                <select
                  id="cv-direction"
                  value={direction}
                  onChange={(e) =>
                    setDirection(e.target.value === 'outbound' ? 'outbound' : 'inbound')
                  }
                  className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                >
                  <option value="inbound">{t('cvCapture.inbound')}</option>
                  <option value="outbound">{t('cvCapture.outbound')}</option>
                </select>
              </div>

              {mode === 'barcode' || mode === 'packaging' ? (
                <div>
                  <label
                    htmlFor="cv-confirmed-barcode"
                    className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]"
                  >
                    {t('cvCapture.confirmedBarcode')}
                  </label>
                  <input
                    id="cv-confirmed-barcode"
                    type="text"
                    value={confirmedBarcode}
                    onChange={(e) => setConfirmedBarcode(e.target.value)}
                    className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                  />
                </div>
              ) : null}

              {mode === 'packaging' ? (
                <>
                  <div>
                    <label
                      htmlFor="cv-confirmed-name"
                      className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]"
                    >
                      {t('cvCapture.confirmedName')}
                    </label>
                    <input
                      id="cv-confirmed-name"
                      type="text"
                      value={confirmedName}
                      onChange={(e) => setConfirmedName(e.target.value)}
                      className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cv-confirmed-batch"
                      className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]"
                    >
                      {t('cvCapture.confirmedBatch')}
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="cv-confirmed-batch"
                        type="text"
                        value={confirmedBatch}
                        onChange={(e) => setConfirmedBatch(e.target.value)}
                        className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                      />
                      <button
                        type="button"
                        disabled={!productId || !confirmedBatch.trim() || createBatchMutation.isPending}
                        onClick={() => createBatchMutation.mutate()}
                        className="shrink-0 rounded-md border border-[var(--color-border-strong)] px-2.5 text-xs font-medium hover:bg-[var(--color-surface-muted)] disabled:opacity-50"
                      >
                        {t('cvCapture.quickAddBatch')}
                      </button>
                    </div>
                  </div>
                </>
              ) : null}

              {mode === 'scale' ? (
                <div>
                  <label
                    htmlFor="cv-confirmed-weight"
                    className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]"
                  >
                    {t('cvCapture.confirmedWeight')}
                  </label>
                  <input
                    id="cv-confirmed-weight"
                    type="number"
                    min="0"
                    step="any"
                    value={confirmedWeight}
                    onChange={(e) => setConfirmedWeight(e.target.value)}
                    className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                  />
                </div>
              ) : null}

              {mode === 'fruit' ? (
                <>
                  <div>
                    <label
                      htmlFor="cv-confirmed-fruit"
                      className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]"
                    >
                      {t('cvCapture.confirmedFruit')}
                    </label>
                    <input
                      id="cv-confirmed-fruit"
                      type="text"
                      value={confirmedFruit}
                      onChange={(e) => setConfirmedFruit(e.target.value)}
                      className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cv-confirmed-ripeness"
                      className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]"
                    >
                      {t('cvCapture.confirmedRipeness')}
                    </label>
                    <input
                      id="cv-confirmed-ripeness"
                      type="text"
                      value={confirmedRipeness}
                      onChange={(e) => setConfirmedRipeness(e.target.value)}
                      className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                    />
                  </div>
                </>
              ) : null}

              <div className="sm:col-span-2 lg:col-span-3">
                <label
                  htmlFor="cv-notes"
                  className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]"
                >
                  {t('cvCapture.notes')}
                </label>
                <input
                  id="cv-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                />
              </div>
            </div>

            {batchCreatedMsg ? (
              <p className="mt-2 text-xs font-medium text-[var(--color-success)]">
                {batchCreatedMsg}
              </p>
            ) : null}

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={confirmMutation.isPending}
                onClick={() => confirmMutation.mutate()}
                className="inline-flex min-h-11 items-center gap-2 rounded-md bg-[var(--color-primary)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-50"
              >
                {confirmMutation.isPending
                  ? t('cvCapture.submitting')
                  : t('cvCapture.submitPendingReview')}
              </button>
            </div>

            {confirmResult ? (
              <div
                role="status"
                className="mt-4 rounded-md border border-[var(--color-success-border)] bg-[var(--color-success-bg)] p-3 text-sm text-[var(--color-success)]"
              >
                <div className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t('cvCapture.submittedTitle')}</span>
                </div>
                <p className="mt-1 text-xs">{t('cvCapture.submittedNotice')}</p>
                <Link
                  to="/inventory/detections"
                  className="mt-2 inline-block text-xs font-semibold underline"
                >
                  {t('cvCapture.openDetections')}
                </Link>
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* Bottom Cards: Expiry Engine & Recent Scans */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-sm sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--color-text)]">
                <Clock className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
                {t('cvCapture.expiryEngineTitle')}
              </h3>
              <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                {t('cvCapture.expiryEngineDescription')}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={expiryMutation.isPending || !orgId}
            onClick={() => expiryMutation.mutate()}
            className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-md border border-[var(--color-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--color-primary)] hover:bg-[var(--color-surface-muted)] disabled:opacity-50"
          >
            {expiryMutation.isPending ? t('cvCapture.recomputing') : t('cvCapture.recomputeExpiry')}
          </button>

          {expiryResult ? (
            <div className="mt-3 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-3 text-xs">
              <p className="font-medium text-[var(--color-text)]">
                {formatOptionPair(
                  t('cvCapture.expiryUpdated'),
                  [expiryResult.updated_count, expiryResult.total_batches].join(' / '),
                )}
              </p>
              <p className="mt-1 text-[var(--color-text-muted)]">
                {formatExpiryBreakdown(expiryResult)}
              </p>
            </div>
          ) : null}
        </section>

        <section className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-sm sm:p-5">
          <h3 className="text-sm font-semibold text-[var(--color-text)]">
            {t('cvCapture.recentScansTitle')}
          </h3>
          {metricsQuery.data ? (
            <div className="mt-2 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-2">
                <p className="text-xs text-[var(--color-text-muted)]">
                  {t('cvCapture.totalScans')}
                </p>
                <p className="text-base font-semibold">{metricsQuery.data.total_scans}</p>
              </div>
              <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-2">
                <p className="text-xs text-[var(--color-text-muted)]">
                  {t('cvCapture.flaggedScans')}
                </p>
                <p className="text-base font-semibold">{metricsQuery.data.flagged_count}</p>
              </div>
              <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-2">
                <p className="text-xs text-[var(--color-text-muted)]">
                  {t('cvCapture.correctedScans')}
                </p>
                <p className="text-base font-semibold">{metricsQuery.data.corrected_scan_count}</p>
              </div>
            </div>
          ) : null}

          <div className="mt-3 space-y-2">
            {(scansQuery.data ?? []).length === 0 ? (
              <p className="text-xs text-[var(--color-text-muted)]">{t('cvCapture.noScansYet')}</p>
            ) : (
              (scansQuery.data ?? []).slice(0, 5).map((scan) => (
                <div
                  key={scan.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-[var(--color-border)] px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold capitalize">{scan.scan_type}</span>
                    <span className="ml-2 text-[var(--color-text-muted)]">
                      {formatDateTime(scan.created_at, i18n.language)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[var(--color-text-muted)]">
                      {formatOptionPair(
                        t('cvCapture.corrections'),
                        String(Object.keys(scan.user_corrections ?? {}).length),
                      )}
                    </span>
                    <StatusBadge
                      status={scan.low_confidence_flag ? 'pending' : 'healthy'}
                      label={
                        scan.low_confidence_flag
                          ? t('cvCapture.needsReview')
                          : t('cvCapture.confident')
                      }
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
