import { AlertTriangle, CheckCircle2, ClipboardCheck, Plus } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { StatusBadge } from '@/components/feedback/StatusBadge';
import { FormField } from '@/components/forms/FormField';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { useToast } from '@/components/ui/Toast';
import { hasPermission } from '@/lib/permissions';
import { formatDateTime } from '@/lib/utils/formatters';

export interface StorageRequirement {
  productSku: string;
  productName: string;
  minTempC: number | null;
  maxTempC: number | null;
  maxHumidityPct: number | null;
  fragile: boolean;
  handling: string;
}

export interface LocationInspection {
  id: string;
  locationCode: string;
  source: 'manual' | 'sensor';
  temperatureC: number | null;
  humidityPct: number | null;
  visualStatus: 'ok' | 'attention' | 'damaged' | 'exposure';
  notes: string;
  observedAt: string;
}

export function checkLocationSuitability(
  req: StorageRequirement,
  obs: LocationInspection | undefined,
): 'suitable' | 'warning' | 'no_reading' {
  if (!obs || (obs.temperatureC === null && obs.humidityPct === null)) {
    return 'no_reading';
  }
  if (obs.visualStatus === 'damaged' || obs.visualStatus === 'exposure') {
    return 'warning';
  }
  if (req.minTempC !== null && obs.temperatureC !== null && obs.temperatureC < req.minTempC) {
    return 'warning';
  }
  if (req.maxTempC !== null && obs.temperatureC !== null && obs.temperatureC > req.maxTempC) {
    return 'warning';
  }
  if (req.maxHumidityPct !== null && obs.humidityPct !== null && obs.humidityPct > req.maxHumidityPct) {
    return 'warning';
  }
  return 'suitable';
}

const INITIAL_REQUIREMENTS: StorageRequirement[] = [
  {
    productSku: 'SKU-TOYS-01',
    productName: 'Wooden Building Blocks Set',
    minTempC: 10,
    maxTempC: 35,
    maxHumidityPct: 65,
    fragile: false,
    handling: 'Keep dry; avoid direct floor dampness',
  },
  {
    productSku: 'SKU-TYRE-02',
    productName: 'All-Terrain Radial Tyre 17in',
    minTempC: 5,
    maxTempC: 40,
    maxHumidityPct: 75,
    fragile: false,
    handling: 'Store upright away from direct sunlight',
  },
  {
    productSku: 'SKU-TABL-03',
    productName: 'Steel Frame Study Table',
    minTempC: 5,
    maxTempC: 45,
    maxHumidityPct: 70,
    fragile: true,
    handling: 'Stack flat max 4 cartons; protect corners',
  },
];

