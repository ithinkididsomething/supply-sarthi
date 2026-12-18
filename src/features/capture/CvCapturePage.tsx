import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronDown,
  Flashlight,
  FlashlightOff,
  FolderOpen,
  Lock,
  Minus,
  PauseCircle,
  Plus,
  ScanLine,
  Search,
  Smartphone,
  Trash2,
  Upload,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { type ChangeEvent, type DragEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { useWarehouseScope } from '@/app/WarehouseScopeProvider';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { PageHeader } from '@/components/navigation/PageHeader';
import { useToast } from '@/components/ui/Toast';
import { Tooltip } from '@/components/ui/Tooltip';
import { hasPermission } from '@/lib/permissions';
import { parseSupplySarthiQr } from '@/lib/qr/productQrSchema';
import { supabase } from '@/lib/supabase/client';
import { cn } from '@/lib/utils/cn';
import { formatDateTime } from '@/lib/utils/formatters';
import { generateOperationId } from '@/lib/validation/inventory';
import { integrationKeys } from '@/services/integrations.service';
import {
  createBatch,
  createProduct,
  fetchBatches,
  fetchProducts,
  inventoryKeys,
  type ProductRow,
  receiveStock,
} from '@/services/inventory.service';
import { fetchLocations, fetchWarehouses, warehouseKeys } from '@/services/warehouse.service';
import { HandoffChooserSheet, type HandoffChoice } from './handoff/HandoffChooserSheet';
import {
  cancelScanHandoff,
  claimScanHandoff,
  completeScanHandoff,
  createScanHandoff,
  fetchScanHandoff,
  formatDeviceLabelFromRow,
  isAlreadyCompletedError,
  isHandoffExpired,
  isVersionConflictError,
  type DeviceInfo,
  type ScanHandoffDraft,
  type ScanHandoffRow,
  updateScanHandoffDraft,
} from './handoff/handoff.service';
import { useDeviceIdentity } from './handoff/useDeviceIdentity';
import { useDevicePresence } from './handoff/useDevicePresence';
import { ScanOverlay } from './ScanOverlay';
import { ScannerDebugPanel } from './ScannerDebugPanel';
import { parseGs1 } from './scanner/gs1';
import { generateLookupVariants, validateEanUpcCheckDigit } from './scanner/normalize';
import {
  fetchRecentCvScans,
  lookupProductsByBarcodeVariants,
  submitOnDeviceScanEvent,
  type SubmitScanEventResult,
} from './scanner/supabaseCapture';
import type { DecoderFailureReason, ScannerEngineId, ScanSymbol } from './scanner/types';
import { useScanner } from './scanner/useScanner';

function isDebugFlagEnabled(): boolean {
  if (import.meta.env.VITE_CV_SCANNER_DEBUG === 'true') {
    return true;
  }
  if (typeof window !== 'undefined') {
    return new URLSearchParams(window.location.search).get('cv_debug') === '1';
  }
  return false;
}

function formatOptionPair(primary: string, secondary: string): string {
  return `${primary} (${secondary})`;
}

function formatSymbolChip(sym: ScanSymbol): string {
  return `${sym.text} (${sym.format}, ${sym.engine}, ${Math.round(sym.ms)} ms)`;
}

function formatDecodeSummary(engine: string, ms: number): string {
  return `${engine} · ${Math.round(ms)} ms`;
}

function errorMessageFromUnknown(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return fallback;
}

const SCAN_QUERY_KEY = (orgId: string) => ['cv', 'on-device-scans', orgId] as const;
const BARCODE_DEDUPE_MS = 3_000;
const REMOTE_FALLBACK_MS = 15_000;
const DRAFT_MIRROR_DEBOUNCE_MS = 300;
const LAST_WAREHOUSE_KEY = (orgId: string) => `ss_last_warehouse_${orgId}`;

interface BatchScanItem {
  key: string;
  barcode: string;
  format: string;
  engine: ScannerEngineId | 'manual';
  ms: number | null;
  stage: string | null;
  checkDigitValid: boolean | null;
  productId: string;
  productName: string;
  quantity: number;
}

function readLastWarehouseId(orgId: string): string {
  if (!orgId || typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(LAST_WAREHOUSE_KEY(orgId)) ?? '';
  } catch {
    return '';
  }
}

function writeLastWarehouseId(orgId: string, id: string): void {
  if (!orgId || typeof window === 'undefined') return;
  try {
    if (id) {
      window.localStorage.setItem(LAST_WAREHOUSE_KEY(orgId), id);
    } else {
      window.localStorage.removeItem(LAST_WAREHOUSE_KEY(orgId));
    }
  } catch {
    // Ignore storage quota/privacy failures
  }
}

function triggerScanFeedback(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(80);
    }
  } catch {
    // Ignore vibration denial
  }
  try {
    const AudioCtx =
      typeof window !== 'undefined'
        ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
        : undefined;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 880;
      gain.gain.value = 0.06;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.08);
      window.setTimeout(() => {
        void ctx.close().catch(() => undefined);
      }, 150);
    }
  } catch {
    // Audio playback unavailable in headless/muted environments
  }
}

function formatConfidencePercent(engine: ScannerEngineId | 'manual', checkDigitValid: boolean | null): string {
  const score = engine === 'manual' ? 100 : checkDigitValid === false ? 60 : 92;
  return `${score}%`;
}

export interface CvCapturePageProps {
  onQrPayloadDetected?: (raw: string, format: string) => void;
}

