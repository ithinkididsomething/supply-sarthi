import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, QrCode } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { FormField } from '@/components/forms/FormField';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import {
  buildSupplySarthiQrPayload,
  parseSupplySarthiQr,
  resolveQrAgainstCatalog,
} from '@/lib/qr/productQrSchema';
import { fetchBatches, fetchProducts, inventoryKeys } from '@/services/inventory.service';

export function QrPayloadReviewCard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { activeOrg, isDemoSession } = useAuth();
  const orgId = activeOrg?.id ?? '';

  const [rawInput, setRawInput] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsedJson, setParsedJson] = useState<ReturnType<typeof parseSupplySarthiQr> | null>(null);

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

  const handleInterpret = (input?: string) => {
    const text = input ?? rawInput;
    const res = parseSupplySarthiQr(text);
    setParsedJson(res);
    setParseError(res.ok ? null : res.message);
  };

  const handlePrefillSample = () => {
    const sample = JSON.stringify(
      buildSupplySarthiQrPayload(
        {
          name: 'Wooden Building Blocks Set',
          sku: 'SKU-TOYS-01',
          brand: 'KiddoCraft',
          category: 'Toys & Games',
          unit: 'unit',
          storage: { min_temperature: 10, max_temperature: 35, handling_instructions: 'Keep dry' },
        },
        { batch_number: 'B-TOYS-2701', manufacturing_date: '2026-12-01' },
      ),
      null,
      2,
    );
    setRawInput(sample);
    handleInterpret(sample);
  };

  const resolution =
    parsedJson?.ok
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
              {resolution.matchedProduct ? (
                <Button
                  size="sm"
                  onClick={() => navigate(`/stock?tab=items&drawer=product:${resolution.matchedProduct!.id}`)}
                >
                  {t('qr.openMatchedProduct')}
                </Button>
              ) : (
                <Button size="sm" onClick={() => navigate('/stock?tab=items&action=receive')}>
                  {t('qr.registerNewProduct')}
                </Button>
              )}
              <Button size="sm" variant="secondary" onClick={() => navigate('/stock?tab=items&action=receive')}>
                {t('qr.proceedToReceive')}
              </Button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