export function LocationIntelligencePanel() {
  const { t, i18n } = useTranslation();
  const { activeRole, isDemoSession } = useAuth();
  const { pushToast } = useToast();
  const canInspect = hasPermission(activeRole, 'locations:inspect');

  const [inspections, setInspections] = useState<LocationInspection[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [locationCode, setLocationCode] = useState('DEL-RACK-A1');
  const [tempC, setTempC] = useState('');
  const [humidityPct, setHumidityPct] = useState('');
  const [visualStatus, setVisualStatus] = useState<LocationInspection['visualStatus']>('ok');
  const [notes, setNotes] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const record: LocationInspection = {
      id: `insp-${Date.now()}`,
      locationCode: locationCode.trim(),
      source: 'manual',
      temperatureC: tempC !== '' ? Number(tempC) : null,
      humidityPct: humidityPct !== '' ? Number(humidityPct) : null,
      visualStatus,
      notes: notes.trim(),
      observedAt: new Date().toISOString(),
    };
    setInspections((prev) => [record, ...prev]);
    setShowForm(false);
    setTempC('');
    setHumidityPct('');
    setNotes('');
    pushToast({ title: t('locationIntel.inspectionSaved'), variant: 'success' });
  };

  const formatReqMeta = (r: StorageRequirement) =>
    `${r.productSku} · ${r.minTempC ?? '-'}–${r.maxTempC ?? '-'}°C · ${r.handling}`;
  const formatInsMeta = (ins: LocationInspection) =>
    `${ins.locationCode} · ${ins.temperatureC ?? '-'}°C · ${ins.humidityPct ?? '-'}%`;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <ClipboardCheck className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              <span>{t('locationIntel.title')}</span>
            </CardTitle>
            <CardDescription>{t('locationIntel.description')}</CardDescription>
          </div>
          {canInspect ? (
            <Button size="sm" onClick={() => setShowForm((p) => !p)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('locationIntel.recordInspection')}
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-4">
          {showForm && canInspect ? (
            <form
              onSubmit={handleSubmit}
              className="grid gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-muted)]/40 p-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              <FormField id="insp-loc" label={t('conditions.fields.location')} required>
                <input
                  id="insp-loc"
                  required
                  value={locationCode}
                  onChange={(e) => setLocationCode(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
              </FormField>
              <FormField id="insp-temp" label={t('qr.minTemp')}>
                <input
                  id="insp-temp"
                  type="number"
                  step="any"
                  value={tempC}
                  onChange={(e) => setTempC(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
              </FormField>
              <FormField id="insp-hum" label={t('locationIntel.humidity')}>
                <input
                  id="insp-hum"
                  type="number"
                  step="any"
                  value={humidityPct}
                  onChange={(e) => setHumidityPct(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
              </FormField>
              <FormField id="insp-visual" label={t('conditions.fields.condition')}>
                <select
                  id="insp-visual"
                  value={visualStatus}
                  onChange={(e) =>
                    setVisualStatus(e.target.value as LocationInspection['visualStatus'])
                  }
                  className="h-9 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                >
                  <option value="ok">{t('conditions.status.normal')}</option>
                  <option value="attention">{t('conditions.status.requires_inspection')}</option>
                  <option value="damaged">{t('conditions.status.damaged')}</option>
                  <option value="exposure">{t('conditions.status.quarantined')}</option>
                </select>
              </FormField>
              <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap justify-between gap-2">
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t('conditions.fields.notes')}
                  className="h-9 flex-1 min-w-[200px] rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-sm"
                />
                <div className="flex gap-2">
                  {isDemoSession ? (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => {
                        setLocationCode('DEL-RACK-A1');
                        setTempC('24');
                        setHumidityPct('48');
                        setVisualStatus('ok');
                        setNotes('Manual bay walkthrough — dry racks, no leaks');
                      }}
                    >
                      {t('demoTools.prefill')}
                    </Button>
                  ) : null}
                  <Button type="submit">{t('actions.save')}</Button>
                </div>
              </div>
            </form>
          ) : null}

          <div className="divide-y divide-[var(--color-border)] text-sm">
            {INITIAL_REQUIREMENTS.map((req) => {
              const latest = inspections[0];
              const suit = checkLocationSuitability(req, latest);
              return (
                <div key={req.productSku} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <div className="flex items-center gap-2 font-medium text-[var(--color-text)]">
                      <span>{req.productName}</span>
                      {req.fragile ? <Badge variant="warning">{t('locationIntel.fragile')}</Badge> : null}
                    </div>
                    <div className="text-xs text-[var(--color-text-muted)]">
                      {formatReqMeta(req)}
                    </div>
                  </div>
                  <StatusBadge
                    status={suit === 'suitable' ? 'healthy' : suit === 'warning' ? 'critical' : 'pending'}
                    label={t(`locationIntel.suitability.${suit}`)}
                  />
                </div>
              );
            })}
          </div>

          {inspections.length > 0 ? (
            <div className="border-t border-[var(--color-border)] pt-3">
              <div className="mb-2 text-xs font-semibold text-[var(--color-text-muted)]">
                {t('locationIntel.recentInspections')}
              </div>
              <div className="space-y-1.5 text-xs">
                {inspections.map((ins) => (
                  <div key={ins.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5">
                      {ins.visualStatus === 'ok' ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[var(--color-success)]" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5 text-[var(--color-warning)]" aria-hidden="true" />
                      )}
                      <span>{formatInsMeta(ins)}</span>
                      <Badge variant="neutral">{t('locationIntel.manualSource')}</Badge>
                    </span>
                    <span className="text-[var(--color-text-muted)]">
                      {formatDateTime(ins.observedAt, i18n.language)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs text-[var(--color-text-muted)]">{t('locationIntel.noReadings')}</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
