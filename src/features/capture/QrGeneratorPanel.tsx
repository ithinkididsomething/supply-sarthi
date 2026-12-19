import { useQuery } from '@tanstack/react-query';
import { Download, Printer, QrCode } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { UnauthorizedPage } from '@/app/auth/UnauthorizedPage';
import { FormField } from '@/components/forms/FormField';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { useToast } from '@/components/ui/Toast';
import { isDemoSessionActive } from '@/lib/demo/hackathonData';
import { hasPermission } from '@/lib/permissions';
import { buildSupplySarthiQrPayload } from '@/lib/qr/productQrSchema';
import { supabase } from '@/lib/supabase/client';
import { fetchBatches, fetchProducts, inventoryKeys } from '@/services/inventory.service';

export function QrGeneratorPanel() {
  const { t } = useTranslation();
  const { activeOrg, activeRole } = useAuth();
  const { pushToast } = useToast();
  const orgId = activeOrg?.id ?? '';
  const canGenerate = hasPermission(activeRole, 'qr:generate');

  const [selectedProductId, setSelectedProductId] = useState('');
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [unit, setUnit] = useState('unit');
  const [reorderLevel, setReorderLevel] = useState('');
  const [minTemp, setMinTemp] = useState('');
  const [maxTemp, setMaxTemp] = useState('');
  const [handling, setHandling] = useState('');
  const [includeBatch, setIncludeBatch] = useState(false);
  const [batchNumber, setBatchNumber] = useState('');
  const [mfgDate, setMfgDate] = useState('');
  const [expDate, setExpDate] = useState('');
  const [includeStorage, setIncludeStorage] = useState(true);
  const [labelCount, setLabelCount] = useState(1);

  const [pngUrl, setPngUrl] = useState('');
  const [svgMarkup, setSvgMarkup] = useState('');

  const productsQuery = useQuery({
    queryKey: inventoryKeys.products(orgId, 1, ''),
    queryFn: () => fetchProducts(orgId, 1, 100),
    enabled: Boolean(orgId && canGenerate),
  });

  const batchesQuery = useQuery({
    queryKey: inventoryKeys.batches(orgId, selectedProductId || undefined),
    queryFn: () => fetchBatches(orgId, selectedProductId || undefined),
    enabled: Boolean(orgId && canGenerate && selectedProductId),
  });

  const payload = useMemo(
    () =>
      buildSupplySarthiQrPayload(
        {
          name: name || 'Product Name',
          sku: sku || 'SKU-001',
          barcode: barcode.trim() || undefined,
          brand,
          category,
          description,
          unit,
          reorder_level: reorderLevel !== '' ? Number(reorderLevel) : undefined,
          storage: includeStorage
            ? {
                ...(minTemp !== '' ? { min_temperature: Number(minTemp) } : {}),
                ...(maxTemp !== '' ? { max_temperature: Number(maxTemp) } : {}),
                ...(handling.trim() ? { handling_instructions: handling.trim() } : {}),
              }
            : undefined,
        },
        includeBatch && batchNumber.trim()
          ? {
              batch_number: batchNumber.trim(),
              manufacturing_date: mfgDate || undefined,
              expiry_date: expDate || undefined,
            }
          : null,
      ),
    [
      name,
      sku,
      barcode,
      brand,
      category,
      description,
      unit,
      reorderLevel,
      includeStorage,
      minTemp,
      maxTemp,
      handling,
      includeBatch,
      batchNumber,
      mfgDate,
      expDate,
    ],
  );

  const jsonText = useMemo(() => JSON.stringify(payload, null, 2), [payload]);

  useEffect(() => {
    if (!canGenerate) return;
    let active = true;
    const compactJson = JSON.stringify(payload);
    void QRCode.toDataURL(compactJson, { width: 260, margin: 2 }).then((url) => {
      if (active) setPngUrl(url);
    });
    void QRCode.toString(compactJson, { type: 'svg', margin: 2 }).then((svg) => {
      if (active) setSvgMarkup(svg);
    });
    return () => {
      active = false;
    };
  }, [canGenerate, payload]);

  if (!canGenerate) {
    return <UnauthorizedPage />;
  }

  const recordAudit = async () => {
    if (isDemoSessionActive() || !orgId) return;
    try {
      await supabase.rpc('log_qr_label_generation' as never, {
        p_org_id: orgId,
        p_sku: payload.product.sku,
        p_batch_number: payload.batch?.batch_number ?? null,
        p_label_count: labelCount,
      } as never);
    } catch {
      // Non-blocking audit call when RPC not yet applied
    }
  };

  const handleSelectProduct = (prodId: string) => {
    setSelectedProductId(prodId);
    const p = productsQuery.data?.rows.find((item) => item.id === prodId);
    if (!p) return;
    setName(p.name);
    setSku(p.sku);
    setBarcode(p.barcode ?? '');
    setCategory(p.category ?? '');
    setDescription(p.description ?? '');
    setUnit(p.unit_of_measurement || 'unit');
    setReorderLevel(p.reorder_level !== null && p.reorder_level !== undefined ? String(p.reorder_level) : '');
  };

  const handleSelectBatch = (bId: string) => {
    const b = batchesQuery.data?.find((item) => item.id === bId);
    if (!b) return;
    setIncludeBatch(true);
    setBatchNumber(b.batch_number);
    setMfgDate(b.manufacturing_date ?? '');
    setExpDate(b.expiry_date ?? '');
  };

  const downloadFile = (href: string, filename: string) => {
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleDownloadPng = () => {
    if (!pngUrl) return;
    downloadFile(pngUrl, `${payload.product.sku}${payload.batch ? `-${payload.batch.batch_number}` : ''}.png`);
    void recordAudit();
    pushToast({ title: t('qr.downloadedPng'), variant: 'success' });
  };

  const handleDownloadSvg = () => {
    if (!svgMarkup) return;
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    downloadFile(url, `${payload.product.sku}${payload.batch ? `-${payload.batch.batch_number}` : ''}.svg`);
    URL.revokeObjectURL(url);
    void recordAudit();
    pushToast({ title: t('qr.downloadedSvg'), variant: 'success' });
  };

  const handlePrint = () => {
    void recordAudit();
    window.print();
  };

  const handlePrefillDemo = () => {
    setSelectedProductId('');
    setName('VoltEdge Rapid Charge Pack');
    setSku('SKU-VOLT-202');
    setBarcode('8901234502029');
    setBrand('VoltEdge');
    setCategory('Electrical');
    setDescription('Sealed 12-unit industrial lithium-free backup battery pack');
    setUnit('pack');
    setReorderLevel('60');
    setIncludeStorage(true);
    setMinTemp('5');
    setMaxTemp('35');
    setHandling('Keep dry · Store upright · Shelf-life tracked');
    setIncludeBatch(true);
    setBatchNumber('B-VOLT-2702');
    setMfgDate(new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10));
    setExpDate(new Date(Date.now() + 335 * 86_400_000).toISOString().slice(0, 10));
    pushToast({ title: t('qr.prefilledToast'), variant: 'info' });
  };

  const formatProductOption = (prodName: string, prodSku: string) => `${prodName} (${prodSku})`;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <QrCode className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              <span>{t('qr.generatorTitle')}</span>
            </CardTitle>
            <CardDescription>{t('qr.generatorDescription')}</CardDescription>
          </div>
          {isDemoSessionActive() ? (
            <Button size="sm" variant="secondary" onClick={handlePrefillDemo}>
              {t('demoTools.prefill')}
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="qr-existing-product" label={t('qr.selectExistingProduct')}>
              <select
                id="qr-existing-product"
                value={selectedProductId}
                onChange={(e) => handleSelectProduct(e.target.value)}
                className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
              >
                <option value="">{t('qr.manualEntry')}</option>
                {(productsQuery.data?.rows ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {formatProductOption(p.name, p.sku)}
                  </option>
                ))}
              </select>
            </FormField>

            {selectedProductId && (batchesQuery.data ?? []).length > 0 ? (
              <FormField id="qr-existing-batch" label={t('qr.selectExistingBatch')}>
                <select
                  id="qr-existing-batch"
                  defaultValue=""
                  onChange={(e) => handleSelectBatch(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                >
                  <option value="">{t('qr.noBatchSelected')}</option>
                  {(batchesQuery.data ?? []).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.batch_number}
                    </option>
                  ))}
                </select>
              </FormField>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField id="qr-name" label={t('inventory.productName')} required>
              <input
                id="qr-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
              />
            </FormField>
            <FormField id="qr-sku" label={t('inventory.sku')} required>
              <input
                id="qr-sku"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
              />
            </FormField>
            <FormField id="qr-barcode" label={t('qr.barcode')}>
              <input
                id="qr-barcode"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 font-mono text-sm"
              />
            </FormField>
            <FormField id="qr-reorder" label={t('qr.reorderLevel')}>
              <input
                id="qr-reorder"
                type="number"
                min={0}
                value={reorderLevel}
                onChange={(e) => setReorderLevel(e.target.value)}
                className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
              />
            </FormField>
            <FormField id="qr-desc" label={t('qr.description')}>
              <input
                id="qr-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
              />
            </FormField>
            <FormField id="qr-brand" label={t('qr.brand')}>
              <input
                id="qr-brand"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
              />
            </FormField>
            <FormField id="qr-category" label={t('inventory.category')}>
              <input
                id="qr-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
              />
            </FormField>
            <FormField id="qr-unit" label={t('inventory.unit')}>
              <input
                id="qr-unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
              />
            </FormField>
            <FormField id="qr-count" label={t('qr.labelCount')}>
              <input
                id="qr-count"
                type="number"
                min={1}
                max={24}
                value={labelCount}
                onChange={(e) => setLabelCount(Math.max(1, Math.min(24, Number(e.target.value) || 1)))}
                className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
              />
            </FormField>
          </div>

          <div className="flex flex-wrap gap-4 border-t border-[var(--color-border)] pt-3 text-xs">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={includeStorage}
                onChange={(e) => setIncludeStorage(e.target.checked)}
              />
              <span>{t('qr.includeStorage')}</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={includeBatch}
                onChange={(e) => setIncludeBatch(e.target.checked)}
              />
              <span>{t('qr.includeBatch')}</span>
            </label>
          </div>

          {includeStorage ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <FormField id="qr-min-t" label={t('qr.minTemp')}>
                <input
                  id="qr-min-t"
                  type="number"
                  value={minTemp}
                  onChange={(e) => setMinTemp(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
              </FormField>
              <FormField id="qr-max-t" label={t('qr.maxTemp')}>
                <input
                  id="qr-max-t"
                  type="number"
                  value={maxTemp}
                  onChange={(e) => setMaxTemp(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
              </FormField>
              <FormField id="qr-handling" label={t('qr.handling')}>
                <input
                  id="qr-handling"
                  value={handling}
                  onChange={(e) => setHandling(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
              </FormField>
            </div>
          ) : null}

          {includeBatch ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <FormField id="qr-batch-num" label={t('inventory.batchNumber')}>
                <input
                  id="qr-batch-num"
                  value={batchNumber}
                  onChange={(e) => setBatchNumber(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
              </FormField>
              <FormField id="qr-mfg" label={t('inventory.manufacturingDate')}>
                <input
                  id="qr-mfg"
                  type="date"
                  value={mfgDate}
                  onChange={(e) => setMfgDate(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
              </FormField>
              <FormField id="qr-exp" label={t('inventory.expiryDate')}>
                <input
                  id="qr-exp"
                  type="date"
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
              </FormField>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between">
          <div>
            <CardTitle className="text-base">{t('qr.previewTitle')}</CardTitle>
            <CardDescription>{t('qr.previewDescription')}</CardDescription>
          </div>
          <Badge variant="info">{t('qr.formatBadge')}</Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col items-center rounded-xl border border-dashed border-[var(--color-border-strong)] bg-white p-6 text-center text-slate-900">
            {pngUrl ? (
              <img src={pngUrl} alt={payload.product.sku} width={220} height={220} />
            ) : null}
            <div className="mt-2 text-sm font-bold">{payload.product.name}</div>
            <div className="font-mono text-xs text-slate-600">{payload.product.sku}</div>
            {payload.batch ? (
              <div className="mt-1 text-xs text-slate-500">{payload.batch.batch_number}</div>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={handleDownloadPng}>
              <Download className="h-4 w-4" aria-hidden="true" />
              {t('qr.downloadPng')}
            </Button>
            <Button size="sm" variant="secondary" onClick={handleDownloadSvg}>
              <Download className="h-4 w-4" aria-hidden="true" />
              {t('qr.downloadSvg')}
            </Button>
            <Button size="sm" variant="secondary" onClick={handlePrint}>
              <Printer className="h-4 w-4" aria-hidden="true" />
              {t('qr.printLabels', { count: labelCount })}
            </Button>
          </div>

          <div>
            <div className="mb-1 text-xs font-semibold text-[var(--color-text-muted)]">
              {t('qr.jsonPayload')}
            </div>
            <pre className="max-h-56 overflow-auto rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-3 font-mono text-[11px] text-[var(--color-text)]">
              {jsonText}
            </pre>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