export function CvCapturePage({ onQrPayloadDetected }: CvCapturePageProps = {}) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const handoffParamId = searchParams.get('handoff');
  const { activeOrg, activeRole, profile } = useAuth();
  const { warehouseId: scopedWarehouseId } = useWarehouseScope();
  const { pushToast } = useToast();
  const orgId = activeOrg?.id ?? '';
  const profileId = profile?.id ?? null;
  const canCreateHandoff = hasPermission(activeRole, 'detections:ingest');
  const selfDevice = useDeviceIdentity();
  const otherDevices = useDevicePresence(orgId, profileId, selfDevice);
  const showDebug = isDebugFlagEnabled();

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const manualBarcodeRef = useRef<HTMLInputElement | null>(null);
  const productSearchRef = useRef<HTMLInputElement | null>(null);
  const productPickerRef = useRef<HTMLDivElement | null>(null);
  const lastAcceptedScanRef = useRef<{ barcode: string; atMs: number } | null>(null);
  const applyingRemoteDraftRef = useRef(false);
  const draftTimerRef = useRef<number | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isPhoneViewport, setIsPhoneViewport] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 767px)').matches
      : false,
  );
  const [flashSuccess, setFlashSuccess] = useState(false);
  const [lastScanReadout, setLastScanReadout] = useState<{ text: string; format: string } | null>(
    null,
  );
  const [showInlineCreate, setShowInlineCreate] = useState(false);
  const [moreDetailsOpen, setMoreDetailsOpen] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [productListOpen, setProductListOpen] = useState(false);
  const [batchMode, setBatchMode] = useState(false);
  const [batchList, setBatchList] = useState<BatchScanItem[]>([]);
  const [batchSubmitting, setBatchSubmitting] = useState(false);
  const [batchSummaryMsg, setBatchSummaryMsg] = useState<string | null>(null);
  const [phoneHint, setPhoneHint] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = () => setIsPhoneViewport(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!productListOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (productPickerRef.current && !productPickerRef.current.contains(e.target as Node)) {
        setProductListOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [productListOpen]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  const [symbols, setSymbols] = useState<ScanSymbol[]>([]);
  const [selectedSymbolKey, setSelectedSymbolKey] = useState('');
  const [failureReason, setFailureReason] = useState<DecoderFailureReason | null>(null);
  const [lastDecodeMeta, setLastDecodeMeta] = useState<{
    engine: ScannerEngineId | 'manual';
    ms: number | null;
    stage: string | null;
    format: string;
    checkDigitValid: boolean | null;
  } | null>(null);
  const [suggestedBarcode, setSuggestedBarcode] = useState<string | null>(null);
  const [confirmedBarcode, setConfirmedBarcode] = useState('');
  const [productMatches, setProductMatches] = useState<ProductRow[] | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);

  // Prefilled product creation (shown when barcode is not yet in `products`)
  const [newSku, setNewSku] = useState('');
  const [newName, setNewName] = useState('');
  const [newUnit, setNewUnit] = useState('unit');

  // Stock queue form
  const [productId, setProductId] = useState(() => searchParams.get('productId') ?? '');
  const [warehouseId, setWarehouseId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [direction, setDirection] = useState<'inbound' | 'outbound'>(() =>
    searchParams.get('mode') === 'outbound' ? 'outbound' : 'inbound',
  );
  const [confirmedBatch, setConfirmedBatch] = useState('');
  const [notes, setNotes] = useState('');

  const [uiError, setUiError] = useState<string | null>(null);
  const [batchCreatedMsg, setBatchCreatedMsg] = useState<string | null>(null);
  const [productCreatedMsg, setProductCreatedMsg] = useState<string | null>(null);
  const [submitResult, setSubmitResult] = useState<SubmitScanEventResult | null>(null);

  // Cross-device handoff state
  const [chooserSymbol, setChooserSymbol] = useState<ScanSymbol | null>(null);
  const [activeHandoff, setActiveHandoff] = useState<ScanHandoffRow | null>(null);
  const [handoffMode, setHandoffMode] = useState<'none' | 'waiting_remote' | 'mirror'>('none');
  const [handoffTargetDevice, setHandoffTargetDevice] = useState<DeviceInfo | null>(null);
  const [handoffNotice, setHandoffNotice] = useState<string | null>(null);
  const [handoffFallbackReady, setHandoffFallbackReady] = useState(false);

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
  const lastStoredWarehouseId = useMemo(() => readLastWarehouseId(orgId), [orgId]);
  const effectiveWarehouseId =
    warehouseId ||
    scopedWarehouseId ||
    (lastStoredWarehouseId && whRows.some((w) => w.id === lastStoredWarehouseId)
      ? lastStoredWarehouseId
      : '') ||
    (whRows.length === 1 && whRows[0] ? whRows[0].id : '');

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

  const recentScansQuery = useQuery({
    queryKey: SCAN_QUERY_KEY(orgId),
    queryFn: () => fetchRecentCvScans(orgId, 10),
    enabled: Boolean(orgId),
    retry: false,
  });

  const linkedEventIds = useMemo(
    () =>
      (recentScansQuery.data ?? [])
        .map((s) => s.linked_cv_event_id)
        .filter((id): id is string => Boolean(id)),
    [recentScansQuery.data],
  );

  const linkedEventsQuery = useQuery({
    queryKey: ['cv', 'on-device-scan-event-statuses', orgId, linkedEventIds.join(',')],
    queryFn: async () => {
      if (linkedEventIds.length === 0) return {} as Record<string, string>;
      const { data, error } = await supabase
        .from('cv_events' as never)
        .select('id, status')
        .in('id', linkedEventIds);
      if (error || !data) return {} as Record<string, string>;
      const map: Record<string, string> = {};
      for (const row of data as { id: string; status: string }[]) {
        map[row.id] = row.status;
      }
      return map;
    },
    enabled: Boolean(orgId) && linkedEventIds.length > 0,
    retry: false,
  });

  const selectedSymbol =
    symbols.find((s) => `${s.format}:${s.text}` === selectedSymbolKey) ?? symbols[0] ?? null;

  const activeGs1 =
    selectedSymbol?.gs1 ?? (confirmedBarcode.trim() ? parseGs1(confirmedBarcode.trim()) : null);

  const flashScanSuccess = useCallback(() => {
    triggerScanFeedback();
    setFlashSuccess(true);
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      setFlashSuccess(false);
      flashTimerRef.current = null;
    }, 450);
  }, []);

  const appendToBatchList = useCallback(
    (
      barcode: string,
      format: string,
      engine: ScannerEngineId | 'manual',
      ms: number | null,
      stage: string | null,
      checkDigitValid: boolean | null,
      matched: ProductRow | null,
    ) => {
      const key = `${format}:${barcode}`;
      setBatchList((prev) => {
        const idx = prev.findIndex((item) => item.key === key);
        if (idx >= 0) {
          return prev.map((item, i) =>
            i === idx
              ? {
                  ...item,
                  quantity: item.quantity + 1,
                  productId: item.productId || matched?.id || '',
                  productName: item.productName || matched?.name || '',
                }
              : item,
          );
        }
        return [
          ...prev,
          {
            key,
            barcode,
            format,
            engine,
            ms,
            stage,
            checkDigitValid,
            productId: matched?.id ?? '',
            productName: matched?.name ?? '',
            quantity: 1,
          },
        ];
      });
    },
    [],
  );

  const runProductLookup = useCallback(
    async (
      text: string,
      format: string,
      gtin?: string | null,
      batchMeta?: {
        engine: ScannerEngineId | 'manual';
        ms: number | null;
        stage: string | null;
        checkDigitValid: boolean | null;
      },
    ) => {
      if (!orgId) {
        return;
      }
      const variants = generateLookupVariants(text, format);
      if (gtin) {
        for (const v of generateLookupVariants(gtin, 'GTIN14')) {
          if (!variants.includes(v)) {
            variants.push(v);
          }
        }
      }
      setLookupBusy(true);
      try {
        const matches = await lookupProductsByBarcodeVariants(orgId, variants);
        setProductMatches(matches);
        if (matches.length === 1 && matches[0]) {
          setProductId(matches[0].id);
          setProductSearch(formatOptionPair(matches[0].name, matches[0].sku));
          setShowInlineCreate(false);
        } else if (matches.length === 0) {
          setProductId('');
          const seedCode = (gtin ?? text).replace(/[^A-Za-z0-9]/g, '').slice(-8);
          setNewSku((prev) => prev || `SKU-${seedCode || 'ITEM'}`);
        }
        if (batchMode && batchMeta) {
          appendToBatchList(
            text,
            format,
            batchMeta.engine,
            batchMeta.ms,
            batchMeta.stage,
            batchMeta.checkDigitValid,
            matches.length === 1 ? (matches[0] ?? null) : null,
          );
        }
      } catch {
        // Offline/RLS lookup failures must never erase the decoded barcode on screen.
        setProductMatches(null);
      } finally {
        setLookupBusy(false);
      }
    },
    [orgId, batchMode, appendToBatchList],
  );

  const applySymbol = useCallback(
    (sym: ScanSymbol) => {
      setSelectedSymbolKey(`${sym.format}:${sym.text}`);
      setFailureReason(null);
      setSubmitResult(null);
      setBatchCreatedMsg(null);
      setProductCreatedMsg(null);
      setBatchSummaryMsg(null);
      setLastDecodeMeta({
        engine: sym.engine,
        ms: sym.ms,
        stage: sym.stage,
        format: sym.format,
        checkDigitValid: sym.checkDigitValid,
      });

      const qrCheck = parseSupplySarthiQr(sym.text);
      if (qrCheck.ok) {
        const qrProduct = qrCheck.payload.product;
        const readoutCode = qrProduct.barcode ?? qrProduct.sku;
        setSuggestedBarcode(readoutCode);
        setConfirmedBarcode(readoutCode);
        setLastScanReadout({ text: `${qrProduct.name} (${qrProduct.sku})`, format: sym.format });
        setNewSku(qrProduct.sku);
        setNewName(qrProduct.name);
        if (qrProduct.unit) setNewUnit(qrProduct.unit);
        if (qrCheck.payload.batch?.batch_number) {
          setConfirmedBatch(qrCheck.payload.batch.batch_number);
          setMoreDetailsOpen(true);
        }
        flashScanSuccess();
        onQrPayloadDetected?.(sym.text, sym.format);
        return;
      }

      setSuggestedBarcode(sym.text);
      setConfirmedBarcode(sym.text);
      setLastScanReadout({ text: sym.text, format: sym.format });
      if (sym.gs1?.batchNumber) {
        setConfirmedBatch(sym.gs1.batchNumber);
        setMoreDetailsOpen(true);
      }
      flashScanSuccess();
      void runProductLookup(sym.text, sym.format, sym.gs1?.gtin, {
        engine: sym.engine,
        ms: sym.ms,
        stage: sym.stage,
        checkDigitValid: sym.checkDigitValid,
      });
    },
    [runProductLookup, flashScanSuccess, onQrPayloadDetected],
  );

  const applyRemoteDraftToForm = useCallback((draft: ScanHandoffDraft | null | undefined) => {
    if (!draft) {
      return;
    }
    applyingRemoteDraftRef.current = true;
    if (typeof draft.productId === 'string') setProductId(draft.productId);
    if (typeof draft.warehouseId === 'string') setWarehouseId(draft.warehouseId);
    if (typeof draft.batchId === 'string') setBatchId(draft.batchId);
    if (typeof draft.locationId === 'string') setLocationId(draft.locationId);
    if (typeof draft.quantity === 'string') setQuantity(draft.quantity);
    if (draft.direction === 'inbound' || draft.direction === 'outbound') {
      setDirection(draft.direction);
    }
    if (typeof draft.confirmedBatch === 'string') setConfirmedBatch(draft.confirmedBatch);
    if (typeof draft.notes === 'string') setNotes(draft.notes);
    if (typeof draft.newSku === 'string') setNewSku(draft.newSku);
    if (typeof draft.newName === 'string') setNewName(draft.newName);
    if (typeof draft.newUnit === 'string') setNewUnit(draft.newUnit);
    window.setTimeout(() => {
      applyingRemoteDraftRef.current = false;
    }, 0);
  }, []);

  const clearHandoffState = useCallback(() => {
    if (fallbackTimerRef.current !== null) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    setActiveHandoff(null);
    setHandoffMode('none');
    setHandoffTargetDevice(null);
    setHandoffFallbackReady(false);
    if (searchParams.has('handoff')) {
      const next = new URLSearchParams(searchParams);
      next.delete('handoff');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // Clear handoff state if user logs out or switches org
  useEffect(() => {
    if (!activeHandoff) {
      return;
    }
    if (!orgId || !profileId || activeHandoff.organization_id !== orgId) {
      const timer = window.setTimeout(() => {
        clearHandoffState();
      }, 0);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [activeHandoff, orgId, profileId, clearHandoffState]);

  // Hydrate form when opened from an incoming desktop handoff (?handoff=<id>)
  useEffect(() => {
    if (!handoffParamId || !orgId || !profileId) {
      return;
    }
    let cancelled = false;
    void fetchScanHandoff(handoffParamId)
      .then(async (row) => {
        if (cancelled) return;
        if (!row || row.organization_id !== orgId) {
          return;
        }
        if (row.status === 'completed') {
          const saver = formatDeviceLabelFromRow(
            row.completed_by_device,
            otherDevices,
            t('handoff.otherDeviceFallback'),
          );
          setHandoffNotice(t('handoff.savedFromOther', { device: saver }));
          clearHandoffState();
          return;
        }
        if (row.status === 'cancelled') {
          setHandoffNotice(t('handoff.cancelledNotice'));
          clearHandoffState();
          return;
        }
        if (isHandoffExpired(row)) {
          setHandoffNotice(t('handoff.expiredNotice'));
          clearHandoffState();
          return;
        }

        setActiveHandoff(row);
        setHandoffMode('mirror');
        setHandoffNotice(null);
        setSuggestedBarcode(row.barcode);
        setConfirmedBarcode(row.barcode);
        setLastDecodeMeta({
          engine: 'manual',
          ms: 0,
          stage: 'handoff',
          format: row.format,
          checkDigitValid: null,
        });
        if (row.gs1?.batchNumber) {
          setConfirmedBatch(row.gs1.batchNumber);
        }
        applyRemoteDraftToForm(row.draft);
        void runProductLookup(row.barcode, row.format, row.gs1?.gtin);
      })
      .catch(() => {
        // Keep page usable if handoff fetch fails transiently
      });

    return () => {
      cancelled = true;
    };
  }, [
    handoffParamId,
    orgId,
    profileId,
    applyRemoteDraftToForm,
    clearHandoffState,
    otherDevices,
    runProductLookup,
    t,
  ]);

  // Realtime sync for active handoff (draft mirroring, cancellation, expiry, first-writer-wins completion)
  useEffect(() => {
    if (!activeHandoff?.id) {
      return;
    }
    const handoffId = activeHandoff.id;
    const channel = supabase
      .channel(`handoff-detail:${handoffId}:${selfDevice.device_id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'scan_handoffs',
          filter: `id=eq.${handoffId}`,
        },
        (payload) => {
          const row = payload.new as ScanHandoffRow | undefined;
          if (!row?.id) {
            return;
          }
          if (row.status === 'completed') {
            if (row.completed_by_device !== selfDevice.device_id) {
              const saver = formatDeviceLabelFromRow(
                row.completed_by_device,
                otherDevices,
                t('handoff.otherDeviceFallback'),
              );
              setHandoffNotice(t('handoff.savedFromOther', { device: saver }));
            }
            clearHandoffState();
            return;
          }
          if (row.status === 'cancelled') {
            setHandoffNotice(t('handoff.cancelledNotice'));
            clearHandoffState();
            return;
          }
          if (isHandoffExpired(row)) {
            setHandoffNotice(t('handoff.expiredNotice'));
            clearHandoffState();
            return;
          }
          if (row.status === 'claimed' && fallbackTimerRef.current !== null) {
            window.clearTimeout(fallbackTimerRef.current);
            fallbackTimerRef.current = null;
            setHandoffFallbackReady(false);
          }
          setActiveHandoff((prev) => {
            if (!prev || row.draft_version > prev.draft_version) {
              applyRemoteDraftToForm(row.draft);
            }
            return row;
          });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [activeHandoff?.id, applyRemoteDraftToForm, clearHandoffState, otherDevices, selfDevice.device_id, t]);

  // Debounced live draft mirroring in "Both" mode
  useEffect(() => {
    if (handoffMode !== 'mirror' || !activeHandoff || applyingRemoteDraftRef.current) {
      return;
    }
    if (isHandoffExpired(activeHandoff)) {
      return;
    }
    const draftSnapshot: ScanHandoffDraft = {
      productId,
      warehouseId: effectiveWarehouseId,
      batchId,
      locationId,
      quantity,
      direction,
      confirmedBatch,
      notes,
      newSku,
      newName,
      newUnit,
    };

    if (draftTimerRef.current !== null) {
      window.clearTimeout(draftTimerRef.current);
    }
    draftTimerRef.current = window.setTimeout(() => {
      draftTimerRef.current = null;
      void updateScanHandoffDraft({
        handoffId: activeHandoff.id,
        draft: draftSnapshot,
        expectedVersion: activeHandoff.draft_version,
      })
        .then((updated) => {
          setActiveHandoff(updated);
        })
        .catch(async (err) => {
          if (isVersionConflictError(err)) {
            const latest = await fetchScanHandoff(activeHandoff.id);
            if (latest) {
              setActiveHandoff(latest);
              applyRemoteDraftToForm(latest.draft);
              setHandoffNotice(t('handoff.conflictNotice'));
            }
          } else if (isAlreadyCompletedError(err)) {
            const latest = await fetchScanHandoff(activeHandoff.id);
            const saver = formatDeviceLabelFromRow(
              latest?.completed_by_device ?? null,
              otherDevices,
              t('handoff.otherDeviceFallback'),
            );
            setHandoffNotice(t('handoff.savedFromOther', { device: saver }));
            clearHandoffState();
          }
        });
    }, DRAFT_MIRROR_DEBOUNCE_MS);

    return () => {
      if (draftTimerRef.current !== null) {
        window.clearTimeout(draftTimerRef.current);
        draftTimerRef.current = null;
      }
    };
  }, [
    handoffMode,
    activeHandoff,
    productId,
    effectiveWarehouseId,
    batchId,
    locationId,
    quantity,
    direction,
    confirmedBatch,
    notes,
    newSku,
    newName,
    newUnit,
    applyRemoteDraftToForm,
    clearHandoffState,
    otherDevices,
    t,
  ]);

  const handleHandoffChoice = useCallback(
    async (choice: HandoffChoice) => {
      const sym = chooserSymbol;
      setChooserSymbol(null);
      if (!sym) {
        return;
      }
      if (choice.mode === 'local') {
        setHandoffMode('none');
        return;
      }
      try {
        const created = await createScanHandoff({
          orgId,
          barcode: sym.text,
          format: sym.format,
          gs1: sym.gs1 ?? null,
          sourceDeviceId: selfDevice.device_id,
          targetDeviceIds: [choice.targetDevice.device_id],
          matchedProductIds: (productMatches ?? []).map((p) => p.id),
        });
        setActiveHandoff(created);
        setHandoffTargetDevice(choice.targetDevice);
        setHandoffNotice(null);
        setHandoffFallbackReady(false);

        if (choice.mode === 'remote') {
          setHandoffMode('waiting_remote');
          if (fallbackTimerRef.current !== null) {
            window.clearTimeout(fallbackTimerRef.current);
          }
          fallbackTimerRef.current = window.setTimeout(() => {
            fallbackTimerRef.current = null;
            setHandoffFallbackReady(true);
            setHandoffMode('none');
            setHandoffNotice(t('handoff.fallbackNotice'));
          }, REMOTE_FALLBACK_MS);
        } else {
          setHandoffMode('mirror');
        }
      } catch (err) {
        setUiError(errorMessageFromUnknown(err, t('errors.database')));
        setHandoffMode('none');
      }
    },
    [chooserSymbol, orgId, selfDevice.device_id, productMatches, t],
  );

  const handleCancelActiveHandoff = useCallback(async () => {
    if (!activeHandoff) {
      return;
    }
    try {
      await cancelScanHandoff(activeHandoff.id);
    } catch {
      // Ignore if already completed/expired
    } finally {
      setHandoffNotice(t('handoff.cancelledNotice'));
      clearHandoffState();
    }
  }, [activeHandoff, clearHandoffState, t]);

  const handleSymbolsAccepted = useCallback(
    (detected: ScanSymbol[]) => {
      if (detected.length === 0) {
        return;
      }
      const first = detected[0];
      if (!first) {
        return;
      }
      // Dedupe identical barcode rescans within 3 seconds
      const nowMs = Date.now();
      if (
        lastAcceptedScanRef.current &&
        lastAcceptedScanRef.current.barcode === first.text &&
        nowMs - lastAcceptedScanRef.current.atMs < BARCODE_DEDUPE_MS
      ) {
        return;
      }
      lastAcceptedScanRef.current = { barcode: first.text, atMs: nowMs };
      setUiError(null);
      setHandoffNotice(null);
      setSymbols(detected);
      applySymbol(first);
      if (
        canCreateHandoff &&
        otherDevices.length > 0 &&
        !handoffParamId &&
        !parseSupplySarthiQr(first.text).ok
      ) {
        setChooserSymbol(first);
      }
    },
    [applySymbol, canCreateHandoff, otherDevices.length, handoffParamId],
  );

  const {
    videoRef: scannerVideoRef,
    isSecureContext: scannerSecure,
    hasMediaDevices: scannerHasMedia,
    active: scannerActive,
    starting: scannerStarting,
    pausedForInactivity: scannerPaused,
    errorKind: scannerErrorKind,
    decodeTimeout: scannerDecodeTimeout,
    photoDecoding: scannerPhotoDecoding,
    torchSupported: scannerTorchSupported,
    torchOn: scannerTorchOn,
    debugStats: scannerDebugStats,
    start: startScanner,
    stop: stopScanner,
    resume: resumeScanner,
    toggleTorch: toggleScannerTorch,
    decodePhoto: decodePhotoFile,
  } = useScanner({
    onSymbolsAccepted: handleSymbolsAccepted,
    debugEnabled: showDebug,
  });

  const decodeSelectedFile = async (file: File) => {
    setUiError(null);
    setSubmitResult(null);
    setFailureReason(null);
    try {
      const res = await decodePhotoFile(file);
      if (res.symbols.length === 0) {
        setSymbols([]);
        setSelectedSymbolKey('');
        setFailureReason(res.failureReason ?? 'no_barcode_found');
        setLastDecodeMeta({
          engine: res.engine,
          ms: res.ms,
          stage: res.stage,
          format: '-',
          checkDigitValid: null,
        });
        return;
      }
      setSymbols(res.symbols);
      const first = res.symbols[0];
      if (first) {
        applySymbol(first);
        if (canCreateHandoff && otherDevices.length > 0 && !handoffParamId) {
          setChooserSymbol(first);
        }
      }
    } catch (err) {
      setUiError(errorMessageFromUnknown(err, t('cvCapture.workerError')));
    }
  };

  const handlePhotoSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    await decodeSelectedFile(file);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!isDragOver) {
      setIsDragOver(true);
    }
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
      return;
    }
    setIsDragOver(false);
  };

  const handleDrop = async (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragOver(false);
    if (scannerPhotoDecoding) {
      return;
    }
    const file = event.dataTransfer.files?.[0];
    if (!file) {
      return;
    }
    if (file.type && !file.type.startsWith('image/')) {
      setUiError(t('cvCapture.dropInvalidType'));
      return;
    }
    await decodeSelectedFile(file);
  };

  const handleManualLookup = () => {
    const clean = confirmedBarcode.trim();
    if (!clean) {
      setUiError(t('cvCapture.noBarcodeFound'));
      return;
    }
    setUiError(null);
    const gs1 = parseGs1(clean);
    const fmt = clean.length === 13 && /^\d+$/.test(clean) ? 'EAN13' : 'manual';
    const chk = fmt === 'EAN13' ? validateEanUpcCheckDigit(clean, 'EAN13') : null;
    setLastDecodeMeta({
      engine: 'manual',
      ms: 0,
      stage: 'manual',
      format: fmt,
      checkDigitValid: chk,
    });
    if (gs1?.batchNumber) {
      setConfirmedBatch(gs1.batchNumber);
      setMoreDetailsOpen(true);
    }
    setLastScanReadout({ text: clean, format: fmt });
    setBatchSummaryMsg(null);
    void runProductLookup(clean, fmt, gs1?.gtin, {
      engine: 'manual',
      ms: 0,
      stage: 'manual',
      checkDigitValid: chk,
    });
  };

  const handleConfirmBatchList = async () => {
    if (!orgId || !effectiveWarehouseId) {
      setUiError(t('cvCapture.selectRequiredFields'));
      return;
    }
    const readyItems = batchList.filter((item) => item.productId && item.quantity > 0);
    if (readyItems.length === 0) {
      setUiError(t('cvCapture.batchMissingProduct'));
      return;
    }
    setBatchSubmitting(true);
    setUiError(null);
    let okCount = 0;
    const remaining: BatchScanItem[] = [];
    for (const item of batchList) {
      if (!item.productId || item.quantity <= 0) {
        remaining.push(item);
        continue;
      }
      try {
        await submitOnDeviceScanEvent({
          organizationId: orgId,
          profileId,
          productId: item.productId,
          warehouseId: effectiveWarehouseId,
          batchId: null,
          locationId: locationId || null,
          quantity: item.quantity,
          direction,
          suggestedBarcode: item.barcode,
          confirmedBarcode: item.barcode,
          format: item.format,
          engine: item.engine,
          decodeMs: item.ms,
          stage: item.stage,
          checkDigitValid: item.checkDigitValid,
          gs1: null,
          notes,
        });
        okCount += 1;
      } catch {
        remaining.push(item);
      }
    }
    setBatchList(remaining);
    setBatchSummaryMsg(
      t('cvCapture.batchSubmittedSummary', { ok: okCount, total: batchList.length }),
    );
    setBatchSubmitting(false);
    void queryClient.invalidateQueries({ queryKey: integrationKeys.all });
    void queryClient.invalidateQueries({ queryKey: SCAN_QUERY_KEY(orgId) });
  };

  const handleScanWithPhone = () => {
    const phoneDevice = otherDevices.find((d) => d.type === 'phone') ?? otherDevices[0];
    if (!phoneDevice) {
      setPhoneHint(t('cvCapture.noPhoneConnected'));
      return;
    }
    setPhoneHint(t('cvCapture.phoneReadyNotice', { device: phoneDevice.label }));
    if (selectedSymbol) {
      setChooserSymbol(selectedSymbol);
    }
  };

  const createProductMutation = useMutation({
    mutationFn: () => {
      const barcodeVal = (activeGs1?.gtin ?? confirmedBarcode).trim();
      if (!orgId || !newSku.trim() || !newName.trim()) {
        throw new Error(t('cvCapture.createProductRequired'));
      }
      return createProduct({
        organization_id: orgId,
        sku: newSku.trim(),
        name: newName.trim(),
        unit_of_measurement: newUnit.trim() || 'unit',
        barcode: barcodeVal || null,
      });
    },
    onSuccess: (created) => {
      setProductId(created.id);
      setProductMatches([created]);
      setProductCreatedMsg(t('cvCapture.productCreated'));
      setNewName('');
      setUiError(null);
      void queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
    },
    onError: (err) => {
      setUiError(errorMessageFromUnknown(err, t('errors.database')));
    },
  });

  const createBatchMutation = useMutation({
    mutationFn: () => {
      if (!orgId || !productId || !confirmedBatch.trim()) {
        throw new Error(t('cvCapture.selectRequiredFields'));
      }
      return createBatch({
        organization_id: orgId,
        product_id: productId,
        batch_number: confirmedBatch.trim(),
        manufacturing_date: activeGs1?.mfgDate ?? null,
        expiry_date: activeGs1?.expiryDate ?? null,
      });
    },
    onSuccess: (batch) => {
      setBatchId(batch.id);
      setBatchCreatedMsg(t('cvCapture.batchCreated'));
      setUiError(null);
      void queryClient.invalidateQueries({ queryKey: inventoryKeys.batches(orgId, productId) });
    },
    onError: (err) => {
      setUiError(errorMessageFromUnknown(err, t('errors.database')));
    },
  });

  const submitMutation = useMutation({
    mutationFn: async () => {
      const qty = Number(quantity);
      if (
        !orgId ||
        !productId ||
        !effectiveWarehouseId ||
        !confirmedBarcode.trim() ||
        !Number.isFinite(qty) ||
        qty <= 0
      ) {
        throw new Error(t('cvCapture.selectRequiredFields'));
      }

      const handoff = activeHandoff;
      if (handoff) {
        if (isHandoffExpired(handoff)) {
          setHandoffNotice(t('handoff.expiredNotice'));
          clearHandoffState();
          return null;
        }
        // Order: claim (decide winner FIRST) -> idempotent write -> complete
        try {
          await claimScanHandoff(handoff.id, selfDevice.device_id);
        } catch (err) {
          if (isAlreadyCompletedError(err)) {
            const latest = await fetchScanHandoff(handoff.id);
            const saver = formatDeviceLabelFromRow(
              latest?.completed_by_device ?? latest?.claimed_by_device ?? null,
              otherDevices,
              t('handoff.otherDeviceFallback'),
            );
            setHandoffNotice(t('handoff.alreadyCompletedNotice', { device: saver }));
            clearHandoffState();
            return null;
          }
          throw err;
        }
      }

      const res = await submitOnDeviceScanEvent({
        scanId: handoff?.id,
        eventId: handoff?.id,
        organizationId: orgId,
        profileId,
        productId,
        warehouseId: effectiveWarehouseId,
        batchId: batchId || null,
        locationId: locationId || null,
        quantity: qty,
        direction,
        suggestedBarcode,
        confirmedBarcode: confirmedBarcode.trim(),
        format: lastDecodeMeta?.format ?? 'manual',
        engine: lastDecodeMeta?.engine ?? 'manual',
        decodeMs: lastDecodeMeta?.ms ?? null,
        stage: lastDecodeMeta?.stage ?? null,
        checkDigitValid: lastDecodeMeta?.checkDigitValid ?? null,
        gs1: activeGs1,
        notes,
      });

      if (handoff) {
        try {
          await completeScanHandoff(handoff.id, selfDevice.device_id, res.scanId);
        } catch (err) {
          if (isAlreadyCompletedError(err)) {
            const latest = await fetchScanHandoff(handoff.id);
            const saver = formatDeviceLabelFromRow(
              latest?.completed_by_device ?? null,
              otherDevices,
              t('handoff.otherDeviceFallback'),
            );
            setHandoffNotice(t('handoff.alreadyCompletedNotice', { device: saver }));
          } else {
            throw err;
          }
        } finally {
          clearHandoffState();
        }
      }

      return res;
    },
    onSuccess: (res) => {
      if (!res) {
        return;
      }
      setUiError(null);
      setSubmitResult(res);
      void queryClient.invalidateQueries({ queryKey: integrationKeys.all });
      void queryClient.invalidateQueries({ queryKey: SCAN_QUERY_KEY(orgId) });
    },
    onError: (err) => {
      setUiError(errorMessageFromUnknown(err, t('errors.external')));
    },
  });

  const directReceiveMutation = useMutation({
    mutationFn: async () => {
      const qty = Number(quantity);
      if (!productId || !batchId || !locationId || Number.isNaN(qty) || qty <= 0) {
        throw new Error(t('cvCapture.noBarcodeFound'));
      }
      return receiveStock({
        productId,
        batchId,
        locationId,
        quantity: qty,
        operationId: generateOperationId(),
        reason: notes.trim() || t('cvCapture.scanToReceive'),
      });
    },
    onSuccess: () => {
      setUiError(null);
      void queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
      void queryClient.invalidateQueries({ queryKey: warehouseKeys.all });
      pushToast({ title: t('cvCapture.receivedDirectlyToast'), variant: 'success' });
    },
    onError: (err) => {
      setUiError(errorMessageFromUnknown(err, t('errors.generic')));
    },
  });

  const cameraErrorText =
    scannerErrorKind === 'permissionDenied'
      ? t('cvCapture.permissionDenied')
      : scannerErrorKind === 'noCamera'
        ? t('cvCapture.noCamera')
        : scannerErrorKind === 'workerError'
          ? t('cvCapture.workerError')
          : scannerErrorKind === 'cameraError'
            ? t('cvCapture.cameraError')
            : null;

  const hasScanOrLookupResult = Boolean(
    lastDecodeMeta || productMatches !== null || activeHandoff || symbols.length > 0,
  );
  const canInventoryWrite = hasPermission(activeRole, 'inventory:write');
  const parsedQty = Number(quantity);
  const directReceiveDisabledReason = !canInventoryWrite
    ? t('cvCapture.disableReasons.noPermission')
    : !productId
      ? t('cvCapture.disableReasons.selectProduct')
      : !batchId
        ? t('cvCapture.disableReasons.selectBatch')
        : !locationId
          ? t('cvCapture.disableReasons.selectLocation')
          : !Number.isFinite(parsedQty) || parsedQty <= 0
            ? t('cvCapture.disableReasons.invalidQty')
            : null;
  const allProducts = useMemo(() => productsQuery.data?.rows ?? [], [productsQuery.data?.rows]);
  const selectedProduct = useMemo(
    () => allProducts.find((p) => p.id === productId) ?? productMatches?.find((p) => p.id === productId) ?? null,
    [allProducts, productId, productMatches],
  );
  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return allProducts;
    return allProducts.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode ?? '').toLowerCase().includes(q),
    );
  }, [allProducts, productSearch]);

  const stepQuantity = (delta: number) => {
    const current = Number(quantity);
    const base = Number.isFinite(current) && current > 0 ? current : 0;
    const next = Math.max(1, Math.round((base + delta) * 1000) / 1000);
    setQuantity(String(next));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('cvCapture.title')}
        description={t('cvCapture.description')}
        actions={
          <Tooltip label={t('cvCapture.privacyTrustTooltip')}>
            <span
              tabIndex={0}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1 text-xs font-medium text-[var(--color-text-muted)]"
            >
              <Lock className="h-3.5 w-3.5 text-[var(--color-success)]" aria-hidden="true" />
              <span>{t('cvCapture.privacyTrustLine')}</span>
            </span>
          </Tooltip>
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

      {handoffNotice ? (
        <div
          role="status"
          className="rounded-md border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] px-3.5 py-2.5 text-sm text-[var(--color-warning)]"
        >
          {handoffNotice}
        </div>
      ) : null}

      {handoffMode === 'waiting_remote' && activeHandoff ? (
        <div
          role="status"
          className="space-y-2 rounded-lg border border-[var(--color-primary)] bg-[var(--color-surface)] p-4 shadow-sm"
        >
          <p className="text-sm font-semibold text-[var(--color-text)]">
            {t('handoff.sentTo', {
              device: handoffTargetDevice?.label ?? t('handoff.otherDeviceFallback'),
            })}
          </p>
          <p className="text-xs text-[var(--color-text-muted)]">
            {handoffFallbackReady ? t('handoff.fallbackNotice') : t('handoff.sentHint')}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                if (fallbackTimerRef.current !== null) {
                  window.clearTimeout(fallbackTimerRef.current);
                  fallbackTimerRef.current = null;
                }
                setHandoffMode('mirror');
              }}
              className="rounded-md bg-[var(--color-primary)] px-3 py-1.5 text-xs font-medium text-white"
            >
              {t('handoff.openHere')}
            </button>
            <button
              type="button"
              onClick={() => void handleCancelActiveHandoff()}
              className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-xs font-medium text-[var(--color-text)]"
            >
              {t('handoff.cancel')}
            </button>
          </div>
        </div>
      ) : null}

      {handoffMode === 'mirror' && activeHandoff ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          <span>{t('handoff.liveMirrorBadge')}</span>
          <button
            type="button"
            onClick={() => void handleCancelActiveHandoff()}
            className="rounded border border-current px-2 py-0.5"
          >
            {t('handoff.cancel')}
          </button>
        </div>
      ) : null}

      {/* On-Device Scanner Panel */}
      <section className="space-y-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-sm sm:p-6">
        {!scannerSecure ? (
          <p
            role="note"
            className="rounded-md border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] px-3 py-2 text-xs text-[var(--color-warning)]"
          >
            {t('cvCapture.insecureContext')}
          </p>
        ) : null}

        {scannerSecure && !scannerHasMedia ? (
          <p
            role="note"
            className="rounded-md border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] px-3 py-2 text-xs text-[var(--color-warning)]"
          >
            {t('cvCapture.noCamera')}
          </p>
        ) : null}

        {cameraErrorText ? (
          <p
            role="alert"
            className="rounded-md border border-[var(--color-critical-border)] bg-[var(--color-critical-bg)] px-3 py-2 text-xs text-[var(--color-critical)]"
          >
            {cameraErrorText}
          </p>
        ) : null}

        {scannerDecodeTimeout ? (
          <p
            role="status"
            className="rounded-md border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] px-3 py-2 text-xs text-[var(--color-warning)]"
          >
            {t('cvCapture.decodeTimeout')}
          </p>
        ) : null}

        {scannerPaused ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] px-3 py-2 text-xs text-[var(--color-warning)]">
            <span className="inline-flex items-center gap-1.5">
              <PauseCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {t('cvCapture.pausedInactivity')}
            </span>
            <button
              type="button"
              onClick={() => void resumeScanner()}
              className="rounded-md border border-[var(--color-primary)] bg-[var(--color-primary)] px-3 py-1 font-semibold text-white"
            >
              {t('cvCapture.resumeScanner')}
            </button>
          </div>
        ) : null}

        {/* Hidden local file inputs — decoded strictly inside Web Worker, never uploaded */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => void handlePhotoSelected(e)}
        />
        <input
          ref={uploadInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => void handlePhotoSelected(e)}
        />

        <div className="flex flex-wrap items-center gap-2.5">
          {scannerSecure && scannerHasMedia ? (
            <button
              type="button"
              disabled={scannerStarting}
              onClick={scannerActive ? stopScanner : () => void startScanner()}
              className="inline-flex min-h-11 items-center gap-2 rounded-md bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-50"
            >
              {scannerActive ? (
                <VideoOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Video className="h-4 w-4" aria-hidden="true" />
              )}
              {scannerActive ? t('cvCapture.stopLiveScanner') : t('cvCapture.startLiveScanner')}
            </button>
          ) : null}

          {scannerActive && scannerTorchSupported ? (
            <button
              type="button"
              onClick={() => void toggleScannerTorch()}
              className="inline-flex min-h-11 items-center gap-2 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3.5 py-2 text-sm font-medium hover:bg-[var(--color-surface-muted)]"
            >
              {scannerTorchOn ? (
                <FlashlightOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Flashlight className="h-4 w-4" aria-hidden="true" />
              )}
              {scannerTorchOn ? t('cvCapture.torchOff') : t('cvCapture.torchOn')}
            </button>
          ) : null}

          <button
            type="button"
            disabled={scannerPhotoDecoding}
            onClick={() => cameraInputRef.current?.click()}
            className="inline-flex min-h-11 items-center gap-2 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-4 py-2 text-sm font-medium hover:bg-[var(--color-surface-muted)] disabled:opacity-50"
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            {scannerPhotoDecoding ? t('cvCapture.analyzing') : t('cvCapture.capturePhoto')}
          </button>

          <button
            type="button"
            disabled={scannerPhotoDecoding}
            onClick={() => uploadInputRef.current?.click()}
            className="inline-flex min-h-11 items-center gap-2 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-4 py-2 text-sm font-medium hover:bg-[var(--color-surface-muted)] disabled:opacity-50"
          >
            <FolderOpen className="h-4 w-4" aria-hidden="true" />
            {scannerPhotoDecoding ? t('cvCapture.analyzing') : t('cvCapture.uploadPhoto')}
          </button>

          <button
            type="button"
            onClick={handleScanWithPhone}
            className="hidden min-h-11 cursor-pointer items-center gap-2 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-4 py-2 text-sm font-medium hover:bg-[var(--color-surface-muted)] md:inline-flex"
          >
            <Smartphone className="h-4 w-4" aria-hidden="true" />
            {t('cvCapture.scanWithPhone')}
          </button>

          <label className="ml-auto inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-3 text-xs font-medium text-[var(--color-text)]">
            <input
              type="checkbox"
              checked={batchMode}
              onChange={(e) => setBatchMode(e.target.checked)}
              className="h-4 w-4 accent-[var(--color-primary)]"
            />
            <span>{t('cvCapture.batchModeToggle')}</span>
          </label>
        </div>

        {phoneHint ? (
          <p
            role="status"
            className="rounded-md border border-[var(--color-info-border)] bg-[var(--color-info-bg)] px-3 py-2 text-xs text-[var(--color-info)]"
          >
            {phoneHint}
          </p>
        ) : null}

        <div
          role="button"
          tabIndex={0}
          aria-label={t('cvCapture.dropTitle')}
          onClick={() => {
            if (!scannerPhotoDecoding) {
              uploadInputRef.current?.click();
            }
          }}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !scannerPhotoDecoding) {
              e.preventDefault();
              uploadInputRef.current?.click();
            }
          }}
          onDragEnter={handleDragOver}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={(e) => void handleDrop(e)}
          className={cn(
            'flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-5 text-center transition-colors',
            isDragOver
              ? 'border-[var(--color-primary)] bg-[var(--color-primary-subtle)]'
              : 'border-[var(--color-border-strong)] bg-[var(--color-surface-muted)]/60 hover:border-[var(--color-primary)]',
            scannerPhotoDecoding && 'pointer-events-none opacity-60',
          )}
        >
          <Upload className="h-5 w-5 text-[var(--color-primary)]" aria-hidden="true" />
          <div className="text-sm font-medium text-[var(--color-text)]">
            {isDragOver
              ? t('cvCapture.dropActive')
              : scannerPhotoDecoding
                ? t('cvCapture.analyzing')
                : t('cvCapture.dropTitle')}
          </div>
          <div className="text-xs text-[var(--color-text-muted)]">
            {t('cvCapture.dropSubtitle')}
          </div>
        </div>

        {scannerActive ? (
          isPhoneViewport ? (
            <div className="fixed inset-0 z-[var(--z-modal)] flex flex-col bg-slate-950 text-white">
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-sm font-semibold">{t('cvCapture.cameraPreview')}</span>
                <div className="flex items-center gap-2">
                  {scannerTorchSupported ? (
                    <button
                      type="button"
                      onClick={() => void toggleScannerTorch()}
                      aria-label={scannerTorchOn ? t('cvCapture.torchOff') : t('cvCapture.torchOn')}
                      className="rounded-full bg-white/15 p-2.5 text-white hover:bg-white/25"
                    >
                      {scannerTorchOn ? (
                        <FlashlightOff className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <Flashlight className="h-5 w-5" aria-hidden="true" />
                      )}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={stopScanner}
                    aria-label={t('cvCapture.stopLiveScanner')}
                    className="rounded-full bg-white/15 p-2.5 text-white hover:bg-white/25"
                  >
                    <X className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <div className="relative flex flex-1 items-center justify-center overflow-hidden px-4">
                <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-white/20 bg-black">
                  <video
                    ref={scannerVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="aspect-square w-full object-cover"
                  />
                  <ScanOverlay hint={t('cvCapture.liveScanHint')} />
                  {flashSuccess ? (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-emerald-400/35 transition-opacity"
                    />
                  ) : null}
                </div>
              </div>
              <div className="space-y-2 border-t border-white/15 bg-slate-950/95 px-4 py-4 text-center">
                {lastScanReadout ? (
                  <p className="font-mono text-xs text-emerald-300">
                    {t('cvCapture.lastScan', {
                      code: lastScanReadout.text,
                      format: lastScanReadout.format,
                    })}
                  </p>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    stopScanner();
                    window.setTimeout(() => manualBarcodeRef.current?.focus(), 50);
                  }}
                  className="text-sm font-medium text-blue-300 underline"
                >
                  {t('cvCapture.enterManually')}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="relative overflow-hidden rounded-lg border border-[var(--color-border)] bg-slate-950">
                <video
                  ref={scannerVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="aspect-[4/3] max-h-[28rem] w-full object-contain"
                />
                <ScanOverlay hint={t('cvCapture.liveScanHint')} />
                {flashSuccess ? (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-emerald-400/35 transition-opacity"
                  />
                ) : null}
              </div>
              {lastScanReadout ? (
                <p className="font-mono text-xs text-[var(--color-success)]">
                  {t('cvCapture.lastScan', {
                    code: lastScanReadout.text,
                    format: lastScanReadout.format,
                  })}
                </p>
              ) : null}
            </div>
          )
        ) : null}

        {showDebug ? <ScannerDebugPanel stats={scannerDebugStats} /> : null}

        {/* Always-visible manual barcode entry */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="max-w-md flex-1">
            <label
              htmlFor="cv-manual-barcode"
              className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]"
            >
              {t('cvCapture.manualBarcodeLabel')}
            </label>
            <input
              ref={manualBarcodeRef}
              id="cv-manual-barcode"
              type="text"
              value={confirmedBarcode}
              placeholder={t('cvCapture.manualBarcodePlaceholder')}
              onChange={(e) => setConfirmedBarcode(e.target.value)}
              className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 font-mono text-sm"
            />
          </div>
          <button
            type="button"
            disabled={lookupBusy}
            onClick={handleManualLookup}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-4 text-sm font-medium hover:bg-[var(--color-surface-muted)] disabled:opacity-50"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            {t('cvCapture.lookupBarcode')}
          </button>
        </div>

        {failureReason ? (
          <p
            role="status"
            className="rounded-md border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] px-3 py-2 text-sm text-[var(--color-warning)]"
          >
            {t(`cvCapture.failureReasons.${failureReason}`)}
          </p>
        ) : null}

        {symbols.length > 0 ? (
          <div className="space-y-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-3">
            <p className="text-xs font-medium text-[var(--color-text-muted)]">
              {t('cvCapture.liveSymbolsTitle')}
            </p>
            <div className="flex flex-wrap gap-2">
              {symbols.map((sym) => {
                const key = `${sym.format}:${sym.text}`;
                const active = key === selectedSymbolKey;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => applySymbol(sym)}
                    className={
                      active
                        ? 'rounded-md border border-[var(--color-primary)] bg-[var(--color-primary)] px-3 py-1.5 font-mono text-xs text-white'
                        : 'rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1.5 font-mono text-xs text-[var(--color-text)] hover:border-[var(--color-primary)]'
                    }
                  >
                    {formatSymbolChip(sym)}
                  </button>
                );
              })}
            </div>
            {lastDecodeMeta && lastDecodeMeta.ms !== null ? (
              <p className="text-xs text-[var(--color-text-muted)]">
                {formatDecodeSummary(lastDecodeMeta.engine, lastDecodeMeta.ms)}
              </p>
            ) : null}
          </div>
        ) : null}

        {lastDecodeMeta?.checkDigitValid === false ? (
          <p className="rounded-md border border-[var(--color-critical-border)] bg-[var(--color-critical-bg)] px-3 py-2 text-xs text-[var(--color-critical)]">
            {t('cvCapture.invalidCheckDigit')}
          </p>
        ) : null}

        {activeGs1 ? (
          <div className="space-y-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-[var(--color-text)]">
                {t('cvCapture.gs1Title')}
              </span>
              <span className="text-[var(--color-text-muted)]">{t('cvCapture.gs1Notice')}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              <div>
                <p className="text-[var(--color-text-muted)]">{t('cvCapture.gs1Gtin')}</p>
                <p className="font-mono font-medium">{activeGs1.gtin ?? '-'}</p>
              </div>
              <div>
                <p className="text-[var(--color-text-muted)]">{t('cvCapture.batchNumberLabel')}</p>
                <p className="font-mono font-medium">{activeGs1.batchNumber ?? '-'}</p>
              </div>
              <div>
                <p className="text-[var(--color-text-muted)]">{t('cvCapture.mfgDateLabel')}</p>
                <p className="font-mono font-medium">{activeGs1.mfgDate ?? '-'}</p>
              </div>
              <div>
                <p className="text-[var(--color-text-muted)]">{t('cvCapture.expiryDateLabel')}</p>
                <p className="font-mono font-medium">{activeGs1.expiryDate ?? '-'}</p>
              </div>
              <div>
                <p className="text-[var(--color-text-muted)]">{t('cvCapture.gs1Serial')}</p>
                <p className="font-mono font-medium">{activeGs1.serial ?? '-'}</p>
              </div>
            </div>
          </div>
        ) : null}

        {productMatches && productMatches.length > 1 ? (
          <p className="rounded-md border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] px-3 py-2 text-xs text-[var(--color-warning)]">
            {t('cvCapture.duplicateBarcode')}
          </p>
        ) : null}

        {batchMode || batchList.length > 0 ? (
          <div className="space-y-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--color-text)]">
                {t('cvCapture.batchListTitle', { count: batchList.length })}
              </span>
              {batchList.length > 0 ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={batchSubmitting}
                    onClick={() => setBatchList([])}
                    className="text-xs text-[var(--color-text-muted)] underline hover:text-[var(--color-text)]"
                  >
                    {t('cvCapture.clearBatchList')}
                  </button>
                  <button
                    type="button"
                    disabled={batchSubmitting}
                    onClick={() => void handleConfirmBatchList()}
                    className="rounded-md bg-[var(--color-primary)] px-3 py-1 text-xs font-semibold text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-50"
                  >
                    {batchSubmitting
                      ? t('cvCapture.submitting')
                      : t('cvCapture.confirmAllBatch', { count: batchList.length })}
                  </button>
                </div>
              ) : null}
            </div>
            {batchList.length === 0 ? (
              <p className="text-xs text-[var(--color-text-muted)]">
                {t('cvCapture.batchListEmpty')}
              </p>
            ) : (
              <ul className="space-y-1.5">
                {batchList.map((item) => (
                  <li
                    key={item.key}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-semibold">{item.barcode}</span>
                      <span className="ml-2 text-[var(--color-text-muted)]">
                        {item.productName || t('cvCapture.resultNotMatched')}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={t('cvCapture.decreaseQty')}
                        onClick={() =>
                          setBatchList((prev) =>
                            prev.map((row) =>
                              row.key === item.key
                                ? { ...row, quantity: Math.max(1, row.quantity - 1) }
                                : row,
                            ),
                          )
                        }
                        className="rounded border border-[var(--color-border)] p-1 hover:bg-[var(--color-surface-muted)]"
                      >
                        <Minus className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <span className="min-w-6 text-center font-medium">{item.quantity}</span>
                      <button
                        type="button"
                        aria-label={t('cvCapture.increaseQty')}
                        onClick={() =>
                          setBatchList((prev) =>
                            prev.map((row) =>
                              row.key === item.key
                                ? { ...row, quantity: row.quantity + 1 }
                                : row,
                            ),
                          )
                        }
                        className="rounded border border-[var(--color-border)] p-1 hover:bg-[var(--color-surface-muted)]"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={t('cvCapture.removeBatchItem')}
                        onClick={() =>
                          setBatchList((prev) => prev.filter((row) => row.key !== item.key))
                        }
                        className="ml-1 rounded p-1 text-[var(--color-text-muted)] hover:text-[var(--color-critical)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {batchSummaryMsg ? (
              <p role="status" className="text-xs font-medium text-[var(--color-success)]">
                {batchSummaryMsg}
              </p>
            ) : null}
          </div>
        ) : null}

        {hasScanOrLookupResult && lastDecodeMeta ? (
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-3.5">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
              {t('cvCapture.resultCardTitle')}
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div>
                <div className="text-xs text-[var(--color-text-subtle)]">
                  {t('cvCapture.resultBarcode')}
                </div>
                <div className="truncate font-mono font-semibold text-[var(--color-text)]">
                  {confirmedBarcode || suggestedBarcode || '-'}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--color-text-subtle)]">
                  {t('cvCapture.resultFormat')}
                </div>
                <div className="font-medium text-[var(--color-text)]">{lastDecodeMeta.format}</div>
              </div>
              <div>
                <div className="text-xs text-[var(--color-text-subtle)]">
                  {t('cvCapture.resultProduct')}
                </div>
                <div className="truncate font-medium text-[var(--color-text)]">
                  {selectedProduct
                    ? selectedProduct.name
                    : productMatches && productMatches.length > 1
                      ? t('cvCapture.resultMultipleMatches', { count: productMatches.length })
                      : t('cvCapture.resultNotMatched')}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--color-text-subtle)]">
                  {t('cvCapture.resultConfidence')}
                </div>
                <div className="font-semibold text-[var(--color-text)]">
                  {formatConfidencePercent(lastDecodeMeta.engine, lastDecodeMeta.checkDigitValid)}
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {productMatches && productMatches.length === 0 ? (
          <div className="space-y-3 rounded-md border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] p-3">
            <p className="text-sm font-semibold text-[var(--color-warning)]">
              {t('cvCapture.unknownBarcodeShort')}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowInlineCreate(true)}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md bg-[var(--color-primary)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--color-primary-hover)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {t('cvCapture.createWithBarcode')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowInlineCreate(false);
                  setProductListOpen(true);
                  window.setTimeout(() => productSearchRef.current?.focus(), 0);
                }}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3.5 text-xs font-semibold text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
              >
                <Search className="h-3.5 w-3.5" aria-hidden="true" />
                {t('cvCapture.pickExistingProduct')}
              </button>
            </div>
            {showInlineCreate ? (
              <div className="space-y-3 border-t border-[var(--color-warning-border)] pt-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="cv-new-sku"
                      className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]"
                    >
                      {t('inventory.sku')}
                    </label>
                    <input
                      id="cv-new-sku"
                      type="text"
                      value={newSku}
                      onChange={(e) => setNewSku(e.target.value)}
                      className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cv-new-name"
                      className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]"
                    >
                      {t('inventory.name')}
                    </label>
                    <input
                      id="cv-new-name"
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cv-new-unit"
                      className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]"
                    >
                      {t('inventory.unit')}
                    </label>
                    <input
                      id="cv-new-unit"
                      type="text"
                      value={newUnit}
                      onChange={(e) => setNewUnit(e.target.value)}
                      className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={createProductMutation.isPending}
                  onClick={() => createProductMutation.mutate()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[var(--color-primary)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('cvCapture.createProductPrefilled')}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        {productCreatedMsg ? (
          <p className="text-xs font-medium text-[var(--color-success)]">{productCreatedMsg}</p>
        ) : null}
      </section>

      {/* Confirm & Queue Pending Review */}
      {hasScanOrLookupResult ? (
      <section className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-sm sm:p-6">
        <h3 className="mb-3 text-base font-semibold text-[var(--color-text)]">
          {t('cvCapture.confirmSectionTitle')}
        </h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div ref={productPickerRef} className="relative">
            <label
              htmlFor="cv-product-search"
              className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]"
            >
              {t('cvCapture.selectProduct')}
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-[var(--color-text-subtle)]"
                aria-hidden="true"
              />
              <input
                ref={productSearchRef}
                id="cv-product-search"
                type="text"
                role="combobox"
                aria-expanded={productListOpen}
                aria-controls="cv-product-listbox"
                placeholder={t('cvCapture.searchProductPlaceholder')}
                value={productListOpen ? productSearch : selectedProduct ? formatOptionPair(selectedProduct.name, selectedProduct.sku) : productSearch}
                onFocus={() => setProductListOpen(true)}
                onChange={(e) => {
                  setProductSearch(e.target.value);
                  setProductListOpen(true);
                }}
                className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] pr-8 pl-8 text-sm"
              />
              {productId || productSearch ? (
                <button
                  type="button"
                  aria-label={t('cvCapture.clearProduct')}
                  onClick={() => {
                    setProductId('');
                    setProductSearch('');
                    setBatchId('');
                    setProductListOpen(true);
                  }}
                  className="absolute top-1/2 right-2 -translate-y-1/2 text-[var(--color-text-subtle)] hover:text-[var(--color-text)]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>
            {productListOpen ? (
              <ul
                id="cv-product-listbox"
                role="listbox"
                className="absolute z-[var(--z-modal)] mt-1 max-h-56 w-full overflow-auto rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-1 shadow-[var(--shadow-lg)]"
              >
                {filteredProducts.length === 0 ? (
                  <li className="px-3 py-2 text-xs text-[var(--color-text-muted)]">
                    {t('cvCapture.noProductsFound')}
                  </li>
                ) : (
                  filteredProducts.map((p) => (
                    <li key={p.id} role="option" aria-selected={p.id === productId}>
                      <button
                        type="button"
                        onClick={() => {
                          setProductId(p.id);
                          setProductSearch(formatOptionPair(p.name, p.sku));
                          setBatchId('');
                          setProductListOpen(false);
                        }}
                        className={cn(
                          'flex w-full cursor-pointer items-center justify-between rounded-md px-3 py-2 text-left text-sm hover:bg-[var(--color-surface-muted)]',
                          p.id === productId && 'bg-[var(--color-primary-subtle)] font-medium text-[var(--color-primary)]',
                        )}
                      >
                        <span className="truncate">{p.name}</span>
                        <span className="ml-2 shrink-0 font-mono text-xs text-[var(--color-text-subtle)]">
                          {p.sku}
                        </span>
                      </button>
                    </li>
                  ))
                )}
              </ul>
            ) : null}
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
                writeLastWarehouseId(orgId, e.target.value);
                setLocationId('');
              }}
              className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
            >
              <option value="">{t('cvCapture.selectWarehouse')}</option>
              {whRows.map((w) => (
                <option key={w.id} value={w.id}>
                  {formatOptionPair(w.name, w.warehouse_code)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]">
              {t('integrations.direction')}
            </span>
            <div
              role="group"
              aria-label={t('integrations.direction')}
              className="grid h-10 grid-cols-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-0.5"
            >
              <button
                type="button"
                aria-pressed={direction === 'inbound'}
                onClick={() => setDirection('inbound')}
                className={cn(
                  'cursor-pointer rounded text-sm font-medium transition-colors',
                  direction === 'inbound'
                    ? 'bg-[var(--color-surface)] text-[var(--color-primary)] shadow-xs'
                    : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]',
                )}
              >
                {t('cvCapture.inbound')}
              </button>
              <button
                type="button"
                aria-pressed={direction === 'outbound'}
                onClick={() => setDirection('outbound')}
                className={cn(
                  'cursor-pointer rounded text-sm font-medium transition-colors',
                  direction === 'outbound'
                    ? 'bg-[var(--color-surface)] text-[var(--color-primary)] shadow-xs'
                    : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]',
                )}
              >
                {t('cvCapture.outbound')}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="cv-qty"
              className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]"
            >
              {t('inventory.quantity')}
            </label>
            <div className="flex h-10 items-stretch overflow-hidden rounded-md border border-[var(--color-border)] bg-[var(--color-surface)]">
              <button
                type="button"
                aria-label={t('cvCapture.decreaseQty')}
                onClick={() => stepQuantity(-1)}
                className="inline-flex w-10 cursor-pointer items-center justify-center border-r border-[var(--color-border)] text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
              >
                <Minus className="h-4 w-4" aria-hidden="true" />
              </button>
              <input
                id="cv-qty"
                type="number"
                inputMode="numeric"
                min="0.001"
                step="any"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full bg-transparent px-3 text-center text-sm font-medium focus:outline-none"
              />
              <button
                type="button"
                aria-label={t('cvCapture.increaseQty')}
                onClick={() => stepQuantity(1)}
                className="inline-flex w-10 cursor-pointer items-center justify-center border-l border-[var(--color-border)] text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="sm:col-span-2">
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

        {/* Collapsible More Details (Batch & Location) */}
        <div className="mt-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)]/40">
          <button
            type="button"
            aria-expanded={moreDetailsOpen}
            onClick={() => setMoreDetailsOpen((prev) => !prev)}
            className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
          >
            <span>{t('cvCapture.moreDetailsOptional')}</span>
            <ChevronDown
              className={cn('h-4 w-4 transition-transform', moreDetailsOpen && 'rotate-180')}
              aria-hidden="true"
            />
          </button>
          {moreDetailsOpen ? (
            <div className="grid grid-cols-1 gap-3 border-t border-[var(--color-border)] p-3.5 sm:grid-cols-3">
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
                      {b.expiry_date ? formatOptionPair(b.batch_number, b.expiry_date) : b.batch_number}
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
                      {formatOptionPair(loc.location_code, loc.location_name)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="cv-confirmed-batch"
                  className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]"
                >
                  {t('cvCapture.confirmedBatch')}
                </label>
                <input
                  id="cv-confirmed-batch"
                  type="text"
                  value={confirmedBatch}
                  onChange={(e) => setConfirmedBatch(e.target.value)}
                  className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                />
                {activeGs1?.batchNumber ? (
                  <button
                    type="button"
                    disabled={createBatchMutation.isPending}
                    onClick={() => {
                      setConfirmedBatch(activeGs1.batchNumber ?? '');
                      if (productId) {
                        createBatchMutation.mutate();
                      }
                    }}
                    className="mt-1.5 inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--color-info-border)] bg-[var(--color-info-bg)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-info)] hover:opacity-90 disabled:opacity-50"
                  >
                    {t('cvCapture.useScannedBatch', { batch: activeGs1.batchNumber })}
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        {batchCreatedMsg ? (
          <p className="mt-2 text-xs font-medium text-[var(--color-success)]">{batchCreatedMsg}</p>
        ) : null}

        <div className="mt-5 flex flex-col items-stretch gap-2 sm:items-start">
          <button
            type="button"
            disabled={submitMutation.isPending}
            onClick={() => submitMutation.mutate()}
            className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md bg-[var(--color-primary)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-50"
          >
            {submitMutation.isPending
              ? t('cvCapture.submitting')
              : t('cvCapture.submitPendingReview')}
          </button>
          {direction === 'inbound' ? (
            <div className="flex flex-col items-start gap-1">
              <button
                type="button"
                disabled={directReceiveMutation.isPending || Boolean(directReceiveDisabledReason)}
                title={directReceiveDisabledReason ?? undefined}
                aria-describedby={directReceiveDisabledReason ? 'cv-direct-disabled-hint' : undefined}
                onClick={() => directReceiveMutation.mutate()}
                className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-4 py-2 text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-muted)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {directReceiveMutation.isPending
                  ? t('cvCapture.submitting')
                  : t('cvCapture.receiveDirectly')}
              </button>
              {directReceiveDisabledReason ? (
                <p id="cv-direct-disabled-hint" className="text-xs text-[var(--color-text-muted)]">
                  {directReceiveDisabledReason}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        {submitResult ? (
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
      </section>
      ) : null}

      {/* Recent On-Device Scans (metadata only, zero images stored) */}
      <section className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-sm sm:p-5">
        <h3 className="text-sm font-semibold text-[var(--color-text)]">
          {t('cvCapture.recentScansTitle')}
        </h3>
        <div className="mt-3 space-y-2">
          {(recentScansQuery.data ?? []).length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--color-border-strong)] px-4 py-6 text-center">
              <ScanLine
                className="h-7 w-7 text-[var(--color-text-subtle)]"
                aria-hidden="true"
              />
              <p className="mt-2 text-xs text-[var(--color-text-muted)]">
                {t('cvCapture.noScansYet')}
              </p>
            </div>
          ) : (
            (recentScansQuery.data ?? []).slice(0, 5).map((scan) => {
              const eventStatus = scan.linked_cv_event_id
                ? linkedEventsQuery.data?.[scan.linked_cv_event_id]
                : undefined;
              const correctionCount = Object.keys(scan.user_corrections ?? {}).length;
              const chipStatus: 'healthy' | 'pending' | null =
                eventStatus === 'approved'
                  ? 'healthy'
                  : correctionCount > 0
                    ? null
                    : 'pending';
              const chipLabel =
                eventStatus === 'approved'
                  ? t('cvCapture.statusApproved')
                  : correctionCount > 0
                    ? t('cvCapture.statusCorrected')
                    : t('cvCapture.statusPendingReview');
              return (
                <div
                  key={scan.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--color-border)] px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-mono font-semibold">
                      {String(scan.raw_fields?.confirmed_barcode ?? scan.scan_type)}
                    </span>
                    <span className="ml-2 text-[var(--color-text-muted)]">
                      {formatDateTime(scan.created_at, i18n.language)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {correctionCount > 0 ? (
                      <span className="text-[var(--color-text-muted)]">
                        {formatOptionPair(t('cvCapture.corrections'), String(correctionCount))}
                      </span>
                    ) : null}
                    {chipStatus ? (
                      <StatusBadge status={chipStatus} label={chipLabel} />
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-info-border)] bg-[var(--color-info-bg)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-info)]">
                        <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
                        {chipLabel}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      <HandoffChooserSheet
        open={Boolean(chooserSymbol)}
        barcode={chooserSymbol?.text ?? ''}
        otherDevices={otherDevices}
        onClose={() => setChooserSymbol(null)}
        onSelect={(choice) => void handleHandoffChoice(choice)}
      />
    </div>
  );
}
