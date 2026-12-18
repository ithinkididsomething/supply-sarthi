import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Flashlight,
  FlashlightOff,
  FolderOpen,
  PauseCircle,
  Plus,
  Search,
  Upload,
  Video,
  VideoOff,
} from 'lucide-react';
import { type ChangeEvent, type DragEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { PageHeader } from '@/components/navigation/PageHeader';
import { useToast } from '@/components/ui/Toast';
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

export function CvCapturePage() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const handoffParamId = searchParams.get('handoff');
  const { activeOrg, activeRole, profile } = useAuth();
  const { pushToast } = useToast();
  const orgId = activeOrg?.id ?? '';
  const profileId = profile?.id ?? null;
  const canCreateHandoff =
    activeRole === 'admin' ||
    activeRole === 'warehouse_manager' ||
    activeRole === 'inventory_staff';
  const selfDevice = useDeviceIdentity();
  const otherDevices = useDevicePresence(orgId, profileId, selfDevice);
  const showDebug = isDebugFlagEnabled();

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const lastAcceptedScanRef = useRef<{ barcode: string; atMs: number } | null>(null);
  const applyingRemoteDraftRef = useRef(false);
  const draftTimerRef = useRef<number | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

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

  const recentScansQuery = useQuery({
    queryKey: SCAN_QUERY_KEY(orgId),
    queryFn: () => fetchRecentCvScans(orgId, 10),
    enabled: Boolean(orgId),
    retry: false,
  });

  const selectedSymbol =
    symbols.find((s) => `${s.format}:${s.text}` === selectedSymbolKey) ?? symbols[0] ?? null;

  const activeGs1 =
    selectedSymbol?.gs1 ?? (confirmedBarcode.trim() ? parseGs1(confirmedBarcode.trim()) : null);

  const runProductLookup = useCallback(
    async (text: string, format: string, gtin?: string | null) => {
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
        } else if (matches.length === 0) {
          setProductId('');
          const seedCode = (gtin ?? text).replace(/[^A-Za-z0-9]/g, '').slice(-8);
          setNewSku((prev) => prev || `SKU-${seedCode || 'ITEM'}`);
        }
      } catch {
        // Offline/RLS lookup failures must never erase the decoded barcode on screen.
        setProductMatches(null);
      } finally {
        setLookupBusy(false);
      }
    },
    [orgId],
  );

  const applySymbol = useCallback(
    (sym: ScanSymbol) => {
      setSelectedSymbolKey(`${sym.format}:${sym.text}`);
      setSuggestedBarcode(sym.text);
      setConfirmedBarcode(sym.text);
      setFailureReason(null);
      setSubmitResult(null);
      setBatchCreatedMsg(null);
      setProductCreatedMsg(null);
      setLastDecodeMeta({
        engine: sym.engine,
        ms: sym.ms,
        stage: sym.stage,
        format: sym.format,
        checkDigitValid: sym.checkDigitValid,
      });
      if (sym.gs1?.batchNumber) {
        setConfirmedBatch(sym.gs1.batchNumber);
      }
      void runProductLookup(sym.text, sym.format, sym.gs1?.gtin);
    },
    [runProductLookup],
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
      if (canCreateHandoff && otherDevices.length > 0 && !handoffParamId) {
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
    }
    void runProductLookup(clean, fmt, gs1?.gtin);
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

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('cvCapture.title')}
        description={t('cvCapture.description')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status="healthy" label={t('cvCapture.onDeviceBadge')} />
            <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-text-muted)]">
              {t('cvCapture.noImageStoredBadge')}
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
        </div>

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
          <div className="relative overflow-hidden rounded-lg border border-[var(--color-border)] bg-slate-950">
            <video
              ref={scannerVideoRef}
              autoPlay
              playsInline
              muted
              className="max-h-80 w-full object-cover"
            />
            <ScanOverlay hint={t('cvCapture.liveScanHint')} />
          </div>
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

        {productMatches && productMatches.length === 0 ? (
          <div className="space-y-3 rounded-md border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] p-3">
            <p className="text-xs font-medium text-[var(--color-warning)]">
              {t('cvCapture.unknownBarcodeNotice')}
            </p>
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

        {productCreatedMsg ? (
          <p className="text-xs font-medium text-[var(--color-success)]">{productCreatedMsg}</p>
        ) : null}
      </section>

      {/* Confirm & Queue Pending Review */}
      <section className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-sm sm:p-6">
        <h3 className="mb-3 text-base font-semibold text-[var(--color-text)]">
          {t('cvCapture.confirmSectionTitle')}
        </h3>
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
              {whRows.map((w) => (
                <option key={w.id} value={w.id}>
                  {formatOptionPair(w.name, w.warehouse_code)}
                </option>
              ))}
            </select>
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
              onChange={(e) => setDirection(e.target.value === 'outbound' ? 'outbound' : 'inbound')}
              className="h-10 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
            >
              <option value="inbound">{t('cvCapture.inbound')}</option>
              <option value="outbound">{t('cvCapture.outbound')}</option>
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

        {batchCreatedMsg ? (
          <p className="mt-2 text-xs font-medium text-[var(--color-success)]">{batchCreatedMsg}</p>
        ) : null}

        <div className="mt-4 flex flex-wrap gap-2">
          {direction === 'inbound' ? (
            <button
              type="button"
              disabled={
                directReceiveMutation.isPending || !productId || !batchId || !locationId
              }
              onClick={() => directReceiveMutation.mutate()}
              className="inline-flex min-h-11 items-center gap-2 rounded-md bg-[var(--color-success)] px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              {directReceiveMutation.isPending
                ? t('cvCapture.submitting')
                : t('cvCapture.receiveDirectly')}
            </button>
          ) : null}
          <button
            type="button"
            disabled={submitMutation.isPending}
            onClick={() => submitMutation.mutate()}
            className="inline-flex min-h-11 items-center gap-2 rounded-md bg-[var(--color-primary)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-50"
          >
            {submitMutation.isPending
              ? t('cvCapture.submitting')
              : t('cvCapture.submitPendingReview')}
          </button>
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

      {/* Recent On-Device Scans (metadata only, zero images stored) */}
      <section className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-sm sm:p-5">
        <h3 className="text-sm font-semibold text-[var(--color-text)]">
          {t('cvCapture.recentScansTitle')}
        </h3>
        <div className="mt-3 space-y-2">
          {(recentScansQuery.data ?? []).length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)]">{t('cvCapture.noScansYet')}</p>
          ) : (
            (recentScansQuery.data ?? []).slice(0, 5).map((scan) => (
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
