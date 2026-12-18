import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, PlusCircle, QrCode } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { FormField } from '@/components/forms/FormField';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { useToast } from '@/components/ui/Toast';
import { appendDetectHistory, type DetectHistoryEntry } from '@/lib/qr/detectHistory';
import {
  buildSupplySarthiQrPayload,
  parseSupplySarthiQr,
  resolveQrAgainstCatalog,
  type SupplySarthiProductQrPayload,
} from '@/lib/qr/productQrSchema';
import {
  type BatchRow,
  createBatch,
  createProduct,
  fetchBatches,
  fetchProducts,
  inventoryKeys,
  type ProductRow,
} from '@/services/inventory.service';

interface QrPayloadReviewCardProps {
  selectedEntry?: DetectHistoryEntry | null;
  autoAddOnLoad?: boolean;
  onBroadcastDetection?: (entry: DetectHistoryEntry) => Promise<boolean> | void;
}

export function QrPayloadReviewCard({
  selectedEntry,
  autoAddOnLoad = false,
  onBroadcastDetection,
}: QrPayloadReviewCardProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const { activeOrg, isDemoSession } = useAuth();
  const orgId = activeOrg?.id ?? '';

  const initialRaw = selectedEntry?.raw ?? '';
  const initialParsed = initialRaw ? parseSupplySarthiQr(initialRaw) : null;

  const [rawInput, setRawInput] = useState(initialRaw);
  const [parseError, setParseError] = useState<string | null>(
    initialParsed && !initialParsed.ok ? initialParsed.message : null,
  );
  const [parsedJson, setParsedJson] = useState<ReturnType<typeof parseSupplySarthiQr> | null>(
    initialParsed,
  );

  const autoHandledKeysRef = useRef<Set<string>>(new Set());

  const productsQuery = useQuery({
    queryKey: inventoryKeys.products(orgId, 1, ''),
    queryFn: () => fetchProducts(orgId, 1, 100),
    enabled: Boolean(orgId),
  });
  const batchesQuery = useQuery({
    queryKey: inventoryKeys.batches(orgId),
    queryFn: () => fetchBatches(orgId),
    enabled: Boolean(orgId),
  });

  const addProductMutation = useMutation({
    mutationFn: async (payload: SupplySarthiProductQrPayload) => {
      const { product, batch } = payload;
      const created = await createProduct({
        organization_id: orgId,
        sku: product.sku,
        name: product.name,
        category: product.category ?? 'General',
        description: product.description ?? '',
        unit_of_measurement: product.unit ?? 'unit',
        barcode: product.barcode ?? null,
        reorder_level: product.reorder_level ?? 0,
      });
      if (batch?.batch_number) {
        await createBatch({
          organization_id: orgId,
          product_id: created.id,
          batch_number: batch.batch_number,
          manufacturing_date: batch.manufacturing_date ?? null,
          expiry_date: batch.expiry_date ?? null,
        });
      }
      return created;
    },
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
      pushToast({
        variant: 'success',
        title: t('qr.productAdded', { name: created.name, sku: created.sku }),
      });
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: err instanceof Error ? err.message : t('errors.generic'),
      });
    },
  });

  const addBatchMutation = useMutation({
    mutationFn: async (args: {
      productId: string;
      batch: NonNullable<SupplySarthiProductQrPayload['batch']>;
    }) => {
      return createBatch({
        organization_id: orgId,
        product_id: args.productId,
        batch_number: args.batch.batch_number,
        manufacturing_date: args.batch.manufacturing_date ?? null,
        expiry_date: args.batch.expiry_date ?? null,
      });
    },
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
      pushToast({
        variant: 'success',
        title: t('qr.batchAdded', { batch: created.batch_number }),
      });
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: err instanceof Error ? err.message : t('errors.generic'),
      });
    },
  });

  const maybeAutoAdd = useCallback(
    (payload: SupplySarthiProductQrPayload, products: { rows: ProductRow[] } | undefined, batches: BatchRow[] | undefined) => {
      if (!orgId || !products || !batches) return;
      const resolved = resolveQrAgainstCatalog(payload, products.rows, batches);
      const dedupeKey = `${payload.product.sku.toLowerCase()}::${payload.batch?.batch_number?.toLowerCase() ?? ''}`;
      if (autoHandledKeysRef.current.has(dedupeKey)) return;

      if (resolved.scenario === 'new_product') {
        autoHandledKeysRef.current.add(dedupeKey);
        addProductMutation.mutate(payload);
      } else if (
        resolved.scenario === 'known_product_new_batch' &&
        resolved.matchedProduct &&
        payload.batch
      ) {
        autoHandledKeysRef.current.add(dedupeKey);
        addBatchMutation.mutate({
          productId: resolved.matchedProduct.id,
          batch: payload.batch,
        });
      }
    },
    [addBatchMutation, addProductMutation, orgId],
  );

  // Automatically add new product/batch once catalog queries are loaded when opened from live scan/link
  useEffect(() => {
    if (!autoAddOnLoad || !parsedJson?.ok || !productsQuery.isSuccess || !batchesQuery.isSuccess) {
      return;
    }
    maybeAutoAdd(parsedJson.payload, productsQuery.data, batchesQuery.data);
  }, [
    autoAddOnLoad,
    batchesQuery.data,
    batchesQuery.isSuccess,
    maybeAutoAdd,
    parsedJson,
    productsQuery.data,
    productsQuery.isSuccess,
  ]);

  const handleInterpret = useCallback(
    (input?: string, opts?: { recordHistory?: boolean; broadcast?: boolean; autoAdd?: boolean }) => {
      const text = input ?? rawInput;
      const res = parseSupplySarthiQr(text);
      setParsedJson(res);
      setParseError(res.ok ? null : res.message);

      if (res.ok) {
        const products = productsQuery.data;
        const batches = batchesQuery.data;
        const resolved = resolveQrAgainstCatalog(
          res.payload,
          products?.rows ?? [],
          batches ?? [],
        );
        if (opts?.recordHistory !== false) {
          const saved = appendDetectHistory({
            raw: text,
            format: 'QR_JSON_V1',
            sku: res.payload.product.sku,
            name: res.payload.product.name,
            barcode: res.payload.product.barcode,
            batchNumber: res.payload.batch?.batch_number,
            scenario: resolved.scenario,
            source: 'local',
          });
          if (saved && opts?.broadcast !== false && onBroadcastDetection) {
            void onBroadcastDetection(saved);
          }
        }
        if (opts?.autoAdd !== false && products && batches) {
          maybeAutoAdd(res.payload, products, batches);
        }
      }
    },
    [batchesQuery.data, maybeAutoAdd, onBroadcastDetection, productsQuery.data, rawInput],
  );

  const handlePrefillSample = () => {
    const sample = JSON.stringify(
      buildSupplySarthiQrPayload(
        {
          name: 'Smart Pallet Sensor Box',
          sku: 'SKU-SENS-99',
          barcode: '8901234599001',
          brand: 'SarthiTech',
          category: 'Electronics',
          description: 'Packaged wireless warehouse tag kit',
          unit: 'box',
          reorder_level: 25,
          storage: { min_temperature: 5, max_temperature: 40, handling_instructions: 'Keep dry' },
        },
        { batch_number: 'B-SENS-2701', manufacturing_date: '2026-12-01' },
      ),
      null,
      2,
    );
    setRawInput(sample);
    handleInterpret(sample, { autoAdd: true });
  };

  const resolution = parsedJson?.ok
    ? resolveQrAgainstCatalog(
        parsedJson.payload,
        productsQuery.data?.rows ?? [],
        batchesQuery.data ?? [],
      )
    : null;

  const formatPair = (label: string, value: string) => `${label}: ${value}`;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <QrCode className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
            <span>{t('qr.interpreterTitle')}</span>
          </CardTitle>
          <CardDescription>{t('qr.interpreterDescription')}</CardDescription>
        </div>
        {isDemoSession ? (
          <Button size="sm" variant="secondary" onClick={handlePrefillSample}>
            {t('demoTools.prefill')}
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4">
        <FormField id="qr-json-input" label={t('qr.pastePayload')}>
          <textarea
            id="qr-json-input"
            rows={4}
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
            placeholder='{"format":"supply-sarthi-product","version":1,"product":{"name":"...","sku":"..."}}'
            className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-2.5 font-mono text-xs"
          />
        </FormField>

        <div className="flex gap-2">
          <Button size="sm" onClick={() => handleInterpret()}>
            {t('qr.interpretAction')}
          </Button>
          {rawInput ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setRawInput('');
                setParsedJson(null);
                setParseError(null);
              }}
            >
              {t('actions.close')}
            </Button>
          ) : null}
        </div>

        {parseError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-[var(--color-critical-border)] bg-[var(--color-critical-bg)] p-3 text-xs text-[var(--color-critical)]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{parseError}</span>
          </div>
        ) : null}

        {parsedJson?.ok && resolution ? (
          <div className="space-y-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)]/50 p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-[var(--color-text)]">
                <CheckCircle2 className="h-4 w-4 text-[var(--color-success)]" aria-hidden="true" />
                <span>{parsedJson.payload.product.name}</span>
              </div>
              <Badge
                variant={
                  resolution.scenario === 'new_product'
                    ? 'info'
                    : resolution.scenario === 'known_product_new_batch'
                      ? 'warning'
                      : 'success'
                }
              >
                {t(`qr.scenarios.${resolution.scenario}`)}
              </Badge>
            </div>

            <div className="grid gap-2 text-xs text-[var(--color-text-muted)] sm:grid-cols-2">
              <div>{formatPair(t('inventory.sku'), parsedJson.payload.product.sku)}</div>
              {parsedJson.payload.product.barcode ? (
                <div>{formatPair(t('qr.barcode'), parsedJson.payload.product.barcode)}</div>
              ) : null}
              {parsedJson.payload.product.category ? (
                <div>{formatPair(t('inventory.category'), parsedJson.payload.product.category)}</div>
              ) : null}
              {parsedJson.payload.product.reorder_level !== undefined ? (
                <div>
                  {formatPair(t('qr.reorderLevel'), String(parsedJson.payload.product.reorder_level))}
                </div>
              ) : null}
              {parsedJson.payload.batch ? (
                <div>{formatPair(t('inventory.batchNumber'), parsedJson.payload.batch.batch_number)}</div>
              ) : null}
              {parsedJson.payload.product.storage?.handling_instructions ? (
                <div>{parsedJson.payload.product.storage.handling_instructions}</div>
              ) : null}
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {resolution.scenario === 'new_product' ? (
                <Button
                  size="sm"
                  disabled={addProductMutation.isPending || !orgId}
                  onClick={() => addProductMutation.mutate(parsedJson.payload)}
                >
                  <PlusCircle className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  {addProductMutation.isPending ? t('actions.saving') : t('qr.addProductToCatalog')}
                </Button>
              ) : null}

              {resolution.scenario === 'known_product_new_batch' &&
              resolution.matchedProduct &&
              parsedJson.payload.batch ? (
                <Button
                  size="sm"
                  disabled={addBatchMutation.isPending || !orgId}
                  onClick={() =>
                    addBatchMutation.mutate({
                      productId: resolution.matchedProduct!.id,
                      batch: parsedJson.payload.batch!,
                    })
                  }
                >
                  <PlusCircle className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  {addBatchMutation.isPending ? t('actions.saving') : t('qr.addBatchToProduct')}
                </Button>
              ) : null}

              {resolution.matchedProduct ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    navigate(`/stock?tab=items&drawer=product:${resolution.matchedProduct!.id}`)
                  }
                >
                  {t('qr.openMatchedProduct')}
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="secondary"
                onClick={() => navigate('/stock?tab=items&action=receive')}
              >
                {t('qr.proceedToReceive')}
              </Button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
